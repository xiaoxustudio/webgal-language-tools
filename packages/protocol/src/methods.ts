import type {
	DirectoryEntry,
	MaybePromise,
	PathStat,
	SceneTextMap,
	VirtualEntry,
	VirtualFileSystemChange
} from "./types";

const PREFIX = "client" as const;

const m = <N extends string>(name: N): `${typeof PREFIX}/${N}` =>
	`${PREFIX}/${name}`;

export const ClientMethod = {
	showTip: m("showTip"),
	currentDirectory: m("currentDirectory"),
	joinPath: m("FJoin"),
	statPath: m("FStat"),
	findFile: m("findFile"),
	readDirectory: m("readDirectory"),
	getAllTextWithScene: m("getAllTextWithScene"),
	getResourceDirectory: m("getResourceDirectory"),
	vfsGetTree: m("vfs/getTree"),
	vfsSetTree: m("vfs/setTree"),
	vfsReadFile: m("vfs/readFile"),
	vfsWriteFile: m("vfs/writeFile"),
	vfsDeletePath: m("vfs/deletePath"),
	vfsMkdir: m("vfs/mkdir"),
	vfsRename: m("vfs/rename"),
	vfsApplyChanges: m("vfs/applyChanges")
} as const;

export const StandardClientRequest = {
	documentLinkRefresh: "workspace/documentLink/refresh",
	diagnosticRefresh: "workspace/diagnostic/refresh",
	inlayHintRefresh: "workspace/inlayHint/refresh",
	semanticTokensRefresh: "workspace/semanticTokens/refresh"
} as const;

export const ServerNotification = {
	updateConfiguration: "webgal/updateConfiguration",
	vfsChanged: "webgal/vfsChanged",
	restartServer: "webgal/restartServer"
} as const;

export interface WebGalClientProtocol {
	[ClientMethod.showTip]: (message: string) => MaybePromise<unknown>;
	[ClientMethod.currentDirectory]: () => MaybePromise<string | null>;
	[ClientMethod.joinPath]: (
		args: string | string[]
	) => MaybePromise<string | null>;
	[ClientMethod.statPath]: (path: string) => MaybePromise<PathStat | null>;
	[ClientMethod.findFile]: (
		args: [string, string]
	) => MaybePromise<string | null>;
	[ClientMethod.readDirectory]: (
		uriString: string
	) => MaybePromise<DirectoryEntry[] | null>;
	[ClientMethod.getAllTextWithScene]: () => MaybePromise<SceneTextMap | null>;
	[ClientMethod.getResourceDirectory]: (
		urls: string[]
	) => MaybePromise<DirectoryEntry[] | null>;
	[ClientMethod.vfsGetTree]: () => MaybePromise<VirtualEntry>;
	[ClientMethod.vfsSetTree]: (tree: VirtualEntry) => MaybePromise<unknown>;
	[ClientMethod.vfsReadFile]: (path: string) => MaybePromise<string | null>;
	[ClientMethod.vfsWriteFile]: (args: {
		path: string;
		content: string;
	}) => MaybePromise<unknown>;
	[ClientMethod.vfsDeletePath]: (path: string) => MaybePromise<unknown>;
	[ClientMethod.vfsMkdir]: (path: string) => MaybePromise<unknown>;
	[ClientMethod.vfsRename]: (args: {
		from: string;
		to: string;
	}) => MaybePromise<unknown>;
	[ClientMethod.vfsApplyChanges]: (
		changes: VirtualFileSystemChange[]
	) => MaybePromise<unknown>;
}

export type ClientMethodName = keyof WebGalClientProtocol;

export interface WebGalStandardClientProtocol {
	[StandardClientRequest.documentLinkRefresh]: () => MaybePromise<unknown>;
}

export type WebGalIncomingRequestHandlers = WebGalClientProtocol &
	WebGalStandardClientProtocol;

export const CLIENT_METHOD_COUNT = Object.keys(ClientMethod).length;
