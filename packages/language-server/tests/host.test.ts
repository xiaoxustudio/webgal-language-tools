import { describe, expect, it } from "vitest";
import type { Connection } from "@volar/language-server";
import { createConnectionHost } from "../src/server/host";

interface Call {
	method: string;
	params: unknown;
}

const createConnection = (
	responses: Record<string, () => unknown>
): { connection: Connection; calls: Call[] } => {
	const calls: Call[] = [];
	return {
		calls,
		connection: {
			async sendRequest(method: string, params: unknown) {
				calls.push({ method, params });
				const responder = responses[method];
				if (!responder) {
					throw new Error(`未预期的请求：${method}`);
				}
				return responder();
			}
		} as unknown as Connection
	};
};

describe("createConnectionHost.fs", () => {
	it("currentDirectory / join 在客户端返回 null 时退化为空串与原文", async () => {
		const { connection } = createConnection({
			"client/currentDirectory": () => null,
			"client/FJoin": () => null
		});
		const host = createConnectionHost(connection);
		expect(await host.fs.currentDirectory()).toBe("");
		expect(await host.fs.join("/game/")).toBe("/game/");
	});

	it("join 把路径原样交给客户端的路径规则", async () => {
		const { connection, calls } = createConnection({
			"client/FJoin": () => "/game/background"
		});
		const host = createConnectionHost(connection);
		expect(await host.fs.join("/game/" + "background")).toBe(
			"/game/background"
		);
		expect(calls).toEqual([
			{ method: "client/FJoin", params: "/game/background" }
		]);
	});

	it("stat 把 null 收敛成 undefined（feature 靠它做回退）", async () => {
		const { connection } = createConnection({ "client/FStat": () => null });
		expect(await createConnectionHost(connection).fs.stat("/nope")).toBe(
			undefined
		);
	});

	it("stat / findFile 遇异常返回 undefined，不把错误抛给用户", async () => {
		const { connection } = createConnection({
			"client/FStat": () => {
				throw new Error("VFS 未就绪");
			},
			"client/findFile": () => {
				throw new Error("VFS 未就绪");
			}
		});
		const host = createConnectionHost(connection);
		expect(await host.fs.stat("/x")).toBeUndefined();
		expect(await host.fs.findFile("/game", "bg.webp")).toBeUndefined();
	});

	it("findFile 的参数顺序是 [起始目录, 文件名]", async () => {
		const { connection, calls } = createConnection({
			"client/findFile": () => "/game/figure/1/open.png"
		});
		const host = createConnectionHost(connection);
		expect(await host.fs.findFile("/game", "open.png")).toBe(
			"/game/figure/1/open.png"
		);
		expect(calls[0]!.params).toEqual(["/game", "open.png"]);
	});

	it("readDirectory 的 null 变成 undefined", async () => {
		const { connection } = createConnection({
			"client/readDirectory": () => null
		});
		expect(
			await createConnectionHost(connection).fs.readDirectory(
				"file:///game/scene"
			)
		).toBeUndefined();
	});
});

describe("createConnectionHost.resources / scenes", () => {
	it("没有 subDir 时只传资源类型，有 subDir 时两段都传", async () => {
		const { connection, calls } = createConnection({
			"client/getResourceDirectory": () => [
				{ name: "bg.webp", isDirectory: false }
			]
		});
		const host = createConnectionHost(connection);
		await host.resources.list("background");
		await host.resources.list("animation", "sub/");
		expect(calls).toEqual([
			{ method: "client/getResourceDirectory", params: ["background"] },
			{
				method: "client/getResourceDirectory",
				params: ["animation", "sub/"]
			}
		]);
	});

	it("资源目录请求失败时返回空数组（补全回退到基础项）", async () => {
		const { connection } = createConnection({
			"client/getResourceDirectory": () => {
				throw new Error("路径不存在");
			}
		});
		expect(
			await createConnectionHost(connection).resources.list("background")
		).toEqual([]);
	});

	it("场景目录请求失败或返回 null 时退化为空对象", async () => {
		const { connection } = createConnection({
			"client/getAllTextWithScene": () => null
		});
		expect(await createConnectionHost(connection).scenes.list()).toEqual(
			{}
		);
	});
});
