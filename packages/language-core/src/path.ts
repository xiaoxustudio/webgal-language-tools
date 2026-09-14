import { URI } from "vscode-uri";

/**
 * 路径 / URI 纯字符串工具。
 *
 * 这里不做任何 I/O，也不依赖 Node，因此 Node、浏览器、Worker 中行为一致。
 * 以前 `language-server` 与 `language-service` 各写了一套（且行为略有差异），
 * 现统一到此处，两个包共用同一份实现。
 */

/** Windows 盘符形式的本地路径，如 `C:\Users` 或 `C:/Users` */
const WINDOWS_DRIVE_PATH = /^[a-zA-Z]:[\\/]/;
/** URI 中带前导斜杠的 Windows 盘符路径，如 `/C:/Users` */
const WINDOWS_DRIVE_URI_PATH = /^\/[a-zA-Z]:\//;

/** 规范化路径：反斜杠转正斜杠、折叠重复斜杠、补齐前导斜杠、去掉尾部斜杠 */
export const normalizePath = (input: string) => {
	let path = input.replace(/\\/g, "/").replace(/\/+/g, "/");
	if (path === "") {
		return "/";
	}
	if (!path.startsWith("/")) {
		path = "/" + path;
	}
	if (path.length > 1 && path.endsWith("/")) {
		path = path.slice(0, -1);
	}
	return path;
};

/** 拼接路径并规范化 */
export const joinPaths = (...parts: string[]) => {
	const joined = parts.filter((part) => part && part !== "/").join("/");
	return normalizePath(joined);
};

/** 判断是否为 Windows 盘符路径（`C:\` 或 `C:/` 开头） */
export const isWindowsDrivePath = (path: string) =>
	WINDOWS_DRIVE_PATH.test(path);

/**
 * 去掉 URI path 中 Windows 盘符前的多余前导斜杠：`/C:/a` → `C:/a`。
 * 用于 Volar `FileSystem` 这类已经拿到解码后 `uri.path` 的场景。
 */
export const stripWindowsDrivePrefix = (path: string) =>
	WINDOWS_DRIVE_URI_PATH.test(path) ? path.slice(1) : path;

/** URI（或 URI 对象）转本地路径 */
export const uriToPath = (value: string | URI) => {
	const uriString = typeof value === "string" ? value : value.toString();
	if (uriString.startsWith("file://")) {
		const stripped = uriString.replace(/^file:\/*/i, "/");
		const decoded = decodeURIComponent(stripped).replace(/\\/g, "/");
		if (WINDOWS_DRIVE_URI_PATH.test(decoded)) {
			return decoded.slice(1);
		}
		return normalizePath(decoded);
	}
	return normalizePath(uriString);
};

/** 本地路径（或已是 URI 的字符串）转 `URI` 对象 */
export const pathToUri = (path: string) => {
	if (path.startsWith("file://")) {
		return URI.file(uriToPath(path));
	}
	if (isWindowsDrivePath(path)) {
		return URI.file(path);
	}
	if (path.startsWith("/")) {
		return URI.file(path);
	}
	return URI.parse(path);
};

/** 转成 VFS 内部使用的路径：URI 则解码，纯路径则原样返回 */
export const toVfsPath = (value: string) =>
	value.startsWith("file://") ? uriToPath(value) : value;

/**
 * 取 URI 的路径段数组，忽略 scheme、authority、查询串、hash 与空段。
 *
 * 以前代码里用 `uri.split("/")` 再取 `length - 3` 之类的下标来访问，
 * 既读不懂又在边界长度下行为异常，改用此函数后按下标语义访问即可。
 */
export const getUriPathSegments = (uri: string): string[] => {
	const withoutQuery = uri.split(/[?#]/)[0] ?? "";
	const withoutScheme = withoutQuery.replace(
		/^[a-zA-Z][a-zA-Z\d+\-.]*:\/*/i,
		""
	);
	return withoutScheme.split("/").filter((segment) => segment.length > 0);
};

/**
 * 判断 URI 是否指向 WebGAL 游戏配置文件，即 `.../game/config.txt`。
 *
 * 配置文件的资源引用不需要拼接资源子目录（如 `background/`），
 * 因此 documentLink / hover 需要区分它。
 */
export const isGameConfigUri = (uri: string): boolean => {
	const segments = getUriPathSegments(uri);
	if (segments.length < 2) {
		return false;
	}
	return (
		segments[segments.length - 1] === "config.txt" &&
		segments[segments.length - 2] === "game"
	);
};
