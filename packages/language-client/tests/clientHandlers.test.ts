import { describe, expect, it, vi } from "vitest";
import { ClientMethod, StandardClientRequest } from "@webgal/protocol";
import type { VirtualFileSystem } from "../src/vfs/types";
import {
	createWebgalClientHandlers,
	registerWebgalClientHandlers
} from "../src/client-handlers";

const createFakeVfs = () => {
	const calls: { method: string; args: unknown[] }[] = [];
	const record =
		<T>(method: string, result: T) =>
		(...args: unknown[]) => {
			calls.push({ method, args });
			return result as never;
		};
	const vfs: VirtualFileSystem = {
		root: "/proj",
		currentDirectory: record("currentDirectory", "/proj"),
		join: record("join", "/proj/game"),
		stat: record("stat", { isFile: true, isDirectory: false }),
		readDirectory: record("readDirectory", []),
		readFile: record("readFile", "content"),
		findFile: record("findFile", "/proj/game/figure/1/open.png"),
		getResourceDirectory: record("getResourceDirectory", []),
		getAllTextWithScene: record("getAllTextWithScene", {}),
		getTree: record("getTree", { type: "dir", children: {} }),
		setTree: record("setTree", undefined),
		writeFile: record("writeFile", undefined),
		deletePath: record("deletePath", undefined),
		mkdir: record("mkdir", undefined),
		rename: record("rename", undefined),
		applyChanges: record("applyChanges", undefined),
		onDidChange: record("onDidChange", () => () => {})
	};
	return { vfs, calls };
};

describe("createWebgalClientHandlers：完整性", () => {
	it("协议里每个自定义方法都有实现（漏实现会在这里红）", () => {
		const { vfs } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		const custom = Object.values(ClientMethod);
		for (const method of custom) {
			expect(handlers[method], `缺少实现：${method}`).toBeTypeOf(
				"function"
			);
		}
		expect(handlers[StandardClientRequest.documentLinkRefresh]).toBeTypeOf(
			"function"
		);
		expect(Object.keys(handlers)).toHaveLength(custom.length + 1);
	});

	it("其余标准刷新请求故意不注册（注册空实现会盖掉客户端自己的处理）", () => {
		const { vfs } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		for (const method of [
			StandardClientRequest.diagnosticRefresh,
			StandardClientRequest.inlayHintRefresh,
			StandardClientRequest.semanticTokensRefresh
		]) {
			expect(handlers[method as never]).toBeUndefined();
		}
	});

	it("标准 LSP 刷新请求注册成空实现（避免 method not found）", () => {
		const { vfs } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		expect(
			handlers[StandardClientRequest.documentLinkRefresh]!()
		).toBeNull();
	});

	it("showTip 默认为无操作，可用选项或 overrides 覆盖", () => {
		const { vfs } = createFakeVfs();
		const showTip = vi.fn();
		expect(
			createWebgalClientHandlers({ vfs })[ClientMethod.showTip]!("hi")
		).toBeNull();
		expect(
			createWebgalClientHandlers({ vfs, showTip })[ClientMethod.showTip]!(
				"hello"
			)
		).toBeUndefined();
		expect(showTip).toHaveBeenCalledWith("hello");

		const override = vi.fn();
		const handlers = createWebgalClientHandlers({
			vfs,
			overrides: { [ClientMethod.showTip]: override }
		});
		handlers[ClientMethod.showTip]!("override");
		expect(override).toHaveBeenCalledWith("override");
	});
});

