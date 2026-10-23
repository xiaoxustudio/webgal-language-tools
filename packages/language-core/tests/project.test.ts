import { describe, expect, it } from "vitest";
import { WebGalProject, sceneFileNameOf } from "../src";
import { listScenes, readScene } from "./fixtures";

const SCENE_URI = (name: string) => `file:///game/scene/${name}`;

const brief = (diagnostics: { code: string; message: string }[]) =>
	diagnostics.map((item) => `${item.code}: ${item.message}`);

const corpus = listScenes().map((name) => ({
	name,
	text: readScene(name),
	uri: SCENE_URI(name)
}));

const fullProject = () => {
	const project = new WebGalProject();
	for (const file of corpus) {
		project.update(file.uri, file.text);
	}
	project.setSceneCatalog(corpus);
	return project;
};

describe("sceneFileNameOf", () => {
	it("从 uri 取出文件名", () => {
		expect(sceneFileNameOf("file:///game/scene/start.txt")).toBe(
			"start.txt"
		);
		expect(sceneFileNameOf("file:///game/scene/%E4%B8%80.txt")).toBe(
			"一.txt"
		);
	});

	it("对畸形编码退化为原文而不是抛错", () => {
		expect(sceneFileNameOf("file:///game/scene/%.txt")).toBe("%.txt");
	});
});

describe("文档注册表", () => {
	it("update / get / close", () => {
		const project = new WebGalProject();
		project.update("file:///a.txt", "label:x;", 7);
		expect(project.get("file:///a.txt")).toMatchObject({
			version: 7,
			text: "label:x;"
		});
		project.close("file:///a.txt");
		expect(project.get("file:///a.txt")).toBeUndefined();
	});

	it("update 替换旧版本", () => {
		const project = new WebGalProject();
		project.update("file:///a.txt", "label:x;");
		project.update("file:///a.txt", "label:y;");
		expect(project.getAllDocuments()).toHaveLength(1);
		expect([...project.get("file:///a.txt")!.index.labels.keys()]).toEqual([
			"y"
		]);
	});

	it("findBySceneFile 按文件名匹配", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("start.txt"), "end;");
		expect(project.findBySceneFile("start.txt")?.uri).toBe(
			SCENE_URI("start.txt")
		);
		expect(project.findBySceneFile("nope.txt")).toBeUndefined();
	});
});

describe("依赖图", () => {
	it("getDependencies 是出边", () => {
		const project = new WebGalProject();
		project.update(
			SCENE_URI("a.txt"),
			"changeScene:b.txt;\nchoose:X:c.txt;"
		);
		expect(
			project.getDependencies(SCENE_URI("a.txt")).map((d) => d.fileName)
		).toEqual(["b.txt", "c.txt"]);
	});

	it("getDependents 是入边，跨打开文档与场景目录", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "changeScene:target.txt;");
		project.setSceneCatalog([
			{
				name: "b.txt",
				text: "callScene:target.txt;",
				uri: SCENE_URI("b.txt")
			}
		]);
		const dependents = project.getDependents(SCENE_URI("target.txt"));
		expect(dependents.map((item) => item.name).sort()).toEqual([
			"a.txt",
			"b.txt"
		]);
		expect(
			dependents.find((item) => item.name === "a.txt")!.fromOpenDocument
		).toBe(true);
		expect(
			dependents.find((item) => item.name === "b.txt")!.fromOpenDocument
		).toBe(false);
	});

	it("依赖自己的场景不算被引用", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "changeScene:a.txt;");
		expect(project.getDependents(SCENE_URI("a.txt"))).toEqual([]);
	});

	it("文档更新后依赖图缓存失效", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "changeScene:b.txt;");
		expect(project.getDependents(SCENE_URI("b.txt"))).toHaveLength(1);
		project.update(SCENE_URI("a.txt"), "end;");
		expect(project.getDependents(SCENE_URI("b.txt"))).toEqual([]);
	});

	it("打开文档与场景目录同名时以打开文档为准，不重复计入", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "changeScene:target.txt;");
		project.setSceneCatalog([
			{
				name: "a.txt",
				text: "changeScene:target.txt;",
				uri: SCENE_URI("a.txt")
			}
		]);
		expect(project.getDependents(SCENE_URI("target.txt"))).toHaveLength(1);
		expect(project.findReferences("scene", "target.txt")).toHaveLength(1);
	});
});

