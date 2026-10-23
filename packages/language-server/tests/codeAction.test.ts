import { describe, expect, it } from "vitest";
import { TextDocument } from "vscode-languageserver-textdocument";
import { WebGalProject } from "@webgal/language-core";
import onCodeAction from "../src/events/onCodeAction";

const URI = "file:///game/scene/t.txt";

const run = (text: string, start: number, end = start) => {
	const document = TextDocument.create(URI, "webgal", 0, text);
	const project = new WebGalProject();
	project.update(URI, text);
	return onCodeAction()(
		document,
		{
			start: document.positionAt(start),
			end: document.positionAt(end)
		},
		project.get(URI)!.script,
		URI
	);
};

describe("provideCodeActions（适配层）", () => {
	it("拼错的指令产出 quickfix，编辑指回本文档", () => {
		const text = "changBg:bg.png;";
		const [action] = run(text, 0, 7);
		expect(action!.kind).toBe("quickfix");
		expect(action!.title).toBe('改为 "changeBg"');
		const edit = action!.edit!.changes![URI]![0]!;
		expect(edit.newText).toBe("changeBg");
		expect(
			text.slice(
				TextDocument.create(URI, "webgal", 0, text).offsetAt(
					edit.range.start
				),
				TextDocument.create(URI, "webgal", 0, text).offsetAt(
					edit.range.end
				)
			)
		).toBe("changBg");
	});

	it("缺分号时是插入编辑（零宽区间）", () => {
		const text = "changeBg:bg.png";
		const [action] = run(text, text.length);
		const edit = action!.edit!.changes![URI]![0]!;
		expect(edit.range.start).toEqual(edit.range.end);
		expect(edit.newText).toBe(";");
	});

	it("没有可修的地方时返回空数组", () => {
		expect(run("changeBg:bg.png;", 4)).toEqual([]);
	});
});
