import { ClientMethod, StandardClientRequest } from "@webgal/protocol";
import { toVfsPath, uriToPath } from "./vfs/utils";
import type {
	CreateWebgalClientHandlersOptions,
	LanguageClientLike,
	VirtualFileSystemChange,
	WebgalClientHandlers
} from "./vfs/types";

export function createWebgalClientHandlers(
	options: CreateWebgalClientHandlersOptions
): WebgalClientHandlers {
	const normalizeChange = (
		change: VirtualFileSystemChange
	): VirtualFileSystemChange => {
		if (change.type === "writeFile") {
			return {
				type: "writeFile",
				path: toVfsPath(change.path),
				content: change.content
			};
		}
		if (change.type === "deletePath") {
			return { type: "deletePath", path: toVfsPath(change.path) };
		}
		if (change.type === "mkdir") {
			return { type: "mkdir", path: toVfsPath(change.path) };
		}
		if (change.type === "rename") {
			return {
				type: "rename",
				from: toVfsPath(change.from),
				to: toVfsPath(change.to)
			};
		}
		return change;
	};
	const baseHandlers: WebgalClientHandlers = {
		[StandardClientRequest.documentLinkRefresh]: () => null,
		[ClientMethod.showTip]: options.showTip ?? (() => null),
		[ClientMethod.currentDirectory]: () => options.vfs.currentDirectory(),
		[ClientMethod.joinPath]: (args) => {
			const parts = Array.isArray(args) ? args : [args];
			return options.vfs.join(...parts.map(toVfsPath));
		},
		[ClientMethod.statPath]: (path) => options.vfs.stat(toVfsPath(path)),
		[ClientMethod.findFile]: ([startPath, targetName]) =>
			options.vfs.findFile(toVfsPath(startPath), targetName),
		[ClientMethod.readDirectory]: (uriString) =>
			options.vfs.readDirectory(uriToPath(uriString)),
		[ClientMethod.getAllTextWithScene]: () =>
			options.vfs.getAllTextWithScene(),
		[ClientMethod.getResourceDirectory]: (urls) =>
			options.vfs.getResourceDirectory(urls),
		[ClientMethod.vfsGetTree]: () => options.vfs.getTree(),
		[ClientMethod.vfsSetTree]: (tree) => options.vfs.setTree(tree),
		[ClientMethod.vfsReadFile]: (path) =>
			options.vfs.readFile(toVfsPath(path)),
		[ClientMethod.vfsWriteFile]: ({ path, content }) =>
			options.vfs.writeFile(toVfsPath(path), content),
		[ClientMethod.vfsDeletePath]: (path) =>
			options.vfs.deletePath(toVfsPath(path)),
		[ClientMethod.vfsMkdir]: (path) => options.vfs.mkdir(toVfsPath(path)),
		[ClientMethod.vfsRename]: ({ from, to }) =>
			options.vfs.rename(toVfsPath(from), toVfsPath(to)),
		[ClientMethod.vfsApplyChanges]: (changes) =>
			options.vfs.applyChanges(changes.map(normalizeChange))
	};
	return {
		...baseHandlers,
		...options.overrides
	};
}

export function registerWebgalClientHandlers(
	client: LanguageClientLike,
	handlers: Partial<WebgalClientHandlers>
) {
	for (const [method, handler] of Object.entries(handlers)) {
		client.onRequest(method, handler as never);
	}
}
