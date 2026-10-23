import { describe, expect, it } from "vitest";
import { WebGalProject } from "@webgal/language-core";
import { computeInlayHints } from "../src/features/inlayHint";

const URI = "file:///game/scene/t.txt";

const prepare = (text: string) => {
	const project = new WebGalProject();
	return project.update(URI, text);
};

const TEXT = ["setVar:hp=10;", "setVar:name=getUserInput;", "say:hi;"].join(
	"\n"
);

describe("computeInlayHints", () => {
	it("关闭时没有任何提示", () => {
		const document = prepare(TEXT);
		expect(
			computeInlayHints({
				script: document.script,
				index: document.index,
				showHint: "关闭"
			})
		).toEqual([]);
	});

	it("默认（变量名后）锚在变量名结束处，paddingLeft", () => {
		const document = prepare(TEXT);
		const hints = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "变量名后"
		});
		expect(hints).toHaveLength(2);
		const [hp] = hints;
		expect(TEXT.slice(hp!.offset - 2, hp!.offset)).toBe("hp");
		expect(hp!.label).toBe(": number");
		expect(hp!.paddingLeft).toBe(true);
		expect(hp!.paddingRight).toBe(false);
	});

	it("变量名前与最前面都 paddingRight（提示在名字左侧）", () => {
		const document = prepare(TEXT);
		const before = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "变量名前"
		});
		expect(TEXT.slice(before[0]!.offset, before[0]!.offset + 2)).toBe("hp");
		expect(before[0]!.paddingRight).toBe(true);

		const first = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "最前面"
		});
		expect(first[0]!.offset).toBe(0);
		expect(first[0]!.paddingRight).toBe(true);
	});

	it("最后面锚在该行行尾（不含 \\r，与 split(/\\r?\\n/) 对齐）", () => {
		const text = ["setVar:hp=1;", "say:hi;", ""].join("\r\n");
		const document = prepare(text);
		const hints = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "最后面"
		});
		expect(hints).toHaveLength(1);
		expect(hints[0]!.offset).toBe("setVar:hp=1;".length);
		expect(text.slice(hints[0]!.offset, hints[0]!.offset + 2)).toBe("\r\n");
		expect(hints[0]!.paddingLeft).toBe(true);
	});

	it("getUserInput 的变量推断为 string，且按定义顺序输出", () => {
		const document = prepare(TEXT);
		const hints = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "变量名后"
		});
		expect(hints.map((hint) => hint.label)).toEqual([
			": number",
			": string"
		]);
	});

	it("重复定义同一变量会产生多条提示", () => {
		const document = prepare(
			["setVar:bg=1;", "setVar:bg=2;", "changeBg:{bg};"].join("\n")
		);
		const hints = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "变量名后"
		});
		expect(hints).toHaveLength(2);
	});
});
