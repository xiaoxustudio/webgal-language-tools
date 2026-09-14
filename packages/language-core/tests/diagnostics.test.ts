import { describe, expect, it } from "vitest";
import { validateText } from "../src";
import { listScenes, readScene } from "./fixtures";

const ids = (text: string) =>
	validateText(text, 1000).map((item) => item.category);

describe("validateText", () => {
	it("报告指令参数前多余空格", () => {
		expect(ids("changeBg:bg.webp   -next;")).toContain(
			"指令格式不规范 EXTRA_SPACES"
		);
	});

	it("报告以数字开头的变量名", () => {
		expect(ids("setVar:1abc=1;")).toContain(
			"变量命名不规范 VAR_STARTS_WITH_NUMBER"
		);
	});

	it("报告缺少结束标识", () => {
		expect(ids("changeBg:bg.webp")).toContain(
			"语句不规范 MISSING_ENDING_SEMICOLON"
		);
	});

	it("冒号后带空格的规范语句不报错", () => {
		// MISSING_SPACE_AFTER_COLON 规则要求 `key: value` 形式，
		// 这也是 formatText 产出的格式，两者定义保持一致。
		expect(ids("changeBg: bg.webp -next;\nsetVar: a=1;\n")).toEqual([]);
	});

	it("冒号后缺空格会报指令不规范", () => {
		expect(ids("changeBg:bg.webp -next;")).toContain(
			"指令不规范 MISSING_SPACE_AFTER_COLON"
		);
	});

	it("受 maxProblems 限制", () => {
		const many = "setVar:1a=1;\nsetVar:2a=1;\nsetVar:3a=1;\n";
		expect(validateText(many, 1).length).toBeLessThanOrEqual(1);
	});
});

describe("诊断真实语料快照（example/game/scene）", () => {
	for (const name of listScenes()) {
		it(`validateText: ${name}`, () => {
			expect(validateText(readScene(name), 1000)).toMatchSnapshot();
		});
	}
});
