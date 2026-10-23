import { describe, expect, it } from "vitest";
import { FileType } from "@volar/language-service";
import { pathToUri } from "@webgal/language-core";
import type { VirtualEntry, VirtualFileSystemChange } from "@webgal/protocol";
import { createMemoryVolarFileSystem } from "../src/vfs/memory";

const uri = (path: string) => pathToUri(path);

const listing = async (
	fs: ReturnType<typeof createMemoryVolarFileSystem>,
	path: string
) => {
	const entries = await fs.readDirectory(uri(path));
	return Object.fromEntries(
		entries.map(([name, type]) => [
			name,
			type === FileType.Directory ? "dir" : "file"
		])
	);
};

const makeFs = (options?: { root?: string; tree?: VirtualEntry }) =>
	createMemoryVolarFileSystem(options ?? { root: "/game" });

describe("createMemoryVolarFileSystem：读写与 stat", () => {
	it("写入文件时隐式创建父目录，stat 给出文件类型与大小", async () => {
		const fs = makeFs();
		await fs.writeFile(uri("/game/scene/a.txt"), "hello");
		const stat = await fs.stat(uri("/game/scene/a.txt"));
		expect(stat).toMatchObject({ type: FileType.File, size: 5 });
		expect(stat!.ctime).toBe(0);
		expect(stat!.mtime).toBe(0);
		expect(await listing(fs, "/game/scene")).toEqual({ "a.txt": "file" });
	});

	it("目录的 stat 是 Directory 且 size 为 0", async () => {
		const fs = makeFs();
		await fs.mkdir(uri("/game/scene"));
		expect(await fs.stat(uri("/game/scene"))).toMatchObject({
			type: FileType.Directory,
			size: 0
		});
	});

	it("路径不存在时 stat 返回 undefined", async () => {
		expect(await makeFs().stat(uri("/game/nope.txt"))).toBeUndefined();
	});

	it("readFile 读回内容；目录或缺失路径返回 undefined", async () => {
		const fs = makeFs();
		await fs.writeFile(uri("/game/bg/bg.webp"), "binary");
		expect(await fs.readFile(uri("/game/bg/bg.webp"))).toBe("binary");
		expect(await fs.readFile(uri("/game/bg"))).toBeUndefined();
		expect(await fs.readFile(uri("/game/missing.webp"))).toBeUndefined();
	});

	it("readDirectory 区分文件与目录；缺失路径与文件都返回空数组", async () => {
		const fs = makeFs();
		await fs.writeFile(uri("/game/figure/1/open.png"), "x");
		expect(await listing(fs, "/game/figure")).toEqual({ "1": "dir" });
		expect(await listing(fs, "/game/figure/1")).toEqual({
			"open.png": "file"
		});
		expect(await fs.readDirectory(uri("/game/nope"))).toEqual([]);
		expect(await fs.readDirectory(uri("/game/figure/1/open.png"))).toEqual(
			[]
		);
	});

	it("根目录本身可以列目录", async () => {
		const fs = makeFs();
		await fs.writeFile(uri("/game/scene/a.txt"), "1");
		await fs.mkdir(uri("/game/bg"));
		expect(await listing(fs, "/game")).toEqual({
			scene: "dir",
			bg: "dir"
		});
	});

	it("root 只是存储命名空间：包外绝对路径落在同一棵树里（既有行为）", async () => {
		const fs = makeFs();
		await fs.writeFile(uri("/other/x.txt"), "1");
		expect(await fs.readFile(uri("/game/other/x.txt"))).toBe("1");
	});
});

