import { describe, expect, it } from "vitest";
import { Position } from "@volar/language-server";
import { TextDocument } from "vscode-languageserver-textdocument";
import { WebGalProject } from "@webgal/language-core";
import { prepareRenameAt, renameAt } from "../src/events/onRename";

const URI = "file:///game/scene/start.txt";
const TEXT = [
	"label:start;",
	"setVar:hp=10 -global;",
	"jumpLabel:start;",
	""
].join("\r\n");

const setup = () => {
	const project = new WebGalProject();
	const document = project.update(URI, TEXT);
	const lspDocument = TextDocument.create(URI, "webgal", 1, TEXT);
	return { project, document, lspDocument };
};

const offsetToPosition = (text: string, offset: number) => {
	const before = text.slice(0, offset);
	const lines = before.split("\r\n");
	return Position.create(lines.length - 1, lines[lines.length - 1].length);
};

describe("prepareRenameAt", () => {
	it("标签定义上返回名字区间与原名", () => {
		const { document, lspDocument } = setup();
		const offset = TEXT.indexOf("label:start;") + "label:".length;
		const prepared = prepareRenameAt(
			lspDocument,
			offsetToPosition(TEXT, offset),
			document.script
		);
		expect(prepared?.placeholder).toBe("start");
		const sliced = TEXT.slice(
			lspDocument.offsetAt(prepared!.range.start),
			lspDocument.offsetAt(prepared!.range.end)
		);
		expect(sliced).toBe("start");
	});

	it("对话文本上返回 null（客户端据此不弹出改名框）", () => {
		const { document, lspDocument } = setup();
		const offset = TEXT.indexOf("jumpLabel");
		const prepared = prepareRenameAt(
			lspDocument,
			offsetToPosition(TEXT, offset),
			document.script
		);
		expect(prepared).toBeNull();
	});
});

describe("renameAt", () => {
	it("产出按 URI 分组的 WorkspaceEdit，编辑区间互不重叠且命中全部引用", () => {
		const { project, document, lspDocument } = setup();
		const offset = TEXT.indexOf("jumpLabel:start;") + "jumpLabel:".length;
		const edit = renameAt(
			lspDocument,
			offsetToPosition(TEXT, offset),
			"entrance",
			document.script,
			document.index,
			project,
			URI
		);
		const edits = edit.changes?.[URI] ?? [];
		expect(edits).toHaveLength(2);
		expect(new Set(edits.map((e) => e.newText))).toEqual(
			new Set(["entrance"])
		);
		const replaced = edits
			.map((e) =>
				TEXT.slice(
					lspDocument.offsetAt(e.range.start),
					lspDocument.offsetAt(e.range.end)
				)
			)
			.sort()
			.join(",");
		expect(replaced).toBe("start,start");
	});

	it("不在可重命名位置时返回空编辑", () => {
		const { project, document, lspDocument } = setup();
		const offset = TEXT.indexOf("jumpLabel");
		const edit = renameAt(
			lspDocument,
			offsetToPosition(TEXT, offset),
			"whatever",
			document.script,
			document.index,
			project,
			URI
		);
		expect(edit.changes?.[URI] ?? []).toHaveLength(0);
	});

	it("变量重命名会剥掉插值花括号，且换算用编辑自带的行首表", () => {
		const multiText = [
			"label:first;",
			"setVar:hp=1;",
			"当前 {hp}。",
			""
		].join("\r\n");
		const project = new WebGalProject();
		const document = project.update(URI, multiText);
		const lspDocument = TextDocument.create(URI, "webgal", 1, multiText);
		const offset = multiText.indexOf("{hp}") + 1;
		const edit = renameAt(
			lspDocument,
			offsetToPosition(multiText, offset),
			"life",
			document.script,
			document.index,
			project,
			URI
		);
		const edits = edit.changes?.[URI] ?? [];
		expect(edits).toHaveLength(2);
		for (const e of edits) {
			expect(
				multiText.slice(
					lspDocument.offsetAt(e.range.start),
					lspDocument.offsetAt(e.range.end)
				)
			).toBe("hp");
		}
	});
});
