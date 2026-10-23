import { describe, expect, it } from "vitest";
import { validateText } from "../src";
import { listScenes, readScene } from "./fixtures";

const codes = (text: string) =>
	validateText(text, 1000).map((item) => item.code);

describe("validateText", () => {
	it("报告缺少结束标识", () => {
		expect(codes("changeBg:bg.webp")).toContain("MISSING_ENDING_SEMICOLON");
	});

	it("多行语句不会被误报成缺分号", () => {
		expect(codes("changeBg:bg.webp\n  -next\n  -enter=fadeIn;")).toEqual(
			[]
		);
	});

	it("报告以数字开头的变量名", () => {
		expect(codes("setVar:1abc=1;")).toContain("VAR_STARTS_WITH_NUMBER");
	});

	it("官方写法 `cmd:value;` 不报错（不再要求冒号后加空格）", () => {
		expect(codes("changeBg:bg.webp -next;\nsetVar:a=1;\n")).toEqual([]);
	});

	it("参数前多个空格不再算错误（官方解析按 ` -` 切分，多空格无害）", () => {
		expect(codes("changeBg:bg.webp   -next;")).toEqual([]);
	});

	it("报告插值花括号内的空格", () => {
		expect(codes("say:{ a };")).toContain("SPACES_IN_INTERPOLATION");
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
