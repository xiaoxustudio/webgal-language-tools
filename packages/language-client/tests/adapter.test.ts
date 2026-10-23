import { describe, expect, it } from "vitest";
import { FileType } from "@volar/language-service";
import { pathToUri } from "@webgal/language-core";
import type { VirtualFileSystemChange } from "@webgal/protocol";
import { createMemoryVolarFileSystem } from "../src/vfs/memory";
import {
	createVirtualFileSystem,
	createVolarFileSystem
} from "../src/vfs/adapter";

const seed = async (files: Record<string, string>) => {
	const volarFs = createMemoryVolarFileSystem({ root: "/proj" });
	for (const [path, content] of Object.entries(files)) {
		await volarFs.writeFile(pathToUri(path), content);
	}
	return volarFs;
};

describe("createVirtualFileSystem", () => {
	it("暴露根目录、当前目录与路径拼接", async () => {
		const vfs = createVirtualFileSystem(await seed({}));
		expect(vfs.root).toBe("/proj");
		expect(vfs.currentDirectory()).toBe("/proj");
		expect(vfs.join("/proj", "game", "scene")).toBe("/proj/game/scene");
	});

	it("stat / readFile 在文件、目录与缺失路径上的三种结果", async () => {
		const vfs = createVirtualFileSystem(
			await seed({ "/proj/game/scene/a.txt": "scene" })
		);
		expect(await vfs.stat("/proj/game/scene/a.txt")).toEqual({
			isFile: true,
			isDirectory: false
		});
		expect(await vfs.stat("/proj/game/scene")).toEqual({
			isFile: false,
			isDirectory: true
		});
		expect(await vfs.stat("/proj/nope")).toBeNull();
		expect(await vfs.readFile("/proj/game/scene/a.txt")).toBe("scene");
		expect(await vfs.readFile("/proj/nope")).toBeNull();
	});

	it("readDirectory 把目录项转成 {name,isDirectory}", async () => {
		const vfs = createVirtualFileSystem(
			await seed({
				"/proj/game/background/bg.webp": "1",
				"/proj/game/background/sub/inner.webp": "2"
			})
		);
		const entries = await vfs.readDirectory("/proj/game/background");
		expect(entries).not.toBeNull();
		expect(
			entries!.map((entry) => `${entry.name}:${entry.isDirectory}`).sort()
		).toEqual(["bg.webp:false", "sub:true"]);
	});

	it("getResourceDirectory 自动补 game/ 前缀", async () => {
		const vfs = createVirtualFileSystem(
			await seed({
				"/proj/game/animation/fadeIn.json": "{}",
				"/proj/game/animation/nested/x.json": "{}"
			})
		);
		const entries = await vfs.getResourceDirectory(["animation"]);
		expect(
			entries!.map((entry) => `${entry.name}:${entry.isDirectory}`).sort()
		).toEqual(["fadeIn.json:false", "nested:true"]);
		expect(await vfs.getResourceDirectory(["animation", "nested"])).toEqual(
			[{ name: "x.json", isDirectory: false }]
		);
	});

	it("getAllTextWithScene 只收 scene/ 下的 .txt 并带上 fullPath", async () => {
		const vfs = createVirtualFileSystem(
			await seed({
				"/proj/scene/start.txt": "start;",
				"/proj/scene/notes.md": "忽略我",
				"/proj/scene/sub/other.txt": "不在顶层"
			})
		);
		const map = await vfs.getAllTextWithScene();
		expect(Object.keys(map!)).toEqual(["start.txt"]);
		expect(map!["start.txt"]).toEqual({
			path: "/proj/scene/start.txt",
			name: "start.txt",
			text: "start;",
			fullPath: "/proj/scene/start.txt"
		});
	});

	it("findFile 从起始目录向下递归找同名文件", async () => {
		const vfs = createVirtualFileSystem(
			await seed({
				"/proj/game/figure/1/open_eyes.png": "1",
				"/proj/game/figure/2/open_eyes.png": "2"
			})
		);
		expect(await vfs.findFile("/proj/game", "open_eyes.png")).toMatch(
			/^\/proj\/game\/figure\/[12]\/open_eyes\.png$/
		);
		expect(await vfs.findFile("/proj/game", "nope.png")).toBeNull();
	});

	it("写操作（writeFile / mkdir / rename / deletePath）落到内存树", async () => {
		const vfs = createVirtualFileSystem(await seed({}));
		await vfs.writeFile("/proj/game/scene/new.txt", "new");
		await vfs.mkdir("/proj/game/bgm");
		await vfs.rename(
			"/proj/game/scene/new.txt",
			"/proj/game/scene/renamed.txt"
		);
		expect(await vfs.readFile("/proj/game/scene/renamed.txt")).toBe("new");
		await vfs.deletePath("/proj/game/scene/renamed.txt");
		expect(await vfs.readFile("/proj/game/scene/renamed.txt")).toBeNull();
		expect(await vfs.readDirectory("/proj/game/bgm")).toEqual([]);
	});

	it("applyChanges 按批次应用（含 setTree）", async () => {
		const vfs = createVirtualFileSystem(await seed({}));
		await vfs.applyChanges([
			{ type: "writeFile", path: "/proj/a.txt", content: "A" },
			{ type: "mkdir", path: "/proj/dir" }
		]);
		expect(await vfs.readFile("/proj/a.txt")).toBe("A");
		expect(await vfs.stat("/proj/dir")).toEqual({
			isFile: false,
			isDirectory: true
		});

		vfs.setTree({
			type: "dir",
			children: { "b.txt": { type: "file", content: "B" } }
		});
		expect(await vfs.readFile("/proj/b.txt")).toBe("B");
		expect(await vfs.readFile("/proj/a.txt")).toBeNull();
	});

	it("底层变更会穿透到适配层的监听器，取消后不再收到", async () => {
		const vfs = createVirtualFileSystem(await seed({}));
		const batches: VirtualFileSystemChange[][] = [];
		const unsubscribe = vfs.onDidChange((changes) => batches.push(changes));

		await vfs.writeFile("/proj/a.txt", "1");
		unsubscribe();
		await vfs.writeFile("/proj/b.txt", "2");

		expect(batches).toHaveLength(1);
		expect(batches[0]).toEqual([
			{ type: "writeFile", path: "/proj/a.txt", content: "1" }
		]);
	});
});

