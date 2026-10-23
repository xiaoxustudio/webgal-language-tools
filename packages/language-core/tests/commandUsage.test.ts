import { describe, expect, it } from "vitest";
import { buildScriptIndex, parseWebgalScript } from "../src";
import type { SemanticDiagnostic } from "../src";

const diagnosticsOf = (text: string): SemanticDiagnostic[] =>
	buildScriptIndex(parseWebgalScript(text)).diagnostics;

const codesOf = (text: string) => diagnosticsOf(text).map((item) => item.code);

describe("unknown-command：只报「像某个已知指令」的写法", () => {
	it("拼错一个字符时给出最接近的指令", () => {
		const [diagnostic] = diagnosticsOf("changBg:bg.png;");
		expect(diagnostic).toMatchObject({
			code: "unknown-command",
			severity: "warning"
		});
		expect(diagnostic!.message).toContain("changeBg");
	});

	it("大小写不一致时直接纠正", () => {
		const [diagnostic] = diagnosticsOf("ChangeBg:bg.png;");
		expect(diagnostic!.message).toContain('"changeBg"');
	});

	it("中文说话人、英文说话人都不报错", () => {
		expect(codesOf("角色A:你好;")).toEqual([]);
		expect(codesOf("Alice:hello;")).toEqual([]);
		expect(codesOf("Bob:hi;")).toEqual([]);
		expect(codesOf("Saya:hi;")).toEqual([]);
	});

	it("无文档但引擎认识的命令不报错", () => {
		expect(codesOf("if:a>1;")).not.toContain("unknown-command");
		expect(codesOf("chooseLabel:分支;")).not.toContain("unknown-command");
		expect(codesOf("setFilter:blur;")).not.toContain("unknown-command");
	});

	it("没有冒号的语句不当命令检查", () => {
		expect(codesOf("hello;")).toEqual([]);
	});
});

describe("unknown-argument：只报疑似拼错的参数", () => {
	it("参数拼错一个字符时给出提示", () => {
		const [diagnostic] = diagnosticsOf("changeBg:bg.png -duraton=300;");
		expect(diagnostic).toMatchObject({
			code: "unknown-argument",
			severity: "hint"
		});
		expect(diagnostic!.message).toContain("-duration");
	});

	it("大小写不一致的参数也提示", () => {
		const [diagnostic] = diagnosticsOf("changeBg:bg.png -Ease=easeOut;");
		expect(diagnostic!.message).toContain("-ease");
	});

	it("引擎接受但文档没收录的参数不误报（say 的 -hold、changeFigure 的 -center）", () => {
		expect(codesOf("say:hi -hold;")).toEqual([]);
		expect(codesOf("changeFigure:a.png -center;")).toEqual([]);
	});

	it("完全无关的参数不报（交给引擎忽略）", () => {
		expect(codesOf("changeBg:bg.png -whatever=1;")).toEqual([]);
	});
});

describe("ignored-continuation：分号之后的续行不会执行", () => {
	it("先收尾再写续行时给出警告", () => {
		const [diagnostic] = diagnosticsOf("changeBg:a.png;\n  -next;");
		expect(diagnostic).toMatchObject({
			code: "ignored-continuation",
			severity: "warning"
		});
	});

	it("正常多行语句没有警告", () => {
		expect(codesOf("changeBg:a.png\n  -next;")).toEqual([]);
	});
});
