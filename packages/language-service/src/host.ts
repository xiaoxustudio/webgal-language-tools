import type { ResourceType } from "@webgal/language-core";

export interface WebGalSettings {
	maxNumberOfProblems: number;
	isShowWarning: boolean;
	isShowHint: "关闭" | "最前面" | "变量名前" | "变量名后" | "最后面";
	isShowImagePreview: boolean;
	isShowSemanticHighlighting: boolean;
}

export interface HostDirectoryEntry {
	name: string;
	isDirectory: boolean;
}

export interface HostPathStat {
	isFile: boolean;
	isDirectory: boolean;
}

export interface HostSceneFile {
	name: string;
	text: string;
	fullPath?: string;
}

export interface WebGalHost {
	fs: {
		currentDirectory(): Promise<string>;
		join(path: string): Promise<string>;
		stat(path: string): Promise<HostPathStat | undefined>;
		findFile(
			fromDirectory: string,
			name: string
		): Promise<string | undefined>;
		readDirectory(uri: string): Promise<HostDirectoryEntry[] | undefined>;
	};
	resources: {
		list(
			type: ResourceType,
			subDir?: string
		): Promise<HostDirectoryEntry[]>;
	};
	scenes: {
		list(): Promise<Record<string, HostSceneFile>>;
	};
}
