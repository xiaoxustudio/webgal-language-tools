import { describe, expect, it } from "vitest";
import { WebGalProject } from "../src";

const URI = (name: string) => `file:///game/scene/${name}`;

describe("WebGalProject：两个实例互不影响", () => {
	it("文档注册表互不可见（同名文件也是两份）", () => {
		const a = new WebGalProject();
		const b = new WebGalProject();
		a.update(URI("t.txt"), "setVar:hp=1;");
		b.update(URI("t.txt"), "setVar:mp=2;");

		expect([...a.get(URI("t.txt"))!.index.variables.keys()]).toEqual([
			"hp"
		]);
		expect([...b.get(URI("t.txt"))!.index.variables.keys()]).toEqual([
			"mp"
		]);
		expect(a.getAllDocuments()).toHaveLength(1);
		expect(b.getAllDocuments()).toHaveLength(1);
	});

	it("场景目录互不可见（跨文件语义诊断不会串味）", () => {
		const a = new WebGalProject();
		const b = new WebGalProject();
		const text = "changeScene:missing.txt;";
		a.update(URI("t.txt"), text);
		b.update(URI("t.txt"), text);

		a.setSceneCatalog([{ name: "t.txt", text }]);
		expect(a.isCatalogReady()).toBe(true);
		expect(b.isCatalogReady()).toBe(false);
		expect(
			a.getProjectDiagnostics(URI("t.txt")).map((item) => item.code)
		).toEqual(["unknown-scene-file"]);
		expect(b.getProjectDiagnostics(URI("t.txt"))).toEqual([]);
	});

	it("变量作用域互不可见（未定义变量判定不串味）", () => {
		const a = new WebGalProject();
		const b = new WebGalProject();
		a.update(URI("a.txt"), "say:{favor};");
		a.setSceneCatalog([
			{ name: "a.txt", text: "say:{favor};" },
			{ name: "b.txt", text: "setVar:favor=0;" }
		]);
		b.update(URI("a.txt"), "say:{favor};");
		b.setSceneCatalog([{ name: "a.txt", text: "say:{favor};" }]);

		expect(a.getProjectDiagnostics(URI("a.txt"))).toEqual([]);
		expect(
			b.getProjectDiagnostics(URI("a.txt")).map((item) => item.code)
		).toEqual(["undefined-variable"]);
	});

	it("引用查询与依赖图互不污染", () => {
		const a = new WebGalProject();
		const b = new WebGalProject();
		a.update(URI("x.txt"), "setVar:shared=1;");
		a.update(URI("y.txt"), "say:{shared};");
		b.update(URI("x.txt"), "setVar:shared=1;");

		const withDeclaration = { includeDeclaration: true } as const;
		expect(
			a.findReferences("variable", "shared", withDeclaration)
		).toHaveLength(2);
		expect(
			b.findReferences("variable", "shared", withDeclaration)
		).toHaveLength(1);
		expect(b.getDependents("y.txt")).toEqual([]);
	});

	it("close() 只影响自己（显式清理，杜绝泄漏）", () => {
		const a = new WebGalProject();
		const b = new WebGalProject();
		a.update(URI("t.txt"), "setVar:hp=1;");
		b.update(URI("t.txt"), "setVar:hp=1;");

		a.close(URI("t.txt"));
		expect(a.get(URI("t.txt"))).toBeUndefined();
		expect(b.get(URI("t.txt"))).toBeDefined();
	});

	it("同一个实例内 update 替换旧版本（同名文件不留两份）", () => {
		const project = new WebGalProject();
		project.update(URI("t.txt"), "setVar:hp=1;");
		project.update(URI("t.txt"), "setVar:hp=2;");
		expect(project.getAllDocuments()).toHaveLength(1);
		expect(project.get(URI("t.txt"))!.text).toBe("setVar:hp=2;");
	});
});