describe("createVolarFileSystem（反向适配）", () => {
	const createPair = async (files: Record<string, string>) => {
		const vfs = createVirtualFileSystem(await seed(files));
		return { vfs, volar: createVolarFileSystem(vfs) };
	};

	it("stat / readFile / readDirectory 转成 Volar 形状", async () => {
		const { volar } = await createPair({
			"/proj/game/scene/a.txt": "scene"
		});

		expect(
			await volar.stat(pathToUri("/proj/game/scene/a.txt"))
		).toMatchObject({ type: FileType.File, size: 0 });
		expect(await volar.stat(pathToUri("/proj/game/scene"))).toMatchObject({
			type: FileType.Directory
		});
		expect(await volar.stat(pathToUri("/proj/nope"))).toBeUndefined();
		expect(await volar.readFile(pathToUri("/proj/game/scene/a.txt"))).toBe(
			"scene"
		);
		expect(await volar.readFile(pathToUri("/proj/nope"))).toBeUndefined();
		expect(
			await volar.readDirectory(pathToUri("/proj/game/scene"))
		).toEqual([["a.txt", FileType.File]]);
	});

	it("返回空数组而不是 null（Volar 的 readDirectory 不接受 null）", async () => {
		const { volar } = await createPair({});
		expect(await volar.readDirectory(pathToUri("/proj/nope"))).toEqual([]);
	});

	it("可以用 uriToPath 覆盖路径换算（例如虚拟 scheme）", async () => {
		const vfs = createVirtualFileSystem(await seed({ "/proj/a.txt": "A" }));
		const volar = createVolarFileSystem(vfs, {
			uriToPath: () => "/proj/a.txt"
		});
		expect(await volar.readFile(pathToUri("/whatever"))).toBe("A");
	});
});
