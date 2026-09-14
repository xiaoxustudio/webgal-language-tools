import { describe, expect, it } from "vitest";
import { analyzeWebgalDeps, analyzeWebgalText } from "../src";
import { listScenes, readScene } from "./fixtures";

/**
 * 基线测试：锁住当前 `analyzeWebgalText` / `analyzeWebgalDeps` 的行为。
 * Phase 1 用 Lexer + Parser 重写后，这批用例必须仍然通过。
 */
describe("analyzeWebgalText", () => {
	it("提取 setVar 变量名与初值", () => {
		const map = analyzeWebgalText("setVar:heroine=WebGAL;\n");
		expect(Object.keys(map.setVar)).toEqual(["heroine"]);
		const token = map.setVar.heroine[0];
		expect(token.value).toBe("WebGAL");
		expect(token.position?.line).toBe(0);
	});

	it("识别 -global 变量", () => {
		const map = analyzeWebgalText("setVar:a=1 -global;\n");
		expect(map.setVar.a[0].isGlobal).toBe(true);
	});

	it("提取 label 定义", () => {
		const map = analyzeWebgalText("label:ending1;\n");
		expect(Object.keys(map.label)).toEqual(["ending1"]);
	});

	it("提取 getUserInput 到变量表", () => {
		const map = analyzeWebgalText("getUserInput:name;\n");
		expect(map.setVar.name[0].isGetUserInput).toBe(true);
	});

	it("解析 choose 的分支项", () => {
		const map = analyzeWebgalText(
			"choose:中文:demo_zh_cn.txt|English:demo_en.txt;\n"
		);
		const choose = map.choose[0];
		expect(choose.options).toEqual([
			{ text: "中文", value: "demo_zh_cn.txt" },
			{ text: "English", value: "demo_en.txt" }
		]);
	});

	it("把前置注释作为变量描述", () => {
		const map = analyzeWebgalText("; 主角好感度\nsetVar:favor=0;\n");
		expect(map.setVar.favor[0].desc).toBe(" 主角好感度");
	});

	it("对空文本返回空表", () => {
		const map = analyzeWebgalText("");
		expect(map).toEqual({ label: {}, setVar: {}, choose: {}, deps: [] });
	});
});

describe("analyzeWebgalDeps", () => {
	it("收集 changeScene / callScene / choose 引用的场景文件", () => {
		const deps = analyzeWebgalDeps(
			[
				"changeScene:a.txt;",
				"callScene:b.txt;",
				"choose:x:c.txt|y:d.txt;",
				"changeScene:notAScene;"
			].join("\n")
		);
		expect(deps.map((d) => [d.command, d.fileName])).toEqual([
			["changeScene", "a.txt"],
			["callScene", "b.txt"],
			["choose", "c.txt"],
			["choose", "d.txt"]
		]);
	});

	it("只认 .txt 结尾的场景", () => {
		expect(analyzeWebgalDeps("changeScene:bg.png;")).toEqual([]);
	});

	it("记录行号与列号", () => {
		const deps = analyzeWebgalDeps("setVar:a=1;\nchangeScene:x.txt;");
		expect(deps[0].line).toBe(1);
		expect(deps[0].position.character).toBe(0);
	});
});

describe("真实语料快照（example/game/scene）", () => {
	for (const name of listScenes()) {
		it(`analyzeWebgalText: ${name}`, () => {
			expect(analyzeWebgalText(readScene(name))).toMatchSnapshot();
		});

		it(`analyzeWebgalDeps: ${name}`, () => {
			expect(analyzeWebgalDeps(readScene(name))).toMatchSnapshot();
		});
	}
});
