import type { FileSystem } from "@volar/language-service";
import type { URI } from "vscode-uri";
import type {
	DirectoryEntry,
	SceneTextMap,
	VirtualEntry,
	VirtualFileSystemChange,
	WebGalIncomingRequestHandlers
} from "@webgal/protocol";

export type {
	DirectoryEntry,
	MaybePromise,
	PathStat,
	SceneTextMap,
	VirtualDirectoryEntry,
	VirtualEntry,
	VirtualFileEntry,
	VirtualFileSystemChange
} from "@webgal/protocol";

export type VirtualFileSystemChangeListener = (
	changes: VirtualFileSystemChange[]
) => void;

export type VirtualFileSystem = {
	root: string;
	currentDirectory: () => string | null;
	join: (...parts: string[]) => string;
	stat: (
		path: string
	) => Promise<{ isFile: boolean; isDirectory: boolean } | null>;
	readDirectory: (path: string) => Promise<DirectoryEntry[] | null>;
	readFile: (path: string) => Promise<string | null>;
	findFile: (startPath: string, targetName: string) => Promise<string | null>;
	getResourceDirectory: (urls: string[]) => Promise<DirectoryEntry[] | null>;
	getAllTextWithScene: () => Promise<SceneTextMap | null>;
	getTree: () => VirtualEntry;
	setTree: (tree: VirtualEntry) => void;
	writeFile: (path: string, content: string) => Promise<void>;
	deletePath: (path: string) => Promise<void>;
	mkdir: (path: string) => Promise<void>;
	rename: (from: string, to: string) => Promise<void>;
	applyChanges: (changes: VirtualFileSystemChange[]) => Promise<void>;
	onDidChange: (listener: VirtualFileSystemChangeListener) => () => void;
};

export type WebgalClientHandlers = WebGalIncomingRequestHandlers;

export type LanguageClientLike = {
	onRequest: (
		method: string,
		handler: (...args: unknown[]) => unknown
	) => void;
};

export type CreateWebgalClientHandlersOptions = {
	vfs: VirtualFileSystem;
	showTip?: (message: string) => unknown;
	overrides?: Partial<WebgalClientHandlers>;
};

export interface VolarWritableFileSystem extends FileSystem {
	writeFile(uri: URI, content: string): Promise<void>;
	mkdir(uri: URI): Promise<void>;
	delete(uri: URI): Promise<void>;
	rename(oldUri: URI, newUri: URI): Promise<void>;
	getTree(): VirtualEntry;
	setTree(tree: VirtualEntry): void;
	onDidChange(listener: VirtualFileSystemChangeListener): () => void;
	root: string;
}
