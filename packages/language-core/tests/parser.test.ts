import { describe, expect, it } from "vitest";
import {
	analyzeScript,
	parseWebgalScript,
	scriptToDeps,
	scriptToDocumentLinks,
	scriptToFoldingRanges
} from "../src";
import type { Argument, ValueNode } from "../src/ast/types";

const positional = (text: string): ValueNode | undefined => {
	const script = parseWebgalScript(text);
	const arg = script.statements[0]?.args.find((a) => a.kind === "positional");
	return arg?.value;
};

const flags = (text: string): Argument[] => {
	const script = parseWebgalScript(text);
	return script.statements[0]?.args.filter((a) => a.kind === "flag") ?? [];
};

describe("值语义分类", () => {
	it("changeBg → resource(background)", () => {
		expect(positional("changeBg:bg.webp -next;")).toMatchObject({
			kind: "resource",
			path: "bg.webp",
			resourceType: "background"
		});
	});

	it("changeScene → scene", () => {
		expect(positional("changeScene:demo.txt;")).toMatchObject({
			kind: "scene",
			file: "demo.txt"
		});
	});

	it("label → labelDef", () => {
		expect(positional("label:start;")).toMatchObject({
			kind: "labelDef",
			name: "start"
		});
	});

	it("jumpLabel → labelRef", () => {
		expect(positional("jumpLabel:start;")).toMatchObject({
			kind: "labelRef",
			name: "start"
		});
	});

	it("setVar → varDef（含 init 表达式）", () => {
		expect(positional("setVar:hp=10;")).toMatchObject({
			kind: "varDef",
			name: "hp",
			isGlobal: false,
			isGetUserInput: false
		});
	});

	it("getUserInput → varDef(isGetUserInput)", () => {
		expect(
			positional("getUserInput:name -title=如何称呼你;")
		).toMatchObject({
			kind: "varDef",
			name: "name",
			isGetUserInput: true
		});
	});

	it("-global 才是全局；-notglobal 不算", () => {
		expect(positional("setVar:a=1 -global;")).toMatchObject({
			isGlobal: true
		});
		expect(positional("setVar:a=1 -notglobal;")).toMatchObject({
			isGlobal: false
		});
	});

	it("setAnimation → animation", () => {
		expect(positional("setAnimation:move-front-and-back;")).toMatchObject({
			kind: "animation",
			name: "move-front-and-back"
		});
	});

	it("if → expression", () => {
		expect(positional("if:a>2;")).toMatchObject({
			kind: "expression",
			source: "a>2"
		});
	});

	it("choose → options，目标按 .txt 判定为 scene / labelRef", () => {
		expect(positional("choose:中文:a.txt|English:b;")).toMatchObject({
			kind: "options",
			items: [
				{ text: "中文", target: { kind: "scene", file: "a.txt" } },
				{ text: "English", target: { kind: "labelRef", name: "b" } }
			]
		});
	});

	it("choose 支持空格与转义冒号", () => {
		const value = positional(
			"choose: cherryBlossoms:cherryBlossoms | rain:rain;"
		);
		expect(value).toMatchObject({ kind: "options" });
		expect((value as { items: unknown[] }).items).toHaveLength(2);
	});

	it("say 的插值 {var} 被扫成 varRef", () => {
		const value = positional("say:你好 {name}，今天是 {day};");
		expect(value).toMatchObject({ kind: "literal" });
		const interpolations = (value as { interpolations: { name: string }[] })
			.interpolations;
		expect(interpolations.map((i) => i.name)).toEqual(["name", "day"]);
	});

	it("\\{bg\\} 转义后不产生插值", () => {
		const value = positional("say:\\{bg\\};");
		expect((value as { interpolations: unknown[] }).interpolations).toEqual(
			[]
		);
	});
});

