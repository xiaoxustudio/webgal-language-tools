import { describe, expect, it } from "vitest";
import { WebGalProject } from "@webgal/language-core";
import {
	computeRenameEdits,
	findRenameTarget,
	validateRenameName
} from "../src/features/rename";

const URI = "file:///game/scene/start.txt";
const TEXT = [
	"label:start;",
	"setVar:hp=10 -global;",
	"你的生命值是 {hp}。",
	"jumpLabel:start;",
	"label:end;",
	""
].join("\r\n");

const makeProject = () => {
	const project = new WebGalProject();
	const document = project.update(URI, TEXT);
	return { project, document };
};

describe("findRenameTarget", () => {
	it("`{hp}` 插值命中变量引用，区间是花括号内的名字", () => {
		const { document } = makeProject();
		const offset = TEXT.indexOf("{hp}") + 1;
		const target = findRenameTarget(document.script, offset);
		expect(target).toEqual({
			kind: "variable",
			name: "hp",
			span: {
				start: TEXT.indexOf("{hp}") + 1,
				end: TEXT.indexOf("{hp}") + 3
			}
		});
	});

	it("`setVar:hp=1;` 的名字上命中变量定义，用的是 nameSpan 而不是整段值", () => {
		const { document } = makeProject();
		const offset = TEXT.indexOf("setVar:hp") + "setVar:".length;
		const target = findRenameTarget(document.script, offset);
		expect(target?.kind).toBe("variable");
		expect(target?.name).toBe("hp");
		expect(TEXT.slice(target!.span.start, target!.span.end)).toBe("hp");
	});

	it("`label:start;` 与 `jumpLabel:start;` 都命中标签", () => {
		const { document } = makeProject();
		const labelOffset = TEXT.indexOf("label:start;") + "label:".length;
		const refOffset =
			TEXT.indexOf("jumpLabel:start;") + "jumpLabel:".length;
		for (const offset of [labelOffset, refOffset]) {
			const target = findRenameTarget(document.script, offset);
			expect(target?.kind).toBe("label");
			expect(target?.name).toBe("start");
			expect(TEXT.slice(target!.span.start, target!.span.end)).toBe(
				"start"
			);
		}
	});

	it("普通对话文本上没有可重命名目标", () => {
		const { document } = makeProject();
		const offset = TEXT.indexOf("你的生命值");
		expect(findRenameTarget(document.script, offset)).toBeUndefined();
	});
});

describe("computeRenameEdits", () => {
	it("标签重命名：定义 + 全部引用，都在本文件内", () => {
		const { project, document } = makeProject();
		const target = findRenameTarget(
			document.script,
			TEXT.indexOf("label:start;") + "label:".length
		)!;
		const result = computeRenameEdits({
			project,
			uri: URI,
			target,
			newName: "entrance",
			index: document.index
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.edits).toHaveLength(2);
		for (const edit of result.edits) {
			expect(edit.uri).toBe(URI);
			expect(TEXT.slice(edit.span.start, edit.span.end)).toBe("start");
			expect(edit.lineStarts.length).toBeGreaterThan(0);
		}
	});

	it("变量在别的场景文件里也有引用时整体拒绝（改一半会静默破坏其它场景）", () => {
		const project = new WebGalProject();
		const a = project.update("file:///game/scene/a.txt", "setVar:hp=1;\n");
		project.update("file:///game/scene/b.txt", "当前 {hp}。\n");
		const target = findRenameTarget(a.script, a.text.indexOf("hp"))!;
		const result = computeRenameEdits({
			project,
			uri: a.uri,
			target,
			newName: "life",
			index: a.index
		});
		expect(result).toMatchObject({ ok: false });
		if (result.ok) return;
		expect(result.reason).toContain("hp");
	});

	it("变量只在发起文件内出现时允许重命名", () => {
		const project = new WebGalProject();
		const only = project.update(
			"file:///game/scene/only.txt",
			"setVar:tmp=1;\n当前 {tmp}。\n"
		);
		const target = findRenameTarget(only.script, only.text.indexOf("tmp"))!;
		const result = computeRenameEdits({
			project,
			uri: only.uri,
			target,
			newName: "tempValue",
			index: only.index
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.edits).toHaveLength(2);
		for (const edit of result.edits) {
			expect(only.text.slice(edit.span.start, edit.span.end)).toBe("tmp");
		}
	});

	it("拒绝非法新名字", () => {
		const { project, document } = makeProject();
		const target = {
			kind: "label" as const,
			name: "start",
			span: { start: 0, end: 5 }
		};
		for (const newName of ["", "a b", "a{b}", "-abc", 'a"b', "a;b"]) {
			const result = computeRenameEdits({
				project,
				uri: URI,
				target,
				newName,
				index: document.index
			});
			expect(result.ok).toBe(false);
		}
	});

	it("拒绝与原名相同的新名字", () => {
		const { project, document } = makeProject();
		const target = {
			kind: "label" as const,
			name: "start",
			span: { start: 0, end: 5 }
		};
		expect(
			computeRenameEdits({
				project,
				uri: URI,
				target,
				newName: "start",
				index: document.index
			})
		).toMatchObject({ ok: false });
	});

	it("拒绝与本文件已有标签重名的新名字（start → end）", () => {
		const { project, document } = makeProject();
		const target = findRenameTarget(
			document.script,
			TEXT.indexOf("label:start;") + "label:".length
		)!;
		const result = computeRenameEdits({
			project,
			uri: URI,
			target,
			newName: "end",
			index: document.index
		});
		expect(result).toMatchObject({ ok: false });
		if (result.ok) return;
		expect(result.reason).toContain("end");
	});
});

describe("validateRenameName", () => {
	it("变量名沿用 core 的插值名规则：允许中文与点路径", () => {
		expect(validateRenameName("variable", "好感度")).toBeUndefined();
		expect(validateRenameName("variable", "hp_1")).toBeUndefined();
		expect(validateRenameName("variable", "stage.x")).toBeUndefined();
		expect(validateRenameName("variable", "1abc")).not.toBeUndefined();
		expect(validateRenameName("variable", "a b")).not.toBeUndefined();
		expect(validateRenameName("variable", "a{b}")).not.toBeUndefined();
	});
	it("标签只挡结构字符（没有插值那套约束）", () => {
		expect(validateRenameName("label", "入口-1")).toBeUndefined();
		expect(validateRenameName("label", "")).not.toBeUndefined();
		expect(validateRenameName("label", "a b")).not.toBeUndefined();
		expect(validateRenameName("label", "a;b")).not.toBeUndefined();
	});
});
