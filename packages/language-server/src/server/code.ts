import {
	FileType,
	type FileStat,
	type FileSystem
} from "@volar/language-service";
import type { Connection } from "@volar/language-server";
import { stripWindowsDrivePrefix } from "@webgal/language-core";
import { ClientMethod } from "@webgal/protocol";
import type { URI } from "vscode-uri";

export function createClientVfsFileSystem(
	connection: Connection,
	options?: {
		uriToPath?: (uri: URI) => string;
	}
): FileSystem {
	const uriToPath =
		options?.uriToPath ??
		((uri: URI) =>
			uri.scheme === "file"
				? stripWindowsDrivePrefix(uri.path)
				: uri.path);
	return {
		stat: async (uri) => {
			const pathValue = uriToPath(uri);
			const info = (await connection.sendRequest(
				ClientMethod.statPath,
				pathValue
			)) as { isFile: boolean; isDirectory: boolean } | null;
			if (!info) {
				return undefined;
			}
			const type = info.isDirectory
				? FileType.Directory
				: info.isFile
					? FileType.File
					: FileType.Unknown;
			const stat: FileStat = {
				type,
				ctime: 0,
				mtime: 0,
				size: 0
			};
			return stat;
		},
		readFile: async (uri) => {
			const pathValue = uriToPath(uri);
			const content = (await connection.sendRequest(
				ClientMethod.vfsReadFile,
				pathValue
			)) as string | null;
			return content ?? undefined;
		},
		readDirectory: async (uri) => {
			const entries = (await connection.sendRequest(
				ClientMethod.readDirectory,
				uri.toString()
			)) as Array<{ name: string; isDirectory: boolean }> | null;
			if (!entries) {
				return [];
			}
			return entries.map((entry) => [
				entry.name,
				entry.isDirectory ? FileType.Directory : FileType.File
			]);
		}
	};
}
