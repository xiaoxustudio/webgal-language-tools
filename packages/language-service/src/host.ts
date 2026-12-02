import type { ResourceType } from "@webgal/language-core";

export const IS_SHOW_HINT_MODES = [
	"关闭",
	"最前面",
	"变量名前",
	"变量名后",
	"最后面"
] as const;

export type IsShowHintMode = (typeof IS_SHOW_HINT_MODES)[number];

export interface WebGalSettings {
	maxNumberOfProblems: number;
	isShowWarning: boolean;
	isShowHint: IsShowHintMode;
	isShowImagePreview: boolean;
	isShowSemanticHighlighting: boolean;
}

export const DEFAULT_WEBGAL_SETTINGS: Readonly<WebGalSettings> = Object.freeze({
	maxNumberOfProblems: 500,
	isShowWarning: true,
	isShowHint: "变量名后",
	isShowImagePreview: true,
	isShowSemanticHighlighting: false
});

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