describe("场景目录与变量作用域", () => {
	it("未加载场景目录时作用域不完整", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "setVar:x=1;");
		expect(project.getVariableScope().complete).toBe(false);
		expect(project.isCatalogReady()).toBe(false);
	});

	it("加载场景目录后作用域完整，并包含目录里的变量", () => {
		const project = new WebGalProject();
		project.setSceneCatalog([
			{ name: "a.txt", text: "setVar:fromCatalog=1;" }
		]);
		const scope = project.getVariableScope();
		expect(scope.complete).toBe(true);
		expect(scope.names.has("fromCatalog")).toBe(true);
	});

	it("clearSceneCatalog 退回保守模式", () => {
		const project = new WebGalProject();
		project.setSceneCatalog([{ name: "a.txt", text: "end;" }]);
		project.clearSceneCatalog();
		expect(project.isCatalogReady()).toBe(false);
		expect(project.getVariableScope().complete).toBe(false);
	});

	it("hasSceneFile 同时认场景目录与打开文档", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("open.txt"), "end;");
		project.setSceneCatalog([{ name: "catalog.txt", text: "end;" }]);
		expect(project.hasSceneFile("catalog.txt")).toBe(true);
		expect(project.hasSceneFile("open.txt")).toBe(true);
		expect(project.hasSceneFile("nope.txt")).toBe(false);
	});

	it("内置变量不参与未定义判定", () => {
		const project = new WebGalProject({ builtinVariables: ["score"] });
		project.update(SCENE_URI("a.txt"), "say:{score};");
		project.setSceneCatalog([{ name: "a.txt", text: "say:{score};" }]);
		expect(
			brief(project.getProjectDiagnostics(SCENE_URI("a.txt")))
		).toEqual([]);
	});
});

describe("项目级诊断", () => {
	it("未加载场景目录时不报 unknown-scene-file", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "changeScene:missing.txt;");
		expect(project.getProjectDiagnostics(SCENE_URI("a.txt"))).toEqual([]);
	});

	it("加载场景目录后报 unknown-scene-file", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "changeScene:missing.txt;");
		project.setSceneCatalog([{ name: "a.txt", text: "end;" }]);
		expect(
			brief(project.getProjectDiagnostics(SCENE_URI("a.txt")))
		).toEqual(['unknown-scene-file: 未找到场景文件 "missing.txt"']);
	});

	it("跨文件定义的变量不算未定义", () => {
		const project = new WebGalProject();
		project.update(SCENE_URI("a.txt"), "say:好感度{favor};");
		project.setSceneCatalog([
			{ name: "a.txt", text: "say:好感度{favor};" },
			{ name: "b.txt", text: "setVar:favor=0;" }
		]);
		expect(
			brief(project.getProjectDiagnostics(SCENE_URI("a.txt")))
		).toEqual([]);
	});

	it("作用域完整时，真的没被赋过值的变量报 hint", () => {
		const project = new WebGalProject();
		const text = "say:{ghost};";
		project.update(SCENE_URI("a.txt"), text);
		project.setSceneCatalog([{ name: "a.txt", text }]);
		const diagnostics = project.getProjectDiagnostics(SCENE_URI("a.txt"));
		expect(brief(diagnostics)).toEqual([
			'undefined-variable: 变量 "ghost" 未在任何场景中被赋值'
		]);
		expect(diagnostics[0]!.severity).toBe("hint");
	});

	it("状态树访问（$ / 点号）不参与未定义判定", () => {
		const project = new WebGalProject();
		const text = "say:{$stage.x}与{GameVar.y};";
		project.update(SCENE_URI("a.txt"), text);
		project.setSceneCatalog([{ name: "a.txt", text }]);
		expect(project.getProjectDiagnostics(SCENE_URI("a.txt"))).toEqual([]);
	});

	it("表达式关键字（true）不参与未定义判定", () => {
		const project = new WebGalProject();
		const text = "changeScene:a.txt -when=flag==true;";
		project.update(SCENE_URI("a.txt"), text);
		project.setSceneCatalog([{ name: "a.txt", text }]);
		expect(
			brief(project.getProjectDiagnostics(SCENE_URI("a.txt")))
		).toEqual(['undefined-variable: 变量 "flag" 未在任何场景中被赋值']);
	});
});

describe("语料：example/game 全量不应出现 error / warning 级误报", () => {
	const project = fullProject();

	const blocking = (uri: string) =>
		brief(
			project
				.getProjectDiagnostics(uri)
				.filter((item) => item.severity !== "hint")
		);

	for (const file of corpus) {
		it(`${file.name}：无 unknown-scene-file / error`, () => {
			expect(blocking(file.uri)).toEqual([]);
		});
	}

	it("全量变量作用域非空", () => {
		expect(project.getVariableScope().names.size).toBeGreaterThan(0);
	});

	it("唯一命中的 hint 是官方示例里故意读取的未赋值变量", () => {
		const hints = corpus
			.flatMap((file) =>
				project
					.getProjectDiagnostics(file.uri)
					.filter((item) => item.severity === "hint")
					.map((item) => `${file.name}: ${item.message}`)
			)
			.sort();
		expect(hints).toEqual([
			'demo_changeConfig.txt: 变量 "Debug" 未在任何场景中被赋值'
		]);
	});
});
