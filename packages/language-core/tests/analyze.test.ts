import { describe, expect, it } from "vitest";
import { parseWebgalScript, scriptToDefinitionMap, scriptToDeps } from "../src";
import { listScenes, readScene } from "./fixtures";

describe("scriptToDefinitionMap", () => {
	const mapOf = (text: string) =>
		scriptToDefinitionMap(parseWebgalScript(text));

	it("提取 setVar 变量名与初值", () => {
		const map = mapOf("setVar:heroine=WebGAL;\n");
		expect(Object.keys(map.setVar)).toEqual(["heroine"]);
		const token = map.setVar.heroine[0];
		expect(token.value).toBe("WebGAL");
		expect(token.position?.line).toBe(0);
	});

	it("识别 -global 变量", () => {
		const map = mapOf("setVar:a=1 -global;\n");
		expect(map.setVar.a[0].isGlobal).toBe(true);
	});

	it("提取 label 定义，位置指向真实名字", () => {
		const map = mapOf("label:ending1;\n");
		expect(Object.keys(map.label)).toEqual(["ending1"]);
		expect(map.label.ending1[0].position).toEqual({
			line: 0,
			character: 6
		});
	});

	it("提取 getUserInput 到变量表", () => {
		const map = mapOf("getUserInput:name;\n");
		expect(map.setVar.name[0].isGetUserInput).toBe(true);
	});

	it("解析 choose 的分支项（含带空格的中文选项）", () => {
		const map = mapOf("choose:中文:demo_zh_cn.txt|English:demo_en.txt;\n");
		const choose = map.choose[0];
		expect(choose.options).toEqual([
			{ text: "中文", value: "demo_zh_cn.txt" },
			{ text: "English", value: "demo_en.txt" }
		]);

		expect(
			mapOf("choose: 选项A:a.txt | 选项B:b.txt;").choose[0].options
		).toEqual([
			{ text: "选项A", value: "a.txt" },
			{ text: "选项B", value: "b.txt" }
		]);
	});

	it("把前置注释作为变量描述", () => {
		const map = mapOf("; 主角好感度\nsetVar:favor=0;\n");
		expect(map.setVar.favor[0].desc).toBe(" 主角好感度");
	});

	it("注释行里的 label 不算定义", () => {
		const map = mapOf(";label:l2d;\nlabel:real;\n");
		expect(Object.keys(map.label)).toEqual(["real"]);
	});

	it("setVar 值不再被空格截断", () => {
		const map = mapOf("setVar:func=variable interpolation;");
		expect(map.setVar.func[0].value).toBe("variable interpolation");
	});

	it("对空文本返回空表", () => {
		const map = mapOf("");
		expect(map).toEqual({ label: {}, setVar: {}, choose: {}, deps: [] });
	});
});

describe("scriptToDeps", () => {
	const depsOf = (text: string) => scriptToDeps(parseWebgalScript(text));

	it("收集 changeScene / callScene / choose 引用的场景文件", () => {
		const deps = depsOf(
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
			["choose", "d.txt"],
			["changeScene", "notAScene"]
		]);
	});

	it("非 .txt 的场景引用也会记录，交给 unknown-scene-file 诊断", () => {
		expect(depsOf("changeScene:bg.png;").map((d) => d.fileName)).toEqual([
			"bg.png"
		]);
	});

	it("记录行号，列号指向被引用的文件名（不是命令起始）", () => {
		const deps = depsOf("setVar:a=1;\nchangeScene:x.txt;");
		expect(deps[0].line).toBe(1);
		expect(deps[0].position.character).toBe(12);
	});

	it("带空格的 choose 解析出全部场景依赖", () => {
		expect(
			depsOf("choose: Lip:demo_animation.txt | Var:demo_var.txt;").map(
				(d) => d.fileName
			)
		).toEqual(["demo_animation.txt", "demo_var.txt"]);
	});

	it("第一个选项是 label 时，后面的 .txt 仍能被识别", () => {
		expect(
			depsOf("choose: A:someLabel | B:demo.txt;").map((d) => d.fileName)
		).toEqual(["demo.txt"]);
	});
});

describe("真实语料快照（example/game/scene）", () => {
	for (const name of listScenes()) {
		it(`scriptToDefinitionMap: ${name}`, () => {
			expect(
				scriptToDefinitionMap(parseWebgalScript(readScene(name)))
			).toMatchSnapshot();
		});

		it(`scriptToDeps: ${name}`, () => {
			expect(
				scriptToDeps(parseWebgalScript(readScene(name)))
			).toMatchSnapshot();
		});
	}
});
