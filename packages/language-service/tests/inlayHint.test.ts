import { describe, expect, it } from "vitest";
import {
	emptyScriptIndex,
	parseWebgalScript,
	WebGalProject
} from "@webgal/language-core";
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

describe("computeInlayHints：标签跟随 locale", () => {
	const TEXT = ["setVar:hp=10;", "getUserInput:who;", "setVar:ok=true;"].join(
		"\n"
	);

	const labels = (locale?: string) => {
		const document = prepare(TEXT);
		return computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "变量名后",
			locale
		}).map((hint) => hint.label);
	};

	it("zh-cn → 中文标签", () => {
		expect(labels("zh-cn")).toEqual([": 数字", ": 字符串", ": 布尔值"]);
	});

	it("zh 的各种写法都归到中文", () => {
		for (const locale of ["zh", "zh-CN", "zh_CN", "zh-Hans"]) {
			expect(labels(locale)[0]).toBe(": 数字");
		}
	});

	it("en / 未提供（历史行为）→ 英文标签", () => {
		for (const locale of ["en", "en-US", undefined] as const) {
			expect(labels(locale)).toEqual([
				": number",
				": string",
				": boolean"
			]);
		}
	});

	it("暂不支持的语言回退英语", () => {
		expect(labels("ja")[0]).toBe(": number");
	});
});

describe("computeInlayHints：匹配判据是「声明变量的指令」", () => {
	it("setVar 与 getUserInput 都会出提示（不能只剩 setVar）", () => {
		const document = prepare(
			["setVar:hp=1;", "getUserInput:who -title=名字;"].join("\n")
		);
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

	it("flag 形式的声明（callScene -writeReturnTo）也会出提示，类型 unknown", () => {
		const document = prepare(
			"callScene:check_key.txt -writeReturnTo=has_key;"
		);
		const zh = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "变量名后",
			locale: "zh-cn"
		});
		expect(zh.map((hint) => hint.label)).toEqual([": 未知"]);

		const en = computeInlayHints({
			script: document.script,
			index: document.index,
			showHint: "变量名后"
		});
		expect(en.map((hint) => hint.label)).toEqual([": unknown"]);
	});

	it("来源指令不在声明表里的符号不产生提示", () => {
		const script = parseWebgalScript("say:hi;", { uri: URI });
		const index = emptyScriptIndex(URI);
		index.variables.set("hp", [
			{
				name: "hp",
				span: { start: 4, end: 6 },
				line: 0,
				// 伪造一个「非声明指令」产生的符号：旧实现会照样出提示
				command: "say",
				isGlobal: false,
				isGetUserInput: false,
				inferredType: "number",
				statementText: "say:hi;"
			}
		]);
		expect(
			computeInlayHints({ script, index, showHint: "变量名后" })
		).toEqual([]);
	});
});
