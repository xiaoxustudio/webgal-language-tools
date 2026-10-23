import {
	getTypeDirectory,
	isGameConfigUri,
	type DocumentLinkCandidate
} from "@webgal/language-core";
import type { WebGalHost } from "../host";

const IMAGE_EXTENSIONS = /\.(png|jpg|jpeg|gif|bmp|webp|svg)$/i;

/** 判断文件路径是否为图片 */
export const isImageFile = (path: string): boolean =>
	IMAGE_EXTENSIONS.test(path);

/**
 * 构建图片预览 Markdown。
 *
 * `fileUri` 是宿主侧的 URI 形式（`vscode` 的图片预览靠它取内容），
 * `filePath` 是给人看的真实路径。
 */
export const buildImagePreviewMarkdown = (
	fileUri: string,
	filePath: string
): string => `![Preview](${fileUri}|height=200)\n\n${filePath}`;

/**
 * 把一个「命令 + 文件名」候选解析成宿主侧的绝对路径。
 *
 * 返回 `undefined` 表示「宿主里确实没有这个文件」—— 不生成链接，也不报错
 * （脚本里写着未来才会加的资源是常态）。
 */
export const resolveResourceFile = async (input: {
	candidate: Pick<DocumentLinkCandidate, "command" | "text">;
	currentDirectory: string;
	isConfig: boolean;
	host: WebGalHost;
}): Promise<string | undefined> => {
	const { candidate, currentDirectory, isConfig, host } = input;
	const directory = getTypeDirectory(candidate.command, candidate.text);
	const base = isConfig
		? `${currentDirectory}/`
		: `${currentDirectory}/${directory}`;
	const targetPath = await host.fs.join(base);
	const defaultPath = await host.fs.join(`${targetPath}/${candidate.text}`);

	let stat = await host.fs.stat(defaultPath);
	if (stat) {
		return defaultPath;
	}
	const found = await host.fs.findFile(currentDirectory, candidate.text);
	if (!found) {
		return undefined;
	}
	stat = await host.fs.stat(found);
	return stat ? found : undefined;
};

export interface ResolvedDocumentLink {
	line: number;
	start: number;
	end: number;
	path: string;
	tooltip: string;
}

export interface ResolveDocumentLinksInput {
	uri: string;
	candidates: readonly DocumentLinkCandidate[];
	host: WebGalHost;
}

/**
 * 批量解析文档链接候选。
 *
 * 命中不了的候选直接跳过；`currentDirectory` 只取一次，
 * 不用每个候选都问宿主一遍。
 */
export const resolveDocumentLinks = async (
	input: ResolveDocumentLinksInput
): Promise<ResolvedDocumentLink[]> => {
	const { uri, candidates, host } = input;
	if (candidates.length === 0) {
		return [];
	}
	const currentDirectory = await host.fs.currentDirectory();
	const isConfig = isGameConfigUri(uri);
	const links: ResolvedDocumentLink[] = [];
	for (const candidate of candidates) {
		const path = await resolveResourceFile({
			candidate,
			currentDirectory,
			isConfig,
			host
		});
		if (!path) {
			continue;
		}
		links.push({
			line: candidate.line,
			start: candidate.start,
			end: candidate.end,
			path,
			tooltip: path
		});
	}
	return links;
};
