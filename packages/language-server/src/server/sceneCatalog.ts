import type { Connection } from "@volar/language-server";
import type { WebGalProject } from "@webgal/language-core";
import type { SceneTextMap } from "@webgal/protocol";
import { ClientMethod } from "@webgal/protocol";
import { URI } from "vscode-uri";

export const refreshSceneCatalog = async (
	project: WebGalProject,
	connection: Connection
): Promise<void> => {
	let files: SceneTextMap | null;
	try {
		files = await connection.sendRequest<SceneTextMap | null>(
			ClientMethod.getAllTextWithScene
		);
	} catch (error) {
		connection.console.warn(
			`[WebGalLanguageServer] 场景目录读取失败，跨文件语义诊断退回保守模式：${error}`
		);
		project.clearSceneCatalog();
		return;
	}
	if (!files) {
		project.clearSceneCatalog();
		return;
	}
	project.setSceneCatalog(
		Object.values(files).map((file) => ({
			name: file.name,
			text: file.text,
			uri: file.fullPath ? safeFileUri(file.fullPath) : undefined
		}))
	);
};

const safeFileUri = (path: string): string | undefined => {
	try {
		return URI.file(path).toString();
	} catch {
		return undefined;
	}
};
