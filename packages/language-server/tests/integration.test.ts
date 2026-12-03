import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PassThrough } from "node:stream";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, createSimpleProject } from "@volar/language-server/node";
import {
	createConnection,
	createMessageConnection,
	type Connection,
	type MessageConnection,
	StreamMessageReader,
	StreamMessageWriter,
	type Diagnostic,
	type CompletionItem,
	type FoldingRange,
	type Hover,
	type InlayHint,
	type Location,
	type LocationLink
} from "vscode-languageserver/node";
import { URI } from "vscode-uri";
import { ClientMethod, ServerNotification } from "@webgal/protocol";
import { startServer } from "../src/server/startServer";

const GAME_ROOT = fileURLToPath(
	new URL("../../../example/game", import.meta.url)
);
const SCENE_DIR = join(GAME_ROOT, "scene");

const MAIN_URI = URI.file(join(SCENE_DIR, "main.txt"));
const TYPING_URI = URI.file(join(SCENE_DIR, "typing.txt"));
const VARS_URI = URI.file(join(SCENE_DIR, "vars.txt"));
const VARS_TEXT = [
	"setVar:hp=10;",
	"getUserInput:player_name -title=名字;",
	"callScene:demo_var.txt -writeReturnTo=from_callee;"
].join("\n");

const MAIN_TEXT = [
	"label:start;",
	"changeBg:bg.webp;",
	"{heroine}:你好;",
	"jumpLabel:start;",
	"changeScene:missing.txt;",
	"end;"
].join("\n");

const sceneMap = {
	"main.txt": {
		path: "scene/main.txt",
		name: "main.txt",
		text: MAIN_TEXT,
		fullPath: join(SCENE_DIR, "main.txt")
	},
	"other.txt": {
		path: "scene/other.txt",
		name: "other.txt",
		text: "label:other;\nend;",
		fullPath: join(SCENE_DIR, "other.txt")
	}
};

type Client = MessageConnection;
let client: Client;
let serverConnection: Connection;
let initializeResult: {
	capabilities: Record<string, unknown>;
};
const serverErrors: string[] = [];
const streams: PassThrough[] = [];

const registerClientHandlers = (connection: Client) => {
	const nullHandler = () => null;
	for (const method of [
		"client/registerCapability",
		"client/unregisterCapability",
		"window/workDoneProgress/create",
		"workspace/configuration"
	]) {
		connection.onRequest(method, nullHandler);
	}
	connection.onRequest("workspace/workspaceFolders", () => [
		{ uri: URI.file(GAME_ROOT).toString(), name: "game" }
	]);
	connection.onRequest("workspace/applyEdit", () => ({ applied: true }));
	for (const method of [
		"workspace/documentLink/refresh",
		"workspace/diagnostic/refresh",
		"workspace/inlayHint/refresh",
		"workspace/semanticTokens/refresh",
		"workspace/codeLens/refresh"
	]) {
		connection.onRequest(method, nullHandler);
	}

	connection.onRequest(ClientMethod.showTip, () => null);
	connection.onRequest(ClientMethod.currentDirectory, () => GAME_ROOT);
	connection.onRequest(ClientMethod.joinPath, (args: string | string[]) =>
		join(...(Array.isArray(args) ? args : [args]))
	);
	connection.onRequest(ClientMethod.statPath, () => ({
		isFile: true,
		isDirectory: false
	}));
	connection.onRequest(ClientMethod.findFile, ([from, name]: string[]) =>
		join(from, name)
	);
	connection.onRequest(ClientMethod.readDirectory, () => []);
	connection.onRequest(ClientMethod.getAllTextWithScene, () => sceneMap);
	connection.onRequest(ClientMethod.getResourceDirectory, () => []);
	connection.onRequest(ClientMethod.vfsGetTree, () => ({
		type: "dir",
		children: {}
	}));
	connection.onRequest(ClientMethod.vfsSetTree, () => null);
	connection.onRequest(ClientMethod.vfsReadFile, () => null);
	connection.onRequest(ClientMethod.vfsWriteFile, () => null);
	connection.onRequest(ClientMethod.vfsDeletePath, () => null);
	connection.onRequest(ClientMethod.vfsMkdir, () => null);
	connection.onRequest(ClientMethod.vfsRename, () => null);
	connection.onRequest(ClientMethod.vfsApplyChanges, () => null);
};

const openDocument = (uri: URI, text: string, languageId = "webgal") => {
	client.sendNotification("textDocument/didOpen", {
		textDocument: {
			uri: uri.toString(),
			languageId,
			version: 1,
			text
		}
	});
};

