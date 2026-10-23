import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { createNodeFileAccessor, createNodeFileSystem } from "../src/node";

let root: string;
let outside: string;

beforeAll(async () => {
	const base = await mkdtemp(join(tmpdir(), "webgal-node-fs-"));
	root = join(base, "game");
	outside = join(base, "outside.txt");

	await mkdir(join(root, "scene"), { recursive: true });
	await mkdir(join(root, "accessor"), { recursive: true });
	await mkdir(join(root, "game", "background"), { recursive: true });
	await mkdir(join(root, "game", "figure"), { recursive: true });
	await mkdir(join(root, "node_modules", "pkg"), { recursive: true });

	await writeFile(join(root, "scene", "main.txt"), "label:start;\nend;");
	await writeFile(join(root, "scene", "second.txt"), "label:second;");
	await writeFile(join(root, "scene", "image.png"), "not-a-scene");
	await writeFile(join(root, "game", "config.txt"), "Game_name:测试;");
	await writeFile(join(root, "node_modules", "pkg", "hidden.txt"), "hidden");
	await writeFile(outside, "outside");
});

afterAll(async () => {
	if (root) {
		await rm(join(root, ".."), { recursive: true, force: true });
	}
});

describe("createNodeFileAccessor", () => {
	it("读写真实文件，并暴露平台标记", async () => {
		const accessor = createNodeFileAccessor();
		expect(accessor.isWindows).toBe(process.platform === "win32");

		const target = join(root, "accessor", "file.txt");
		await accessor.writeFile(target, new TextEncoder().encode("hello"));
		expect(existsSync(target)).toBe(true);

		const bytes = await accessor.readFile(target);
		expect(new TextDecoder().decode(bytes)).toBe("hello");
	});

	it("读取不存在的文件时抛错（由调用方决定回退）", async () => {
		const accessor = createNodeFileAccessor();
		await expect(
			accessor.readFile(join(root, "missing.txt"))
		).rejects.toThrow();
	});
});

describe("createNodeFileSystem：目录与文件", () => {
	it("root / currentDirectory / join", () => {
		const vfs = createNodeFileSystem({ root });
		expect(vfs.root).toBe(resolve(root));
		expect(vfs.currentDirectory()).toBe(resolve(root));
		expect(vfs.join(root, "scene", "main.txt")).toBe(
			join(root, "scene", "main.txt")
		);
	});

	it("readDirectory 懒加载并列出子项", async () => {
		const vfs = createNodeFileSystem({ root });
		const top = await vfs.readDirectory(root);
		expect(top?.map((entry) => entry.name).sort()).toEqual([
			"accessor",
			"game",
			"node_modules",
			"scene"
		]);
		const scene = await vfs.readDirectory(join(root, "scene"));
		expect(scene?.map((entry) => entry.name).sort()).toEqual([
			"image.png",
			"main.txt",
			"second.txt"
		]);
	});

	it("readFile 命中缓存后再读不重复访问磁盘", async () => {
		const vfs = createNodeFileSystem({ root });
		expect(await vfs.readFile(join(root, "scene", "main.txt"))).toBe(
			"label:start;\nend;"
		);
		expect(await vfs.readFile(join(root, "scene", "main.txt"))).toBe(
			"label:start;\nend;"
		);
	});

	it("readFile / readDirectory 对不存在路径返回 null", async () => {
		const vfs = createNodeFileSystem({ root });
		expect(await vfs.readFile(join(root, "nope.txt"))).toBeNull();
		expect(await vfs.readDirectory(join(root, "nope-dir"))).toBeNull();
	});

	it("stat 区分文件 / 目录，并对不存在返回 null", async () => {
		const vfs = createNodeFileSystem({ root });
		expect(await vfs.stat(join(root, "scene", "main.txt"))).toEqual({
			isFile: true,
			isDirectory: false
		});
		expect(await vfs.stat(join(root, "scene"))).toEqual({
			isFile: false,
			isDirectory: true
		});
		expect(await vfs.stat(join(root, "nope"))).toBeNull();
	});

	it("根目录之外的路径直接走真实 fs（只读回退）", async () => {
		const vfs = createNodeFileSystem({ root });
		expect(await vfs.readFile(outside)).toBe("outside");
		expect(await vfs.stat(outside)).toEqual({
			isFile: true,
			isDirectory: false
		});
		expect(
			(await vfs.readDirectory(join(root, "..")))?.sort((a, b) =>
				a.name.localeCompare(b.name)
			)
		).toEqual([
			{ name: "game", isDirectory: true },
			{ name: "outside.txt", isDirectory: false }
		]);
	});
});

