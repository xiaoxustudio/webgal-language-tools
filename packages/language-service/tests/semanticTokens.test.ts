import { describe, expect, it } from "vitest";
import { parseWebgalScript, type WebGalScript } from "@webgal/language-core";
import { computeSemanticTokens } from "../src/features/semanticTokens";

const parse = (text: string): WebGalScript =>
	parseWebgalScript(text, { uri: "file:///game/scene/t.txt" });

const render = (script: WebGalScript): string[] =>
	computeSemanticTokens(script).map((token) => {
		const text = script.text.slice(token.span.start, token.span.end);
		const modifiers = token.modifiers?.length
			? `#${token.modifiers.join(",")}`
			: "";
		return `${token.type}@${text}${modifiers}`;
	});

describe("computeSemanticTokens", () => {
	it("已识别的命令名标 keyword", () => {
		expect(render(parse("say:你好;"))).toEqual(["keyword@say"]);
	});

	it("未识别的行是对话，不标 keyword（TextMate 会误判）", () => {
		expect(render(parse("你好世界;"))).toEqual([]);
		expect(render(parse("{heroine}:你好世界;"))).toEqual([
			"variable@heroine"
		]);
	});

	it("注释整行标 comment", () => {
		expect(render(parse(";这里是注释"))).toEqual(["comment@;这里是注释"]);
	});

	it("setVar 的变量定义带 declaration 修饰符", () => {
		expect(render(parse("setVar:hp=10;"))).toEqual([
			"keyword@setVar",
			"variable@hp#declaration",
			"number@10"
		]);
	});

	it("插值只标名字，不含花括号", () => {
		expect(render(parse("say:{hp};"))).toEqual([
			"keyword@say",
			"variable@hp"
		]);
	});

	it("flag 名标 parameter，表达式里的变量与数字分别标注", () => {
		expect(render(parse("changeBg:a.png -when=hp>1;"))).toEqual([
			"keyword@changeBg",
			"string@a.png",
			"parameter@when",
			"variable@hp",
			"number@1"
		]);
	});

	it("整段是插值的动态资源只标变量，不标 string", () => {
		expect(render(parse("changeBg:{bg};"))).toEqual([
			"keyword@changeBg",
			"variable@bg"
		]);
	});

	it("动态资源按插值切段，两边的字面部分各得一个 string", () => {
		expect(render(parse("changeBg:bg_{v}.png;"))).toEqual([
			"keyword@changeBg",
			"string@bg_",
			"variable@v",
			"string@.png"
		]);
	});

	it("场景文件名标 string", () => {
		expect(render(parse("changeScene:start.txt;"))).toEqual([
			"keyword@changeScene",
			"string@start.txt"
		]);
	});

	it("label 定义带 declaration，jumpLabel 引用不带", () => {
		const script = parse(["label:start;", "jumpLabel:start;"].join("\n"));
		expect(render(script)).toEqual([
			"keyword@label",
			"function@start#declaration",
			"keyword@jumpLabel",
			"function@start"
		]);
	});

	it("choose 的分支目标各自成 token，分支文本不着色", () => {
		const script = parse("choose:去学校:a.txt|回家:home;");
		expect(render(script)).toEqual([
			"keyword@choose",
			"string@a.txt",
			"function@home"
		]);
	});

	it("getUserInput 的变量也是声明", () => {
		expect(render(parse("getUserInput:name;"))).toEqual([
			"keyword@getUserInput",
			"variable@name#declaration"
		]);
	});

	describe("输出必须满足 LSP 协议约束", () => {
		const CORPUS = [
			";注释行",
			"label:start;",
			"setVar:hp=10 -global;",
			"你的生命值是 {hp}，随机数 {rand}。",
			"changeBg:bg_{v}.png -next -enter=fadeIn;",
			"choose:去学校:a.txt|回家:home;",
			"jumpLabel:start;",
			'setTransform:{"position": {"x": 500}};',
			"end;"
		].join("\n");

		const tokens = computeSemanticTokens(parse(CORPUS));

		it("按起点升序排列", () => {
			const starts = tokens.map((token) => token.span.start);
			expect(starts).toEqual([...starts].sort((a, b) => a - b));
		});

		it("互不重叠", () => {
			for (let i = 1; i < tokens.length; i++) {
				expect(tokens[i]!.span.start).toBeGreaterThanOrEqual(
					tokens[i - 1]!.span.end
				);
			}
		});

		it("每个 token 都在单行内", () => {
			for (const token of tokens) {
				expect(
					CORPUS.slice(token.span.start, token.span.end)
				).not.toContain("\n");
			}
		});

		it("不产生零长度 token", () => {
			for (const token of tokens) {
				expect(token.span.end).toBeGreaterThan(token.span.start);
			}
		});
	});
});