beforeAll(async () => {
	const clientToServer = new PassThrough();
	const serverToClient = new PassThrough();
	streams.push(clientToServer, serverToClient);

	serverConnection = createConnection(
		new StreamMessageReader(clientToServer),
		new StreamMessageWriter(serverToClient)
	) as unknown as Connection;
	(
		serverConnection.console as unknown as {
			error: (...args: unknown[]) => void;
		}
	).error = (...args: unknown[]) => {
		serverErrors.push(args.map(String).join(" "));
	};
	startServer(serverConnection, false, createServer, createSimpleProject);

	client = createMessageConnection(
		new StreamMessageReader(serverToClient),
		new StreamMessageWriter(clientToServer)
	);
	registerClientHandlers(client);
	client.listen();

	const rootUri = URI.file(GAME_ROOT).toString();
	initializeResult = await client.sendRequest("initialize", {
		processId: process.pid,
		clientInfo: { name: "integration-test", version: "0.0.0" },
		locale: "zh-cn",
		rootUri,
		workspaceFolders: [{ uri: rootUri, name: "game" }],
		capabilities: {
			workspace: {
				workspaceFolders: true,
				configuration: false
			},
			textDocument: {
				synchronization: { dynamicRegistration: false },
				completion: {
					completionItem: {
						snippetSupport: true,
						documentationFormat: ["markdown", "plaintext"]
					}
				},
				hover: { contentFormat: ["markdown", "plaintext"] },
				definition: { linkSupport: true },
				references: {},
				rename: { prepareSupport: true },
				foldingRange: { lineFoldingOnly: true },
				inlayHint: { dynamicRegistration: false },
				semanticTokens: {
					requests: { full: true },
					tokenTypes: [],
					tokenModifiers: [],
					formats: ["relative"]
				},
				publishDiagnostics: { relatedInformation: true }
			},
			window: { workDoneProgress: false }
		}
	});

	expect(initializeResult.capabilities).toBeTruthy();
	client.sendNotification("initialized", {});
	openDocument(MAIN_URI, MAIN_TEXT);
	openDocument(TYPING_URI, "ch");
	openDocument(VARS_URI, VARS_TEXT);
}, 30000);

afterAll(async () => {
	try {
		await client.sendRequest("shutdown");
		await new Promise((resolve) => setTimeout(resolve, 100));
	} catch {}
	client.dispose();
	expect(serverErrors).toEqual([]);
}, 30000);

