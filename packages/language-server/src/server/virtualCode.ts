import type { WebgalVirtualCode } from "@/types";
import { languageId, type WebGalProject } from "@webgal/language-core";
import { fullCodeInformation, getSnapshotText } from "@/utils";
import type { IScriptSnapshot } from "@volar/language-core";
import type { URI } from "vscode-uri";

const createMapping = (length: number): WebgalVirtualCode["mappings"] => [
	{
		sourceOffsets: [0],
		generatedOffsets: [0],
		lengths: [length],
		data: fullCodeInformation
	}
];

const syncProject = (
	project: WebGalProject,
	uri: string,
	langId: string,
	snapshot: IScriptSnapshot
) => {
	if (langId !== languageId) {
		project.close(uri);
		return;
	}
	project.update(uri, getSnapshotText(snapshot));
};

export const createWebgalVirtualCode = (
	project: WebGalProject,
	scriptId: URI,
	langId: string,
	snapshot: IScriptSnapshot
): WebgalVirtualCode => {
	const originalId = scriptId.toString();
	syncProject(project, originalId, langId, snapshot);
	return {
		id: originalId.toLowerCase(),
		languageId: langId,
		snapshot,
		mappings: createMapping(snapshot.getLength()),
		webgalOriginalId: originalId
	};
};

export const updateWebgalVirtualCode = (
	project: WebGalProject,
	virtualCode: WebgalVirtualCode,
	newSnapshot: IScriptSnapshot
): WebgalVirtualCode => {
	const originalId = virtualCode.webgalOriginalId ?? virtualCode.id;
	syncProject(project, originalId, virtualCode.languageId, newSnapshot);
	return {
		id: virtualCode.id,
		languageId: virtualCode.languageId,
		snapshot: newSnapshot,
		mappings: createMapping(newSnapshot.getLength()),
		webgalOriginalId: originalId
	};
};
