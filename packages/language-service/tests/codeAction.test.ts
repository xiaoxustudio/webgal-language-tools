import { describe, expect, it } from "vitest";
import { parseWebgalScript } from "@webgal/language-core";
import { computeCodeActions } from "../src/features/codeAction";

const actionsFor = (text: string, start: number, end = start) =>
	computeCodeActions({
		script: parseWebgalScript(text),
		text,
		range: { start, end }
	});

describe("computeCodeActions", () => {
	it("拼错的指令给出「改为 xxx」的替换", () => {
		const text = "changBg:bg.png;";
		const [action] = actionsFor(text, 0, 7);
		expect(action!.title).toBe('改为 "changeBg"');
		expect(text.slice(action!.span.start, action!.span.end)).toBe(
			"changBg"
		);
		expect(action!.newText).toBe("changeBg");
	});

	it("拼错的参数只替换参数名（保留 - 与值）", () => {
		const text = "changeBg:bg.png -duraton=300;";
		const start = text.indexOf("duraton");
		const [action] = actionsFor(text, start, start + 7);
		expect(action!.title).toBe('改为 "-duration"');
		expect(text.slice(action!.span.start, action!.span.end)).toBe(
			"duraton"
		);
		expect(action!.newText).toBe("duration");
	});

	it('缺分号时给出插入编辑（空区间 + ";"）', () => {
		const text = "changeBg:bg.png";
		const [action] = actionsFor(text, text.length);
		expect(action!.title).toContain("补充分号");
		expect(action!.span.start).toBe(action!.span.end);
		expect(action!.newText).toBe(";");
	});

	it("多行语句已经有分号，不再提示补分号", () => {
		const text = "changeBg:bg.png\n  -next;";
		expect(actionsFor(text, text.length)).toEqual([]);
	});

	it("正常语句没有可用修复", () => {
		expect(actionsFor("changeBg:bg.png;", 3)).toEqual([]);
	});

	it("没有 AST 时安全返回空（补全还没解析时不会炸）", () => {
		expect(
			computeCodeActions({
				script: undefined,
				text: "x",
				range: { start: 0, end: 0 }
			})
		).toEqual([]);
	});
});
