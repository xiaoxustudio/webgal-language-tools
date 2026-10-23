import { describe, expect, it, vi } from "vitest";
import type { Connection } from "@volar/language-server";
import { WebGalProject } from "@webgal/language-core";
import { ClientMethod, type SceneTextMap } from "@webgal/protocol";
import { refreshSceneCatalog } from "../src/server/sceneCatalog";

const sceneUri = (path: string) => `file://${path}`;

const SCENE_MAP: SceneTextMap = {
	"a.txt": {
		path: "/g/scene/a.txt",
		name: "a.txt",
		text: "say:好感度{favor};",
		fullPath: "/g/scene/a.txt"
	},
	"b.txt": {
		path: "/g/scene/b.txt",
		name: "b.txt",
		text: "setVar:favor=0;",
		fullPath: "/g/scene/b.txt"
	}
};

const createConnection = (
	respond: () => unknown
): { connection: Connection; warn: ReturnType<typeof vi.fn> } => {
	const warn = vi.fn();
	return {
		warn,
		connection: {
			async sendRequest(method: string) {
				expect(method).toBe(ClientMethod.getAllTextWithScene);
				return respond();
			},
			console: { warn }
		} as unknown as Connection
	};
};

const setupProject = () => {
	const project = new WebGalProject();
	project.update(sceneUri("/g/scene/a.txt"), "say:好感度{favor};");
	return project;
};

describe("refreshSceneCatalog", () => {
	it("把客户端给的场景全集灌进 project（含用 fullPath 对齐的 uri）", async () => {
		const project = setupProject();
		const { connection } = createConnection(() => SCENE_MAP);

		await refreshSceneCatalog(project, connection);

		expect(project.isCatalogReady()).toBe(true);
		expect(project.hasSceneFile("b.txt")).toBe(true);
		expect(
			project.getProjectDiagnostics(sceneUri("/g/scene/a.txt"))
		).toEqual([]);
		const references = project.findReferences("variable", "favor", {
			includeDeclaration: true
		});
		expect(references.map((item) => item.uri).sort()).toEqual([
			sceneUri("/g/scene/a.txt"),
			sceneUri("/g/scene/b.txt")
		]);
	});

	it("客户端返回 null 时退回保守模式（清空目录而不是保留旧数据）", async () => {
		const project = setupProject();
		project.setSceneCatalog([{ name: "stale.txt", text: "setVar:old=1;" }]);
		const { connection } = createConnection(() => null);

		await refreshSceneCatalog(project, connection);

		expect(project.isCatalogReady()).toBe(false);
		expect(project.hasSceneFile("stale.txt")).toBe(false);
	});

	it("请求抛错时吞掉异常、记一条 warn，并退回保守模式", async () => {
		const project = setupProject();
		project.setSceneCatalog([{ name: "stale.txt", text: "setVar:old=1;" }]);
		const { connection, warn } = createConnection(() => {
			throw new Error("客户端未实现该请求");
		});

		await expect(
			refreshSceneCatalog(project, connection)
		).resolves.toBeUndefined();

		expect(warn).toHaveBeenCalledOnce();
		expect(String(warn.mock.calls[0]![0])).toContain("场景目录读取失败");
		expect(project.isCatalogReady()).toBe(false);
	});

	it("fullPath 缺失时仍能灌入（uri 退化为 catalog:）", async () => {
		const project = setupProject();
		const { connection } = createConnection(() => ({
			"c.txt": { path: "/g/scene/c.txt", name: "c.txt", text: "end;" }
		}));

		await refreshSceneCatalog(project, connection);

		expect(project.hasSceneFile("c.txt")).toBe(true);
	});
});
