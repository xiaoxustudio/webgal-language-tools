import type { Connection } from "vscode-languageserver";
import type { InitializeParams } from "@volar/language-server";

import type { StartServerOptions } from "@/types";
import {
	createWebgalService,
	createWebgalSession,
	registerConnectionHandlers
} from "../events";
import {
	applyClientCapabilities,
	applyServerCapabilities
} from "../events/onInitialize";
import { createClientVfsFileSystem } from "./code";
import { createWebgalLanguagePlugin } from "./plugin";
import { LanguageServerSettings } from "./setting";

export function startServer(
	connection: Connection,
	useClientVfs: boolean,
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	createServer: (connection: Connection) => any,
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	createSimpleProject: (plugins: any[]) => any,
	options?: StartServerOptions
) {
	const settings = new LanguageServerSettings();
	if (options?.features) {
		settings.setFeatureOptions(options.features);
	}
	const session = createWebgalSession(connection);
	const server = createServer(connection);
	const documents = server.documents;
	if (useClientVfs) {
		server.fileSystem.install(
			"file",
			createClientVfsFileSystem(connection)
		);
	}

	connection.onInitialize((params: InitializeParams) => {
		applyClientCapabilities(settings, params);
		// 客户端语言只随 initialize 下发一次；之后由 session 持有，
		// 供 InlayHint 这类用户可见文案按请求读取。
		session.locale = params.locale;

		const result = server.initialize(
			params,
			createSimpleProject([createWebgalLanguagePlugin(session.project)]),
			[createWebgalService(connection, settings, session)]
		);
		applyServerCapabilities(settings, result);
		return result;
	});

	connection.onInitialized(() => {
		registerConnectionHandlers(documents, connection, settings, session);
		server.initialized();
	});

	connection.onShutdown(server.shutdown);

	connection.listen();
}
