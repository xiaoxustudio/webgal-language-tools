export type MaybePromise<T> = T | Promise<T>;

export interface DirectoryEntry {
	name: string;
	isDirectory: boolean;
}

export interface PathStat {
	isFile: boolean;
	isDirectory: boolean;
}

export interface VirtualFileEntry {
	type: "file";
	content: string;
}

export interface VirtualDirectoryEntry {
	type: "dir";
	children: Record<string, VirtualEntry>;
}

export type VirtualEntry = VirtualFileEntry | VirtualDirectoryEntry;

export type VirtualFileSystemChange =
	| { type: "writeFile"; path: string; content: string }
	| { type: "deletePath"; path: string }
	| { type: "mkdir"; path: string }
	| { type: "rename"; from: string; to: string }
	| { type: "setTree"; tree: VirtualEntry };

export type SceneTextMap = Record<
	string,
	{ path: string; name: string; text: string; fullPath: string }
>;
