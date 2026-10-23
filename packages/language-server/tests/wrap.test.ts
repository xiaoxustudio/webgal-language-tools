import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getWsOptions } from "../src/server/wrap";

const ORIGINAL_PORT = process.env.WEBGAL_LSP_WS_PORT;
const ORIGINAL_PATH = process.env.WEBGAL_LSP_WS_PATH;

const clearEnv = () => {
	delete process.env.WEBGAL_LSP_WS_PORT;
	delete process.env.WEBGAL_LSP_WS_PATH;
};

afterEach(() => {
	clearEnv();
	if (ORIGINAL_PORT !== undefined) {
		process.env.WEBGAL_LSP_WS_PORT = ORIGINAL_PORT;
	}
	if (ORIGINAL_PATH !== undefined) {
		process.env.WEBGAL_LSP_WS_PATH = ORIGINAL_PATH;
	}
});

describe("getWsOptions（WS 入口参数）", () => {
	it("默认端口与路径", () => {
		clearEnv();
		expect(getWsOptions([])).toEqual({
			port: 5882,
			path: "/webgal-lsp"
		});
	});

	it("环境变量提供默认值", () => {
		process.env.WEBGAL_LSP_WS_PORT = "7100";
		process.env.WEBGAL_LSP_WS_PATH = "/custom-ws";
		expect(getWsOptions([])).toEqual({
			port: 7100,
			path: "/custom-ws"
		});
	});

	it("--ws / --wsPort / --wsPath 覆盖默认值", () => {
		clearEnv();
		expect(getWsOptions(["--ws=6000"])).toEqual({
			port: 6000,
			path: "/webgal-lsp"
		});
		expect(getWsOptions(["--wsPort=6200", "--wsPath=/x"])).toEqual({
			port: 6200,
			path: "/x"
		});
		expect(getWsOptions(["--ws=6000", "--wsPort=6100"])).toEqual({
			port: 6100,
			path: "/webgal-lsp"
		});
	});

	it("非法端口被忽略，保持原值", () => {
		clearEnv();
		expect(getWsOptions(["--ws=not-a-number"]).port).toBe(5882);
		expect(getWsOptions(["--wsPort="]).port).toBe(5882);
	});

	it("--wsPath= 空值表示不校验路径（null）", () => {
		clearEnv();
		expect(getWsOptions(["--wsPath="])).toEqual({
			port: 5882,
			path: null
		});
	});

	it("构建配置不得把 WS 环境变量替换成常量", () => {
		const config = readFileSync(
			fileURLToPath(new URL("../tsdown.config.ts", import.meta.url)),
			"utf8"
		);
		expect(config).not.toMatch(/WEBGAL_LSP_WS_(?:PORT|PATH)/);
	});
});
