import { describe, expect, it } from "vitest";
import { findUnusedVariables } from "../src/analysis/unusedVariables";
import { WebGalProject } from "../src";
import type { VarSymbol } from "../src";

const SCENE_URI = (name: string) => `file:///game/scene/${name}`;

const symbol = (overrides: Partial<VarSymbol> = {}): VarSymbol => ({
	name: "x",
	span: { start: 7, end: 8 },
	line: 0,
	command: "setVar",
	isGlobal: false,
	isGetUserInput: false,
	inferredType: "number",
	statementText: "setVar:x=1;",
	...overrides
});

describe("findUnusedVariables（纯过滤）", () => {
	it("从未被读取的变量报 hint", () => {
		const diagnostics = findUnusedVariables({
			variables: new Map([["x", [symbol()]]]),
			readNames: new Set()
		});
		expect(
			diagnostics.map((item) => `${item.code}: ${item.message}`)
		).toEqual(['unused-variable: 变量 "x" 被赋值但从未被读取']);
		expect(diagnostics[0]!.severity).toBe("hint");
		expect(diagnostics[0]!.span).toEqual({ start: 7, end: 8 });
	});

	it("被读取过的变量不报", () => {
		expect(
			findUnusedVariables({
				variables: new Map([["x", [symbol()]]]),
				readNames: new Set(["x"])
			})
		).toEqual([]);
	});

	it("-global 变量跳过（读取点可能在场景之外）", () => {
		expect(
			findUnusedVariables({
				variables: new Map([["x", [symbol({ isGlobal: true })]]]),
				readNames: new Set()
			})
		).toEqual([]);
	});

	it("同一变量多次赋值时每个定义点各报一条", () => {
		const diagnostics = findUnusedVariables({
			variables: new Map([
				[
					"x",
					[
						symbol({ line: 0, span: { start: 7, end: 8 } }),
						symbol({ line: 3, span: { start: 20, end: 21 } })
					]
				]
			]),
			readNames: new Set()
		});
		expect(diagnostics.map((item) => item.line)).toEqual([0, 3]);
	});

	it("多个变量互不影响", () => {
		const diagnostics = findUnusedVariables({
			variables: new Map([
				["used", [symbol({ name: "used" })]],
				["unused", [symbol({ name: "unused" })]]
			]),
			readNames: new Set(["used"])
		});
		expect(diagnostics.map((item) => item.message)).toEqual([
			'变量 "unused" 被赋值但从未被读取'
		]);
	});
});

const brief = (project: WebGalProject, uri: string) =>
	project
		.getProjectDiagnostics(uri)
		.map((item) => `${item.code}: ${item.message}`);

describe("WebGalProject：未使用变量的项目级判定", () => {
	it("别处读过就不报（变量跨场景可见）", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "setVar:favor=0;");
		project.setSceneCatalog([
			{ name: "a.txt", text: "setVar:favor=0;" },
			{ name: "b.txt", text: "say:好感度{favor};" }
		]);
		expect(brief(project, SCENE_URI("a.txt"))).toEqual([]);
	});

	it("没有任何读取点时报 hint", () => {
		const project = new WebGalProject();
		const text = "setVar:tmp=1;";
		project.update(SCENE_URI("a.txt"), text);
		project.setSceneCatalog([{ name: "a.txt", text }]);
		expect(brief(project, SCENE_URI("a.txt"))).toEqual([
			'unused-variable: 变量 "tmp" 被赋值但从未被读取'
		]);
	});

	it("作用域不完整（未加载场景目录）时一律不报", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "setVar:tmp=1;");
		expect(brief(project, SCENE_URI("a.txt"))).toEqual([]);
	});

	it("-global 变量不报", () => {
		const project = new WebGalProject();
		const text = "setVar:Game_name=WebGal -global;";
		project.update(SCENE_URI("a.txt"), text);
		project.setSceneCatalog([{ name: "a.txt", text }]);
		expect(brief(project, SCENE_URI("a.txt"))).toEqual([]);
	});

	it("赋值语句本身不算读取（只有 {x} / 表达式才算读）", () => {
		const project = new WebGalProject();
		const text = "setVar:tmp=1;\nsetVar:tmp=2;";
		project.update(SCENE_URI("a.txt"), text);
		project.setSceneCatalog([{ name: "a.txt", text }]);
		expect(brief(project, SCENE_URI("a.txt"))).toEqual([
			'unused-variable: 变量 "tmp" 被赋值但从未被读取',
			'unused-variable: 变量 "tmp" 被赋值但从未被读取'
		]);
	});

	it("在 -when 表达式里被读取的变量不报", () => {
		const project = new WebGalProject();
		const text = "setVar:tmp=1;\nchangeScene:b.txt -when=tmp>0;";
		project.update(SCENE_URI("a.txt"), text);
		project.setSceneCatalog([
			{ name: "a.txt", text },
			{ name: "b.txt", text: "end;" }
		]);
		expect(brief(project, SCENE_URI("a.txt"))).toEqual([]);
	});

	it("文档更新后读取集合缓存失效", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "setVar:tmp=1;");
		project.setSceneCatalog([{ name: "a.txt", text: "setVar:tmp=1;" }]);
		expect(brief(project, SCENE_URI("a.txt"))).toHaveLength(1);
		project.update(SCENE_URI("b.txt"), "say:{tmp};");
		expect(brief(project, SCENE_URI("a.txt"))).toEqual([]);
	});
});
