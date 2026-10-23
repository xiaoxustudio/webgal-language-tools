import {
	WebSocketMessageReader,
	WebSocketMessageWriter,
	toSocket
} from "vscode-ws-jsonrpc";
import type { MessageTransports } from "vscode-languageclient/browser.js";
import {
	CloseAction,
	ErrorAction,
	BrowserMessageReader,
	BrowserMessageWriter,
	type InitializeParams
} from "vscode-languageclient/browser.js";
import { MonacoLanguageClient } from "monaco-languageclient";
import type * as monaco from "monaco-editor";
import {
	ClientMethod,
	ServerNotification,
	StandardClientRequest
} from "@webgal/protocol";
import type { VirtualEntry, VirtualFileSystem } from "@/vfs";
import { createMemoryVolarFileSystem, createVirtualFileSystem } from "@/vfs";
import {
	createWebgalClientHandlers,
	registerWebgalClientHandlers
} from "@/client-handlers";

export interface CreateWebgalMonacoLanguageClientOptions {
	languageServerUrl: string;
	editor: monaco.editor.IStandaloneCodeEditor;
	virtualFileSystem?: VirtualFileSystem;
}

export function createMemoryFileSystem(options?: {
	root?: string;
	tree?: VirtualEntry;
}): VirtualFileSystem {
	const fs = createMemoryVolarFileSystem(options);
	return createVirtualFileSystem(fs);
}

export const createWebgalMonacoLanguageClient = (
	options: CreateWebgalMonacoLanguageClientOptions
): { webSocket: WebSocket; vfs: VirtualFileSystem } => {
	const { languageServerUrl, editor } = options;
	const vfs =
		options.virtualFileSystem ||
		createMemoryFileSystem({ root: "file:///game" });

	if (!options.virtualFileSystem) {
		vfs.writeFile("file:///game/scene/start.txt", "WebGal:Start;");
		vfs.writeFile("file:///game/config.txt", "");
	}

	const webSocket = new WebSocket(languageServerUrl);

	webSocket.onopen = () => {
		const socket = toSocket(webSocket);
		const reader = new WebSocketMessageReader(socket);
		const writer = new WebSocketMessageWriter(socket);

		const languageClient = createLanguageClient(
			{
				reader,
				writer
			},
			{ editor, vfs }
		);
		languageClient.start();

		reader.onClose(() => languageClient.stop());
	};

	return { webSocket, vfs };
};

export interface CreateWebgalMonacoLanguageClientWorkerOptions {
	editor: monaco.editor.IStandaloneCodeEditor;
	worker: Worker;
	virtualFileSystem?: VirtualFileSystem;
}

export const createWebgalMonacoLanguageClientWithWorker = (
	options: CreateWebgalMonacoLanguageClientWorkerOptions
): { worker: Worker; vfs: VirtualFileSystem } => {
	const { worker, editor } = options;
	const editorInstance = editor;
	const vfs =
		options.virtualFileSystem ||
		createMemoryFileSystem({ root: "file:///game" });

	if (!options.virtualFileSystem) {
		vfs.writeFile("file:///game/scene/start.txt", "WebGal:Start;");
		vfs.writeFile("file:///game/config.txt", "");
	}

	const reader = new BrowserMessageReader(worker);
	const writer = new BrowserMessageWriter(worker);

	const languageClient = createLanguageClient(
		{
			reader,
			writer
		},
		{ editor: editorInstance, vfs }
	);
	languageClient.start();

	worker.onerror = () => languageClient.stop();
	worker.onmessageerror = () => languageClient.stop();
	return { worker, vfs };
};

const createLanguageClient = (
	messageTransports: MessageTransports,
	options: {
		editor: monaco.editor.IStandaloneCodeEditor;
		vfs: VirtualFileSystem;
	}
): MonacoLanguageClient => {
	const handlers = createWebgalClientHandlers({
		vfs: options.vfs,
		overrides: {
			[ClientMethod.showTip]: function (message: string) {
				console.log(message);
			},
			[StandardClientRequest.documentLinkRefresh]: () => {
				const model = options.editor.getModel();
				if (!model) {
					return null;
				}
				options.editor.setModel(model);
				return null;
			}
		}
	});
	const client = new MonacoLanguageClient({
		name: "WebGAL Language Client",
		clientOptions: {
			documentSelector: [
				{ scheme: "file", language: "webgal" },
				{ scheme: "file", language: "webgal-config" },
				{ scheme: "inmemory", language: "webgal" },
				{ scheme: "inmemory", language: "webgal-config" }
			],
			errorHandler: {
				error: () => ({ action: ErrorAction.Continue }),
				closed: () => ({ action: CloseAction.DoNotRestart })
			},
			synchronize: {
				configurationSection: ["webgal", "http"]
			},
			initializationOptions() {
				const model = options.editor.getModel();
				const initParams: InitializeParams = {
					processId: Math.random(),
					rootPath: "file:///game",
					rootUri: "file:///game",
					capabilities: {},
					workspaceFolders: [
						{
							uri: "file:///game",
							name: "example"
						}
					],
					...(model
						? { textDocument: { uri: model.uri.toString() } }
						: {})
				};
				return initParams;
			}
		},
		messageTransports
	});
	registerWebgalClientHandlers(client, handlers);
	options.vfs.onDidChange(() => {
		client.sendNotification(ServerNotification.vfsChanged);
	});
	return client;
};