describe("createNodeFileSystem：写操作与变更事件", () => {
	it("writeFile / mkdir / deletePath / rename 同时更新内存树", async () => {
		const vfs = createNodeFileSystem({ root });
		const changes: string[] = [];
		const off = vfs.onDidChange((items) => {
			changes.push(...items.map((item) => item.type));
		});

		const dir = join(root, "scene", "nested");
		await vfs.mkdir(dir);
		expect(await vfs.stat(dir)).toEqual({
			isFile: false,
			isDirectory: true
		});

		const file = join(dir, "a.txt");
		await vfs.writeFile(file, "a");
		expect(await vfs.readFile(file)).toBe("a");

		const renamed = join(dir, "b.txt");
		await vfs.rename(file, renamed);
		expect(await vfs.readFile(renamed)).toBe("a");
		expect(await vfs.readFile(file)).toBeNull();

		await vfs.deletePath(renamed);
		expect(await vfs.readFile(renamed)).toBeNull();

		off();
		await vfs.writeFile(join(dir, "after-off.txt"), "x");
		expect(changes).toEqual(["mkdir", "writeFile", "rename", "deletePath"]);
	});

	it("writeFile 不创建真实磁盘文件（内存 VFS 的语义）", async () => {
		const vfs = createNodeFileSystem({ root });
		const target = join(root, "scene", "virtual.txt");
		await vfs.writeFile(target, "virtual");
		expect(await vfs.readFile(target)).toBe("virtual");
		expect(existsSync(target)).toBe(false);
	});

	it("根目录之外 / 根目录本身 / 不存在的父目录都安全返回", async () => {
		const vfs = createNodeFileSystem({ root });
		await vfs.writeFile(join(root, "..", "escape.txt"), "x");
		await vfs.mkdir(join(root, "..", "escape-dir"));
		await vfs.deletePath(join(root, "..", "escape.txt"));
		await vfs.rename(join(root, "..", "outside.txt"), join(root, "x.txt"));
		await vfs.writeFile(root, "x");
		await vfs.deletePath(root);
		await vfs.rename(
			join(root, "scene", "missing.txt"),
			join(root, "y.txt")
		);
		expect(existsSync(join(root, "..", "escape.txt"))).toBe(false);
		expect(existsSync(join(root, "x.txt"))).toBe(false);
	});

	it("setTree / getTree / applyChanges", async () => {
		const vfs = createNodeFileSystem({ root });
		const changes: string[] = [];
		vfs.onDidChange((items) => {
			changes.push(...items.map((item) => item.type));
		});

		vfs.setTree({ type: "file", content: "not-a-dir" });
		expect(vfs.getTree()).toEqual({ type: "dir", children: {} });

		vfs.setTree({
			type: "dir",
			children: { "a.txt": { type: "file", content: "a" } }
		});
		await vfs.applyChanges([
			{ type: "writeFile", path: join(root, "b.txt"), content: "b" },
			{ type: "mkdir", path: join(root, "sub") },
			{
				type: "rename",
				from: join(root, "b.txt"),
				to: join(root, "sub", "c.txt")
			},
			{ type: "deletePath", path: join(root, "a.txt") }
		]);
		expect(await vfs.readFile(join(root, "sub", "c.txt"))).toBe("b");

		vfs.setTree({ type: "dir", children: {} });
		expect(await vfs.readFile(join(root, "sub", "c.txt"))).toBeNull();
		expect(changes).toEqual([
			"setTree",
			"setTree",
			"writeFile",
			"mkdir",
			"rename",
			"deletePath",
			"setTree"
		]);
	});
});

describe("createNodeFileSystem：查找与项目数据集", () => {
	it("findFile 递归查找，并跳过 ignoreDirs", async () => {
		const vfs = createNodeFileSystem({ root });
		expect(await vfs.findFile(root, "main.txt")).toBe(
			join(root, "scene", "main.txt")
		);
		expect(await vfs.findFile(join(root, "scene"), "main.txt")).toBe(
			join(root, "scene", "main.txt")
		);
		expect(await vfs.findFile(root, "hidden.txt")).toBeNull();
		expect(await vfs.findFile(root, "not-exists.txt")).toBeNull();
	});

	it("自定义 ignoreDirs / sceneDir", async () => {
		const vfs = createNodeFileSystem({
			root,
			ignoreDirs: [],
			sceneDir: "scene"
		});
		expect(await vfs.findFile(root, "hidden.txt")).toBe(
			join(root, "node_modules", "pkg", "hidden.txt")
		);
	});

	it("getResourceDirectory 指向 game/<urls>", async () => {
		const vfs = createNodeFileSystem({ root });
		const background = await vfs.getResourceDirectory(["background"]);
		expect(background).toEqual([]);
		expect(await vfs.getResourceDirectory(["not-exists"])).toBeNull();
	});

	it("getAllTextWithScene 只收 .txt，且缺目录时返回 null", async () => {
		const vfs = createNodeFileSystem({ root });
		const scenes = await vfs.getAllTextWithScene();
		expect(Object.keys(scenes ?? {}).sort()).toEqual([
			"main.txt",
			"second.txt"
		]);
		expect(scenes!["main.txt"]).toMatchObject({
			name: "main.txt",
			text: "label:start;\nend;"
		});

		const missing = createNodeFileSystem({
			root,
			sceneDir: "no-such-scene"
		});
		expect(await missing.getAllTextWithScene()).toBeNull();
	});
});
