import type {
	LanguageClientOptions,
	ServerOptions
} from "vscode-languageclient/node";
import { LanguageClient, TransportKind } from "vscode-languageclient/node";
import type { ExtensionContext } from "vscode";
import { Uri, workspace } from "vscode";
import { selector, selectorConfig } from "@/utils/utils";
import { ServerNotification } from "@webgal/protocol";

export async function createClient(
	context: ExtensionContext
): Promise<LanguageClient> {
	const serverModule = Uri.joinPath(
		context.extensionUri,
		"build",
		"server.js"
	);

	const runOptions = { execArgv: <string[]>[] };
	const debugOptions = {
		execArgv: ["--nolazy", "--inspect=" + 5882]
	};
	const serverOptions: ServerOptions = {
		run: {
			module: serverModule.fsPath,
			transport: TransportKind.ipc,
			options: runOptions
		},
		debug: {
			module: serverModule.fsPath,
			transport: TransportKind.ipc,
			options: debugOptions
		}
	};

	const clientOptions: LanguageClientOptions = {
		documentSelector: [selector, selectorConfig],
		synchronize: {
			configurationSection: "WebGalLanguageServer",
			fileEvents: workspace.createFileSystemWatcher("*")
		}
	};

	const client = new LanguageClient(
		"WEBGAL Language Server",
		"WEBGAL Language Server",
		serverOptions,
		clientOptions
	);

	const { createWebgalClientHandlers, registerWebgalClientHandlers } =
		await import("@webgal/language-client");
	const { createNodeFileSystem } =
		await import("@webgal/language-client/node");

	const rootPath =
		workspace.workspaceFolders?.[0]?.uri.fsPath ?? process.cwd();
	const vfs = createNodeFileSystem({ root: rootPath });
	const handlers = createWebgalClientHandlers({
		vfs,
		showTip: (message: string) => client.info(message)
	});

	registerWebgalClientHandlers(client, handlers);

	function extractWebGalConfig(): {
		maxNumberOfProblems: number;
		isShowWarning: boolean;
		isShowHint: string;
		isShowImagePreview: boolean;
		isShowSemanticHighlighting: boolean;
	} {
		const cfg = workspace.getConfiguration("WebGalLanguageServer");
		return {
			maxNumberOfProblems: cfg.get<number>("maxNumberOfProblems", 1000),
			isShowWarning: cfg.get<boolean>("isShowWarning", true),
			isShowHint: cfg.get<string>("isShowHint", "变量名后"),
			isShowImagePreview: cfg.get<boolean>("isShowImagePreview", true),
			isShowSemanticHighlighting: cfg.get<boolean>(
				"isShowSemanticHighlighting",
				false
			)
		};
	}

	function pushConfigurationToServer() {
		const config = extractWebGalConfig();
		console.log(
			"[WebGalLanguageServer] Pushing config to server:",
			JSON.stringify(config)
		);
		client
			.sendNotification(ServerNotification.updateConfiguration, config)
			.catch((e) =>
				console.error(
					"[WebGalLanguageServer] Failed to send config:",
					e
				)
			);
	}

	client.onDidChangeState((e) => {
		if (e.newState === 2) {
			pushConfigurationToServer();
		}
	});

	context.subscriptions.push(
		workspace.onDidChangeConfiguration((event) => {
			if (event.affectsConfiguration("WebGalLanguageServer")) {
				pushConfigurationToServer();
			}
		})
	);

	return client;
}
