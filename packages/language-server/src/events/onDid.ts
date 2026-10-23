import type { ConnectionHandler, WebGalSettings } from "@/types";
import type { LanguageServerSettings } from "@/server/setting";
import type { WebgalSession } from "./index";
import { ServerNotification, StandardClientRequest } from "@webgal/protocol";

export default function (
	settings: LanguageServerSettings,
	session: WebgalSession
) {
	return <ConnectionHandler>function (documents, connection) {
		connection.console.info(
			"[WebGalLanguageServer] Registering event handlers..."
		);

		documents.onDidClose((e) => {
			session.project.close(e.document.uri);
		});

		connection.onNotification(
			ServerNotification.updateConfiguration,
			(config: Partial<WebGalSettings>) => {
				if (
					config &&
					typeof config === "object" &&
					Object.keys(config).length > 0
				) {
					settings.updateSettings(config);
					connection.console.info(
						`[WebGalLanguageServer] Config applied successfully.`
					);
				} else {
					connection.console.warn(
						`[WebGalLanguageServer] Received empty/invalid config, ignoring.`
					);
				}
				void connection
					.sendRequest(StandardClientRequest.diagnosticRefresh)
					.catch((e) =>
						connection.console.warn(
							`[WebGalLanguageServer] Refresh diagnostics failed: ${e}`
						)
					);
				void connection
					.sendRequest(StandardClientRequest.inlayHintRefresh)
					.catch((e) =>
						connection.console.warn(
							`[WebGalLanguageServer] Refresh inlayHint failed: ${e}`
						)
					);
			}
		);

		connection.onNotification(ServerNotification.vfsChanged, () => {
			session.invalidateSceneCatalog();
			if (!settings.getFeatureOptions().documentLink) {
				return;
			}
			void connection.sendRequest(
				StandardClientRequest.documentLinkRefresh
			);
		});

		connection.onNotification(ServerNotification.restartServer, () => {
			connection.console.info(
				"[WebGalLanguageServer] Restarting server..."
			);
			session.invalidateSceneCatalog();
			void connection
				.sendRequest(StandardClientRequest.diagnosticRefresh)
				.catch((e) =>
					connection.console.warn(
						`[WebGalLanguageServer] Refresh diagnostics failed: ${e}`
					)
				);
			void connection
				.sendRequest(StandardClientRequest.inlayHintRefresh)
				.catch((e) =>
					connection.console.warn(
						`[WebGalLanguageServer] Refresh inlayHint failed: ${e}`
					)
				);
			void connection
				.sendRequest(StandardClientRequest.documentLinkRefresh)
				.catch((e) =>
					connection.console.warn(
						`[WebGalLanguageServer] Refresh documentLink failed: ${e}`
					)
				);
			void connection
				.sendRequest(StandardClientRequest.semanticTokensRefresh)
				.catch(() => {});
			connection.console.info(
				"[WebGalLanguageServer] Server restarted successfully."
			);
		});
	};
}
