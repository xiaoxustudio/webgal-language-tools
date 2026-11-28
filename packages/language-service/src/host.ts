import type { ResourceType } from "@webgal/language-core";

/**
 * 「变量类型镶嵌提示」的 5 种档位。
 *
 * 这是**唯一**一份定义：VSCode 扩展 `package.json` 里的枚举值、
 * 服务端默认值、客户端回退值都必须与它一致 —— 由仓库根目录的
 * `tests/settingsContract.test.ts` 强制比对。
 */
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

/**
 * 全仓库唯一的默认值来源。
 *
 * 服务端（无客户端配置时）、VSCode 客户端（读不到配置时）都从这里取，
 * 扩展 `package.json` 的 `contributes.configuration.default` 也由契约测试
 * 与它比对，避免出现「UI 显示 500、服务端按 1000 截断」这种分裂。
 */
export const DEFAULT_WEBGAL_SETTINGS: Readonly<WebGalSettings> = Object.freeze({
	maxNumberOfProblems: 500,
	isShowWarning: true,
	isShowHint: "变量名后",
	isShowImagePreview: true,
	isShowSemanticHighlighting: false
});

/**
 * 宿主 I/O 契约。
 *
 * `Host*` 这组类型与 `@webgal/protocol` 的 `DirectoryEntry` / `PathStat`
 * 形状相同，但**故意不共用**：service 是纯语言层，不应该认识「wire 契约」
 * （否则 service 就得依赖 protocol，层次会串）。这里改结构属于语义变更，
 * 改 protocol 则会影响线上方法名 —— 两者同步纯属巧合。
 */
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