describe("进程入口：真实 server + 假客户端", () => {
	it("initialize 声明了全部 feature", () => {
		expect(initializeResult.capabilities).toMatchObject({
			completionProvider: { triggerCharacters: expect.any(Array) },
			hoverProvider: true,
			definitionProvider: true,
			referencesProvider: true,
			foldingRangeProvider: true,
			documentLinkProvider: { resolveProvider: true },
			inlayHintProvider: {},
			semanticTokensProvider: { legend: expect.any(Object) },
			diagnosticProvider: { interFileDependencies: false },
			codeActionProvider: { codeActionKinds: ["quickfix"] }
		});
	});

	it("补全：输入 `ch` 时列出命令（含 changeBg）", async () => {
		const result = await client.sendRequest<
			CompletionItem[] | { items: CompletionItem[] }
		>("textDocument/completion", {
			textDocument: { uri: TYPING_URI.toString() },
			position: { line: 0, character: 2 }
		});
		const items: CompletionItem[] = Array.isArray(result)
			? result
			: result.items;
		expect(items.some((item) => item.label === "changeBg")).toBe(true);
	});

	it("hover：命令名返回文档", async () => {
		const result = await client.sendRequest<Hover | null>(
			"textDocument/hover",
			{
				textDocument: { uri: MAIN_URI.toString() },
				position: { line: 1, character: 3 }
			}
		);
		expect(result).toBeTruthy();
		const hover = result!.contents;
		const values = Array.isArray(hover)
			? hover.map((part) =>
					typeof part === "string" ? part : part.value
				)
			: [typeof hover === "string" ? hover : hover.value];
		expect(values.join("\n")).toContain("changeBg:testBG03.jpg");
	});

	it("hover：图片路径返回 file URI 预览（不被 100k 截断）", async () => {
		const result = await client.sendRequest<Hover | null>(
			"textDocument/hover",
			{
				textDocument: { uri: MAIN_URI.toString() },
				position: { line: 1, character: 12 }
			}
		);
		expect(result).toBeTruthy();
		const hover = result!.contents;
		const value = Array.isArray(hover)
			? hover
					.map((part) =>
						typeof part === "string" ? part : part.value
					)
					.join("\n")
			: typeof hover === "string"
				? hover
				: hover.value;
		expect(value).toContain("![Preview](file://");
		expect(value).toContain("bg.webp");
		expect(value.length).toBeLessThan(100_000);
	});

	it("definition：jumpLabel 跳到同文件 label", async () => {
		const result = await client.sendRequest<
			LocationLink[] | Location | Location[] | null
		>("textDocument/definition", {
			textDocument: { uri: MAIN_URI.toString() },
			position: { line: 3, character: 12 }
		});
		const links = (Array.isArray(result) ? result : [result]).filter(
			Boolean
		) as Array<LocationLink | Location>;
		expect(links.length).toBeGreaterThan(0);
		const first = links[0];
		const targetUri = "targetUri" in first ? first.targetUri : first.uri;
		const targetRange =
			"targetSelectionRange" in first
				? first.targetSelectionRange
				: first.range;
		expect(targetUri).toBe(MAIN_URI.toString());
		expect(targetRange).toMatchObject({
			start: { line: 0, character: 6 }
		});
	});

	it("foldingRange：label 到 end 之前的区域", async () => {
		const result = await client.sendRequest<FoldingRange[]>(
			"textDocument/foldingRange",
			{ textDocument: { uri: MAIN_URI.toString() } }
		);
		expect(result).toContainEqual(
			expect.objectContaining({ startLine: 0, endLine: 4 })
		);
	});

	it("semanticTokens：默认关闭，避免覆盖 TextMate 高亮", async () => {
		const result = await client.sendRequest<{ data: number[] }>(
			"textDocument/semanticTokens/full",
			{ textDocument: { uri: MAIN_URI.toString() } }
		);
		expect(result.data).toEqual([]);
	});

	it("semanticTokens：开启配置后按图例产出 5 元组", async () => {
		client.sendNotification(ServerNotification.updateConfiguration, {
			isShowSemanticHighlighting: true
		});
		await new Promise((resolve) => setTimeout(resolve, 20));
		const result = await client.sendRequest<{ data: number[] }>(
			"textDocument/semanticTokens/full",
			{ textDocument: { uri: MAIN_URI.toString() } }
		);
		expect(result.data.length).toBeGreaterThan(0);
		expect(result.data.length % 5).toBe(0);
	});

	it("inlayHint：按 initialize 的 locale 出中文类型标签", async () => {
		const result = await client.sendRequest<InlayHint[]>(
			"textDocument/inlayHint",
			{
				textDocument: { uri: VARS_URI.toString() },
				range: {
					start: { line: 0, character: 0 },
					end: { line: 2, character: 0 }
				}
			}
		);
		expect(result.map((hint) => hint.label)).toEqual([
			"数字",
			"字符串",
			"未知"
		]);
		expect(result[0]).toMatchObject({
			position: { line: 0, character: 9 },
			kind: 1
		});
	});

	it("diagnostics：场景目录经 client 请求灌入 project 后能报缺失场景", async () => {
		const result = await client.sendRequest<{
			kind: string;
			items?: Diagnostic[];
		}>("textDocument/diagnostic", {
			textDocument: { uri: MAIN_URI.toString() }
		});
		const items: Diagnostic[] =
			result.kind === "full" && result.items ? result.items : [];
		const unknownScene = items.find(
			(item) => item.code === "unknown-scene-file"
		);
		expect(unknownScene).toBeTruthy();
		expect(unknownScene!.message).toContain("missing.txt");
		expect(
			items.some(
				(item) =>
					item.code === "unknown-scene-file" &&
					item.message.includes("bg.webp")
			)
		).toBe(false);
	});

	it("codeAction：拼错的指令走完整 LSP 往返后给出 quickfix", async () => {
		const typoUri = URI.file(join(SCENE_DIR, "typo.txt"));
		openDocument(typoUri, "changBg:bg.webp;");
		const result = await client.sendRequest<
			Array<{ title: string; kind?: string; edit?: unknown }>
		>("textDocument/codeAction", {
			textDocument: { uri: typoUri.toString() },
			range: {
				start: { line: 0, character: 0 },
				end: { line: 0, character: 7 }
			},
			context: { diagnostics: [] }
		});
		const titles = result.map((action) => action.title);
		expect(titles.some((title) => title.includes("changeBg"))).toBe(true);
	});
});