describe("createWebgalClientHandlers：路径归一与转发", () => {
	it("currentDirectory 直接转发", () => {
		const { vfs } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		expect(handlers[ClientMethod.currentDirectory]!()).toBe("/proj");
	});

	it("joinPath 支持单段与多段，且每段都过 toVfsPath", async () => {
		const { vfs, calls } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		await handlers[ClientMethod.joinPath]("file:///proj/a");
		await handlers[ClientMethod.joinPath](["file:///proj/a", "/b"]);
		expect(calls).toEqual([
			{ method: "join", args: ["/proj/a"] },
			{ method: "join", args: ["/proj/a", "/b"] }
		]);
	});

	it("statPath / vfsReadFile / vfsDeletePath / vfsMkdir 都把 URI 归一成路径", async () => {
		const { vfs, calls } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		await handlers[ClientMethod.statPath]("file:///proj/a.txt");
		await handlers[ClientMethod.vfsReadFile]("file:///proj/a.txt");
		await handlers[ClientMethod.vfsDeletePath]("file:///proj/a.txt");
		await handlers[ClientMethod.vfsMkdir]("file:///proj/dir");
		expect(calls.map((call) => [call.method, call.args])).toEqual([
			["stat", ["/proj/a.txt"]],
			["readFile", ["/proj/a.txt"]],
			["deletePath", ["/proj/a.txt"]],
			["mkdir", ["/proj/dir"]]
		]);
	});

	it("findFile 的参数顺序是 [起始路径, 文件名]", async () => {
		const { vfs, calls } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		expect(
			await handlers[ClientMethod.findFile]!([
				"file:///proj/game",
				"open.png"
			])
		).toBe("/proj/game/figure/1/open.png");
		expect(calls).toEqual([
			{ method: "findFile", args: ["/proj/game", "open.png"] }
		]);
	});

	it("readDirectory / getAllTextWithScene / getResourceDirectory 转发", async () => {
		const { vfs, calls } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		await handlers[ClientMethod.readDirectory]("file:///proj/game/scene");
		await handlers[ClientMethod.getAllTextWithScene]!();
		await handlers[ClientMethod.getResourceDirectory]!(["background"]);
		expect(calls).toEqual([
			{ method: "readDirectory", args: ["/proj/game/scene"] },
			{ method: "getAllTextWithScene", args: [] },
			{ method: "getResourceDirectory", args: [["background"]] }
		]);
	});

	it("vfsGetTree / vfsSetTree / vfsWriteFile / vfsRename 转发", async () => {
		const { vfs, calls } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		handlers[ClientMethod.vfsGetTree]!();
		handlers[ClientMethod.vfsSetTree]({
			type: "dir",
			children: {}
		});
		await handlers[ClientMethod.vfsWriteFile]({
			path: "file:///proj/a.txt",
			content: "A"
		});
		await handlers[ClientMethod.vfsRename]({
			from: "file:///proj/a.txt",
			to: "file:///proj/b.txt"
		});
		expect(calls).toEqual([
			{ method: "getTree", args: [] },
			{ method: "setTree", args: [{ type: "dir", children: {} }] },
			{ method: "writeFile", args: ["/proj/a.txt", "A"] },
			{ method: "rename", args: ["/proj/a.txt", "/proj/b.txt"] }
		]);
	});

	it("vfsApplyChanges 逐条归一（setTree 原样透传）", async () => {
		const { vfs, calls } = createFakeVfs();
		const handlers = createWebgalClientHandlers({ vfs });
		await handlers[ClientMethod.vfsApplyChanges]([
			{ type: "writeFile", path: "file:///proj/a.txt", content: "A" },
			{ type: "mkdir", path: "file:///proj/dir" },
			{ type: "deletePath", path: "file:///proj/old.txt" },
			{
				type: "rename",
				from: "file:///proj/a.txt",
				to: "file:///proj/c.txt"
			},
			{ type: "setTree", tree: { type: "dir", children: {} } }
		]);
		expect(calls[0]!.args[0]).toEqual([
			{ type: "writeFile", path: "/proj/a.txt", content: "A" },
			{ type: "mkdir", path: "/proj/dir" },
			{ type: "deletePath", path: "/proj/old.txt" },
			{ type: "rename", from: "/proj/a.txt", to: "/proj/c.txt" },
			{ type: "setTree", tree: { type: "dir", children: {} } }
		]);
	});
});

describe("registerWebgalClientHandlers", () => {
	it("把每个处理器注册到客户端的 onRequest 上", () => {
		const registered: { method: string; handler: unknown }[] = [];
		const client = {
			onRequest(method: string, handler: unknown) {
				registered.push({ method, handler });
			}
		};
		const handlers = {
			[ClientMethod.currentDirectory]: () => "/proj",
			[ClientMethod.showTip]: () => null
		};
		registerWebgalClientHandlers(client, handlers);
		expect(registered.map((entry) => entry.method).sort()).toEqual([
			ClientMethod.currentDirectory,
			ClientMethod.showTip
		]);
		expect((registered[0]!.handler as () => string)()).toBeDefined();
	});
});
