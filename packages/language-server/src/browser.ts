import {
	createConnection,
	createServer,
	createSimpleProject
} from "@volar/language-server/browser";
import type { StartServerOptions } from "@/types";
import { startServer as startLanguageServer } from "./server/startServer";

export { createConnection } from "@volar/language-server/browser";
export type { StartServerOptions, LspFeatureOptions } from "./types";

export function startServer(
	connection?: ReturnType<typeof createConnection>,
	options?: StartServerOptions
) {
	const resolvedConnection = connection ?? createConnection();
	startLanguageServer(
		resolvedConnection,
		true,
		createServer,
		createSimpleProject,
		options
	);
	return resolvedConnection;
}
