import type { LanguagePlugin } from "@volar/language-core";
import type { URI } from "vscode-uri";
import {
	createWebgalVirtualCode,
	updateWebgalVirtualCode
} from "./virtualCode";
import {
	languageConfigId,
	languageId,
	type WebGalProject
} from "@webgal/language-core";

export const createWebgalLanguagePlugin = (
	project: WebGalProject
): LanguagePlugin<URI> => ({
	getLanguageId(scriptId) {
		const path = scriptId.path.toLowerCase();
		if (scriptId.scheme !== "file") {
			if (
				path.endsWith("/game/config.txt") ||
				path.endsWith("config.txt")
			) {
				return languageConfigId;
			}
			if (path.endsWith(".txt")) {
				return languageId;
			}
			return languageId;
		}
		if (path.endsWith("/game/config.txt")) {
			return languageConfigId;
		}
		if (path.endsWith(".txt") && path.includes("/game/scene/")) {
			return languageId;
		}
		return undefined;
	},
	createVirtualCode(scriptId, langId, snapshot) {
		if (![languageId, languageConfigId].includes(langId)) {
			return;
		}
		return createWebgalVirtualCode(project, scriptId, langId, snapshot);
	},
	updateVirtualCode(_scriptId, virtualCode, newSnapshot) {
		if (![languageId, languageConfigId].includes(virtualCode.languageId)) {
			return;
		}
		return updateWebgalVirtualCode(project, virtualCode, newSnapshot);
	}
});
