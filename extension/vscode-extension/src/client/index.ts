import type {
	LanguageClientOptions,
	ServerOptions
} from "vscode-languageclient/node";
import { LanguageClient, TransportKind } from "vscode-languageclient/node";
import type { ExtensionContext } from "vscode";
import { Uri, workspace } from "vscode";
import { selector, selectorConfig } from "@/utils/utils";
import { ServerNotification } from "@webgal/protocol";
import {
	DEFAULT_WEBGAL_SETTINGS,
	IS_SHOW_HINT_MODES,
	type IsShowHintMode,
	type WebGalSettings
} from "@webgal/language-service";

/**
 * 把配置里的字符串收敛回字面量联合。
 *
 * VSCode 的 `get<string>` 无法保证值一定在枚举里（用户可以手改 settings.json），
 * 所以这里做一次运行时校验，非法值退回唯一来源的默认值。
 */
const toIsShowHintMode = (value: string): IsShowHintMode =>
	(IS_SHOW_HINT_MODES as readonly string[]).includes(value)
		? (value as IsShowHintMode)
		: DEFAULT_WEBGAL_SETTINGS.isShowHint;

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

	/**
	 * 读 VSCode 配置。默认值全部取自 `@webgal/language-service` 的唯一来源，
	 * 这里不再写数字/字面量 —— 否则就成了第三份默认值。
	 */
	function extractWebGalConfig(): WebGalSettings {
		const cfg = workspace.getConfiguration("WebGalLanguageServer");
		const hint = cfg.get<string>(
			"isShowHint",
			DEFAULT_WEBGAL_SETTINGS.isShowHint
		);
		return {
			maxNumberOfProblems: cfg.get<number>(
				"maxNumberOfProblems",
				DEFAULT_WEBGAL_SETTINGS.maxNumberOfProblems
			),
			isShowWarning: cfg.get<boolean>(
				"isShowWarning",
				DEFAULT_WEBGAL_SETTINGS.isShowWarning
			),
			isShowHint: toIsShowHintMode(hint),
			isShowImagePreview: cfg.get<boolean>(
				"isShowImagePreview",
				DEFAULT_WEBGAL_SETTINGS.isShowImagePreview
			),
			isShowSemanticHighlighting: cfg.get<boolean>(
				"isShowSemanticHighlighting",
				DEFAULT_WEBGAL_SETTINGS.isShowSemanticHighlighting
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
