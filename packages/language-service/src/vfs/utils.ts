/**
 * 路径与 URI 工具。
 *
 * 实现已统一到 `@webgal/language-core`（`src/path.ts`），此处仅做再导出，
 * 以保持 `@webgal/language-service` 原有的公开 API 不变。
 */
export {
	isGameConfigUri,
	isWindowsDrivePath,
	joinPaths,
	getUriPathSegments,
	normalizePath,
	pathToUri,
	stripWindowsDrivePrefix,
	toVfsPath,
	uriToPath
} from "@webgal/language-core";
