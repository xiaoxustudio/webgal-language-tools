import type { Connection } from "@volar/language-server";
import { ClientMethod } from "@webgal/protocol";
import type { WebGalHost } from "@webgal/language-service";
import type { ResourceType } from "@webgal/language-core";

export const createConnectionHost = (connection: Connection): WebGalHost => ({
	fs: {
		async currentDirectory() {
			return (
				(await connection.sendRequest<string | null>(
					ClientMethod.currentDirectory
				)) ?? ""
			);
		},
		async join(path) {
			return (
				(await connection.sendRequest<string | null>(
					ClientMethod.joinPath,
					path
				)) ?? path
			);
		},
		async stat(path) {
			try {
				const result = await connection.sendRequest<{
					isFile: boolean;
					isDirectory: boolean;
				} | null>(ClientMethod.statPath, path);
				return result ?? undefined;
			} catch {
				return undefined;
			}
		},
		async findFile(fromDirectory, name) {
			try {
				const result = await connection.sendRequest<string | null>(
					ClientMethod.findFile,
					[fromDirectory, name]
				);
				return result ?? undefined;
			} catch {
				return undefined;
			}
		},
		async readDirectory(uri) {
			const entries = await connection.sendRequest<
				{ name: string; isDirectory: boolean }[] | null
			>(ClientMethod.readDirectory, uri);
			return entries ?? undefined;
		}
	},
	resources: {
		async list(type: ResourceType, subDir) {
			try {
				const urls = subDir ? [type, subDir] : [type];
				const entries = await connection.sendRequest<
					{ name: string; isDirectory: boolean }[] | null
				>(ClientMethod.getResourceDirectory, urls);
				return entries ?? [];
			} catch {
				return [];
			}
		}
	},
	scenes: {
		async list() {
			const files = await connection.sendRequest<Record<
				string,
				{ name: string; text: string; fullPath: string }
			> | null>(ClientMethod.getAllTextWithScene);
			return files ?? {};
		}
	}
});