describe("flag 解析", () => {
	it("-when 的值是 expression", () => {
		expect(flags("changeBg:bg.webp -when=a>2;")[0]).toMatchObject({
			kind: "flag",
			name: "when",
			value: { kind: "expression", source: "a>2" }
		});
	});

	it("-vocal=x.wav → resource(vocal)", () => {
		expect(flags("say:hi -vocal=v1.wav;")[0]).toMatchObject({
			name: "vocal",
			value: { kind: "resource", path: "v1.wav", resourceType: "vocal" }
		});
	});

	it("-v1.wav 语音简写整体作为资源", () => {
		expect(flags("say:hi -v1.wav;")[0]).toMatchObject({
			name: "v1",
			value: { kind: "resource", path: "v1.wav" }
		});
	});

	it("-enter=enter-from-left → animation", () => {
		expect(
			flags("changeFigure:stand.webp -enter=enter-from-left;")[0]
		).toMatchObject({
			name: "enter",
			value: { kind: "animation", name: "enter-from-left" }
		});
	});

	it("负数不会被误判为 flag", () => {
		expect(flags("say:温度是 -5 度;")).toEqual([]);
	});

	it("无值 flag（-next）值为空 literal", () => {
		expect(flags("changeBg:bg.webp -next;")[0]).toMatchObject({
			name: "next"
		});
	});
});

describe("派生分析", () => {
	it("deps：callScene / changeScene / choose 分支", () => {
		const deps = scriptToDeps(
			parseWebgalScript(
				[
					"callScene:a.txt;",
					"changeScene:b.txt;",
					"choose:x:c.txt|y:someLabel;"
				].join("\n")
			)
		);
		expect(deps.map((d) => [d.command, d.fileName])).toEqual([
			["callScene", "a.txt"],
			["changeScene", "b.txt"],
			["choose", "c.txt"]
		]);
	});

	it("documentLinks：只认带资源扩展名的值", () => {
		const links = scriptToDocumentLinks(
			parseWebgalScript(
				"changeBg:bg.webp -next;\nbgm:a.mp3 -volume=80;\n"
			)
		);
		expect(links.map((l) => l.text)).toEqual(["bg.webp", "a.mp3"]);
	});

	it("documentLinks：多级资源路径整体识别（支持两种路径分隔符）", () => {
		const paths = [
			"figure/1/closed_eyes.png",
			String.raw`figure\1\closed_eyes.png`
		];
		const text = paths
			.map((path) => `changeFigure:${path};`)
			.join("\n");
		const links = scriptToDocumentLinks(parseWebgalScript(text));

		expect(links.map((link) => link.text)).toEqual(paths);
		expect(links.map((link) => [link.start, link.end])).toEqual(
			paths.map((path) => [13, 13 + path.length])
		);
	});

	it("documentLinks：插值与数字不是链接", () => {
		const links = scriptToDocumentLinks(
			parseWebgalScript("changeBg:{bg};\nbgm:a.mp3 -enter=3000;\n")
		);
		expect(links.map((l) => l.text)).toEqual(["a.mp3"]);
	});

	it("foldingRanges：label 到下一个 label / end 之前，末尾空行不入区", () => {
		const text = ["label:a;", "changeBg:x;", "", "label:b;", "end;"].join(
			"\n"
		);
		expect(scriptToFoldingRanges(parseWebgalScript(text))).toEqual([
			{ startLine: 0, endLine: 1, collapsedText: "a" }
		]);
	});

	it("foldingRanges：注释里的 label 不产生区域", () => {
		const text = [";label:l2d;", "changeBg:x;", "", "end;"].join("\n");
		expect(scriptToFoldingRanges(parseWebgalScript(text))).toEqual([]);
	});

	it("analyzeScript 一次解析产出全部数据", () => {
		const analysis = analyzeScript(
			parseWebgalScript("setVar:a=1;\nchangeScene:b.txt;\n")
		);
		expect(Object.keys(analysis.definitionMap.setVar)).toEqual(["a"]);
		expect(analysis.deps.map((d) => d.fileName)).toEqual(["b.txt"]);
		expect(analysis.lines).toHaveLength(3);
	});
});
