import type { ConnectionHandler } from "@/types";
import { ClientMethod } from "@webgal/protocol";
import type { LanguageServerSettings } from "@/server/setting";

export default function (settings: LanguageServerSettings) {
	return <ConnectionHandler>function (_, connection) {
		const { hasWorkspaceFolderCapability } = settings.clientCapabilities;
		if (hasWorkspaceFolderCapability) {
			connection.workspace.onDidChangeWorkspaceFolders(() => {
				connection.console.log(
					"Workspace folder change event received."
				);
			});
		}

		connection.sendRequest(ClientMethod.showTip, "WebGal LSP Initialized");
	};
}
