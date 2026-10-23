import * as monaco from "monaco-editor";
import type { VirtualFileSystem } from "@/vfs";
import { joinPaths, normalizePath, pathToUri, uriToPath } from "@/vfs";

export type WebgalMonacoWorkspace = {
	toFileUri: (value: string) => string | null;

	getDisplayPath: (path: string) => string;

	getLanguageFromPath: (path: string) => string;

	getActivePath: () => string | null;

	setActivePath: (path: string | null) => void;

	setRootPath: (rootPath: string) => void;

	openFile: (path: string) => Promise<boolean>;

	dispose: () => void;

	onActivePathChange: (listener: (path: string | null) => void) => () => void;
};

export type CreateWebgalMonacoWorkspaceOptions = {
	editor: monaco.editor.IStandaloneCodeEditor;
	vfs: VirtualFileSystem;
	rootPath?: string;
	getLanguageFromPath?: (path: string) => string;
	onActivePathChange?: (path: string | null) => void;
};

export const normalizeRootUri = (value: string) => {
	if (value.startsWith("file://")) {
		return pathToUri(uriToPath(value)).toString();
	}
	return pathToUri(value).toString();
};

export const createWebgalMonacoWorkspace = (
	options: CreateWebgalMonacoWorkspaceOptions
): WebgalMonacoWorkspace => {
	const { editor, vfs } = options;
	const getLanguageFromPath =
		options.getLanguageFromPath ??
		((path: string) =>
			path.toLowerCase().endsWith("config.txt")
				? "webgal-config"
				: "webgal");
	let rootPath = normalizeRootUri(options.rootPath ?? vfs.root);
	let rootPathForJoin = normalizePath(
		rootPath.startsWith("file://") ? uriToPath(rootPath) : rootPath
	);
	let activePath: string | null = null;
	let skipWrite = false;
	const activePathListeners = new Set<(path: string | null) => void>();
	if (options.onActivePathChange) {
		activePathListeners.add(options.onActivePathChange);
	}

	const toFileUri = (value: string) => {
		const trimmed = value.trim();
		if (!trimmed) {
			return null;
		}
		if (trimmed.startsWith("file://")) {
			return pathToUri(uriToPath(trimmed)).toString();
		}
		if (trimmed.startsWith("/")) {
			return pathToUri(normalizePath(trimmed)).toString();
		}
		const joined = joinPaths(rootPathForJoin, trimmed);
		return pathToUri(joined).toString();
	};

	const getDisplayPath = (path: string) => {
		const normalizedPath = normalizePath(
			path.startsWith("file://") ? uriToPath(path) : path
		);
		if (normalizedPath === rootPathForJoin) {
			return "";
		}
		if (normalizedPath.startsWith(`${rootPathForJoin}/`)) {
			return normalizedPath.slice(rootPathForJoin.length + 1);
		}
		return normalizedPath;
	};

	const openFile = async (path: string) => {
		const normalizedPath = toFileUri(path);
		if (!normalizedPath) {
			return false;
		}
		const content = await vfs.readFile(normalizedPath);
		if (content === null) {
			return false;
		}
		const uri = monaco.Uri.parse(normalizedPath);
		let model = monaco.editor.getModel(uri);
		if (!model) {
			model = monaco.editor.createModel(
				content,
				getLanguageFromPath(normalizedPath),
				uri
			);
		} else {
			model.setValue(content);
		}
		skipWrite = true;
		editor.setModel(model);
		skipWrite = false;
		activePath = normalizedPath;
		activePathListeners.forEach((listener) => listener(activePath));
		return true;
	};

	const parseFragment = (fragment: string) => {
		const trimmed = fragment.trim();
		if (!trimmed) {
			return null;
		}
		if (trimmed.includes("=")) {
			const params = new URLSearchParams(trimmed);
			const lineValue = params.get("line") ?? params.get("L");
			const columnValue =
				params.get("column") ?? params.get("col") ?? params.get("C");
			const lineNumber = lineValue ? Number(lineValue) : NaN;
			const column = columnValue ? Number(columnValue) : NaN;
			if (!Number.isNaN(lineNumber) && lineNumber > 0) {
				return {
					lineNumber,
					column: Number.isNaN(column) ? undefined : column
				};
			}
		}
		const match = trimmed.match(/^L?(\d+)(?:[,.:](\d+))?$/i);
		if (!match) {
			return null;
		}
		const lineNumber = Number(match[1]);
		const column = match[2] ? Number(match[2]) : undefined;
		if (Number.isNaN(lineNumber) || lineNumber <= 0) {
			return null;
		}
		return { lineNumber, column };
	};

	const openExternalLink = (uri: monaco.Uri) => {
		const scheme = uri.scheme.toLowerCase();
		if (scheme !== "http" && scheme !== "https") {
			return false;
		}
		if (typeof window === "undefined" || !window.open) {
			return false;
		}
		window.open(uri.toString(), "_blank", "noopener,noreferrer");
		return true;
	};

	const linkOpener = monaco.editor.registerLinkOpener({
		open: async (resource) => {
			const scheme = resource.scheme.toLowerCase();
			if (scheme === "http" || scheme === "https") {
				return openExternalLink(resource);
			}
			if (scheme !== "file") {
				return false;
			}
			const target = resource.with({ fragment: "" }).toString();
			const opened = await openFile(target);
			if (!opened) {
				return false;
			}
			const location = parseFragment(resource.fragment);
			if (location) {
				const position = {
					lineNumber: location.lineNumber,
					column: location.column ?? 1
				};
				editor.setPosition(position);
				editor.revealPositionInCenter(position);
				editor.focus();
			}
			return true;
		}
	});

	const changeListener = editor.onDidChangeModelContent(() => {
		if (skipWrite) {
			return;
		}
		if (!activePath) {
			return;
		}
		vfs.writeFile(activePath, editor.getValue());
	});

	return {
		toFileUri,
		getDisplayPath,
		getLanguageFromPath,
		getActivePath: () => activePath,
		setActivePath: (path: string | null) => {
			activePath = path;
			activePathListeners.forEach((listener) => listener(activePath));
		},
		onActivePathChange: (listener) => {
			activePathListeners.add(listener);
			return () => {
				activePathListeners.delete(listener);
			};
		},
		setRootPath: (nextRootPath: string) => {
			rootPath = normalizeRootUri(nextRootPath);
			rootPathForJoin = normalizePath(
				rootPath.startsWith("file://") ? uriToPath(rootPath) : rootPath
			);
		},
		openFile,
		dispose: () => {
			linkOpener.dispose();
			changeListener.dispose();
			activePathListeners.clear();
		}
	};
};