describe("createMemoryVolarFileSystem：mkdir / delete / rename", () => {
	it("mkdir 建多级目录且幂等", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		await fs.mkdir(uri("/game/a/b/c"));
		await fs.mkdir(uri("/game/a/b/c"));
		expect(await listing(fs, "/game/a/b")).toEqual({ c: "dir" });
	});

	it("delete 删除文件；缺失路径是空操作；根目录不删", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		await fs.writeFile(uri("/game/a.txt"), "1");
		await fs.delete(uri("/game/a.txt"));
		expect(await fs.readFile(uri("/game/a.txt"))).toBeUndefined();

		await fs.delete(uri("/game/nope.txt"));
		await fs.delete(uri("/game"));
		expect(await fs.readDirectory(uri("/game"))).toEqual([]);
	});

	it("rename 移动文件，并从旧位置消失", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		await fs.writeFile(uri("/game/a.txt"), "1");
		await fs.rename(uri("/game/a.txt"), uri("/game/b.txt"));
		expect(await fs.readFile(uri("/game/a.txt"))).toBeUndefined();
		expect(await fs.readFile(uri("/game/b.txt"))).toBe("1");
	});

	it("rename 移动目录（连同内容），目标父目录会被隐式创建", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		await fs.writeFile(uri("/game/old/inner/a.txt"), "1");
		await fs.rename(uri("/game/old"), uri("/game/new/nested"));
		expect(await fs.readFile(uri("/game/new/nested/inner/a.txt"))).toBe(
			"1"
		);
		expect(await fs.readFile(uri("/game/old/inner/a.txt"))).toBeUndefined();
	});

	it("rename 源不存在时是空操作", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		await fs.rename(uri("/game/missing.txt"), uri("/game/x.txt"));
		expect(await fs.readDirectory(uri("/game"))).toEqual([]);
	});
});

describe("createMemoryVolarFileSystem：文件树与变更事件", () => {
	it("setTree 替换整棵树；传入文件节点时退化为空目录", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		await fs.writeFile(uri("/game/a.txt"), "1");

		const tree: VirtualEntry = {
			type: "dir",
			children: { scene: { type: "dir", children: {} } }
		};
		fs.setTree(tree);
		expect(await fs.readFile(uri("/game/a.txt"))).toBeUndefined();
		expect(await listing(fs, "/game")).toEqual({ scene: "dir" });

		fs.setTree({ type: "file", content: "x" });
		expect(await fs.readDirectory(uri("/game"))).toEqual([]);
	});

	it("getTree 返回当前根节点（与 setTree 传入的是同一棵树）", () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		const tree: VirtualEntry = { type: "dir", children: {} };
		fs.setTree(tree);
		expect(fs.getTree()).toBe(tree);
	});

	it("每次写操作都发出对应形态的变更", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		const changes: VirtualFileSystemChange[][] = [];
		fs.onDidChange((batch) => changes.push(batch));

		await fs.writeFile(uri("/game/a.txt"), "1");
		await fs.mkdir(uri("/game/dir"));
		await fs.rename(uri("/game/a.txt"), uri("/game/b.txt"));
		await fs.delete(uri("/game/b.txt"));

		expect(changes).toEqual([
			[{ type: "writeFile", path: "/game/a.txt", content: "1" }],
			[{ type: "mkdir", path: "/game/dir" }],
			[
				{
					type: "rename",
					from: "/game/a.txt",
					to: "/game/b.txt"
				}
			],
			[{ type: "deletePath", path: "/game/b.txt" }]
		]);
	});

	it("取消监听后不再收到事件", async () => {
		const fs = createMemoryVolarFileSystem({ root: "/game" });
		let count = 0;
		const unsubscribe = fs.onDidChange(() => {
			count++;
		});
		await fs.writeFile(uri("/game/a.txt"), "1");
		unsubscribe();
		await fs.writeFile(uri("/game/b.txt"), "2");
		expect(count).toBe(1);
	});
});

describe("createMemoryVolarFileSystem：初始状态", () => {
	it("可以用 tree 选项预置内容", async () => {
		const fs = createMemoryVolarFileSystem({
			root: "/game",
			tree: {
				type: "dir",
				children: {
					"a.txt": { type: "file", content: "preset" }
				}
			}
		});
		expect(await fs.readFile(uri("/game/a.txt"))).toBe("preset");
	});

	it("默认根是 /", async () => {
		const fs = createMemoryVolarFileSystem();
		expect(fs.root).toBe("/");
		await fs.writeFile(uri("/a.txt"), "1");
		expect(await fs.readFile(uri("/a.txt"))).toBe("1");
	});
});
