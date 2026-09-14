import { setFsAccessor } from "@webgal/language-core";
import type { IDefinetionMap } from "@webgal/language-core";
import type {
	Connection,
	FoldingRange,
	Position
} from "@volar/language-server";
import { Range } from "@volar/language-server";
import type { LanguageServiceContext } from "@volar/language-service";
import type { CodeInformation, IScriptSnapshot } from "@volar/language-core";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import type { WebgalDocumentLinkCandidate, WebgalVirtualCode } from "@/types";

export function bindCoreFileAccessorToClientVfs(connection: Connection) {
	const isWindows =
		typeof process !== "undefined" &&
		!!process.platform &&
		process.platform === "win32";
	const encoder = new TextEncoder();
	const decoder = new TextDecoder();

	setFsAccessor({
		isWindows,
		readFile: async (path: string): Promise<Uint8Array> => {
			const content = (await connection.sendRequest(
				"client/vfs/readFile",
				path
			)) as string | null;
			if (content === null) {
				throw new Error("File not found");
			}
			return encoder.encode(content);
		},
		writeFile: async (
			path: string,
			contents: Uint8Array
		): Promise<void> => {
			const content = decoder.decode(contents);
			await connection.sendRequest("client/vfs/writeFile", {
				path,
				content
			});
		}
	});
}

export const fullCodeInformation: CodeInformation = {
	completion: true,
	semantic: true,
	navigation: true,
	structure: true,
	format: true,
	verification: true
};

export const emptyDefinitionMap: IDefinetionMap = {
	label: {},
	setVar: {},
	choose: {},
	deps: []
};

export const getSnapshotText = (snapshot: IScriptSnapshot) =>
	snapshot.getText(0, snapshot.getLength());

export const buildLineStarts = (text: string) => {
	const result = [0];
	for (let i = 0; i < text.length; i++) {
		if (text.charCodeAt(i) === 10) {
			result.push(i + 1);
		}
	}
	return result;
};

export const getLineFromOffset = (lineStarts: number[], offset: number) => {
	let low = 0;
	let high = lineStarts.length - 1;
	while (low <= high) {
		const mid = (low + high) >> 1;
		const start = lineStarts[mid];
		const nextStart = lineStarts[mid + 1] ?? Number.POSITIVE_INFINITY;
		if (offset < start) {
			high = mid - 1;
		} else if (offset >= nextStart) {
			low = mid + 1;
		} else {
			return mid;
		}
	}
	return 0;
};

const getSourceUri = (
	context: LanguageServiceContext,
	document: TextDocument
) => {
	const uri = URI.parse(document.uri);
	const decoded = context.decodeEmbeddedDocumentUri?.(uri);
	return decoded ? decoded[0] : uri;
};

const getSourceVirtualCode = (
	context: LanguageServiceContext,
	document: TextDocument
) => {
	const sourceUri = getSourceUri(context, document);
	const script = context.language.scripts.get(sourceUri);
	const virtualCode = script?.generated?.root as
		| WebgalVirtualCode
		| undefined;
	return { script, virtualCode };
};

export const getWebgalDefinitionMap = (
	context: LanguageServiceContext,
	document: TextDocument
): IDefinetionMap => {
	const { virtualCode } = getSourceVirtualCode(context, document);
	return virtualCode?.webgalDefinitionMap ?? emptyDefinitionMap;
};

export const getWebgalDocumentLinkCandidates = (
	context: LanguageServiceContext,
	document: TextDocument
): WebgalDocumentLinkCandidate[] => {
	const { virtualCode } = getSourceVirtualCode(context, document);
	return virtualCode?.webgalDocumentLinkCandidates ?? [];
};

export const getWebgalFoldingRanges = (
	context: LanguageServiceContext,
	document: TextDocument
): FoldingRange[] => {
	const { virtualCode } = getSourceVirtualCode(context, document);
	return virtualCode?.webgalFoldingRanges ?? [];
};

export const getWebgalVirtualCodeLines = (
	context: LanguageServiceContext,
	document: TextDocument
): string[] => {
	const { virtualCode } = getSourceVirtualCode(context, document);
	if (virtualCode?.webgalLines) {
		return virtualCode.webgalLines;
	}
	return document.getText().split(/\r?\n/);
};

export const getWebgalLineCommandTypes = (
	context: LanguageServiceContext,
	document: TextDocument
): string[] => {
	const { virtualCode } = getSourceVirtualCode(context, document);
	if (virtualCode?.webgalLineCommandTypes) {
		return virtualCode.webgalLineCommandTypes;
	}
	return getWebgalVirtualCodeLines(context, document).map(getLineCommandType);
};

export const getLineCommandType = (line: string) => {
	return line.substring(
		0,
		line.indexOf(":") !== -1 ? line.indexOf(":") : line.indexOf(";")
	);
};

export const getWebgalSourceUriString = (
	context: LanguageServiceContext,
	document: TextDocument
): string => {
	return getSourceUri(context, document).toString();
};

export const getWebgalVirtualCodeText = (
	context: LanguageServiceContext,
	document: TextDocument
): string => {
	const uri = URI.parse(document.uri);
	const script = context.language.scripts.get(uri);
	const snapshot = script?.snapshot;
	if (snapshot) {
		return snapshot.getText(0, snapshot.getLength());
	}
	return document.getText();
};

/** 获取位置的指令单词 */
export function getWordAtPosition(
	doc: TextDocument,
	pos: Position,
	charRegex?: RegExp
): { word: string; start: number; end: number } | null {
	const text = doc.getText();
	const offset = doc.offsetAt(pos);
	if (offset < 0 || offset > text.length) {
		return null;
	}

	// 如果没有提供 charRegex，使用默认
	const testChar = (ch: string) => {
		if (!charRegex) {
			return /[\p{L}\p{N}_]_?[\p{L}\p{N}_]*/u.test(ch);
		}
		// 为避免全局标志的问题，使用新的无 g 的正则来测试单个字符
		const flags = (charRegex.flags || "").replace("g", "");
		const r = new RegExp(charRegex.source, flags);
		return r.test(ch);
	};

	let i = offset - 1;
	while (i >= 0 && testChar(text.charAt(i))) {
		i--;
	}
	const start = i + 1;

	let j = offset;
	while (j < text.length && testChar(text.charAt(j))) {
		j++;
	}
	const end = j;

	if (start >= end) {
		return null;
	}
	const word = text.slice(start, end);
	return { word, start, end };
}

export function getPatternAtPosition(
	doc: TextDocument,
	pos: Position,
	pattern: RegExp,
	maxRadius = 512
): {
	text: string;
	start: number;
	end: number;
	startPos: Position;
	endPos: Position;
	groups?: RegExpExecArray;
} | null {
	const text = doc.getText();
	const offset = doc.offsetAt(pos);
	if (offset < 0 || offset > text.length) {
		return null;
	}

	const cleanFlags = (pattern.flags || "").replace(/[gy]/g, "");
	const re = new RegExp(pattern.source, cleanFlags + "g");

	let startSearch = Math.max(0, offset - maxRadius);
	const lookBehindLimit = Math.max(0, offset - maxRadius - 2048);

	for (let i = offset - 1; i >= lookBehindLimit; i--) {
		const char = text[i];
		// 如果遇到，则认为这很可能是单词的边界
		if (/[\s[(;,>]/.test(char)) {
			startSearch = i + 1;
			break;
		}
	}

	const endSearch = Math.min(text.length, offset + maxRadius);
	const substr = text.slice(startSearch, endSearch);

	let m: RegExpExecArray | null;
	re.lastIndex = 0;

	while ((m = re.exec(substr)) !== null) {
		// 计算在整个文档中的绝对位置
		const matchStart = startSearch + m.index;
		const matchEnd = matchStart + m[0].length;

		// 检查光标是否在匹配范围内
		if (offset >= matchStart && offset <= matchEnd) {
			const startPos = doc.positionAt(matchStart);
			const endPos = doc.positionAt(matchEnd);

			return {
				text: m[0],
				start: matchStart,
				end: matchEnd,
				startPos: startPos,
				endPos: endPos,
				groups: m
			};
		}
	}

	return null;
}

/** Helper: 判断是否属于 路径字符 */
export function isPathChar(ch: string): boolean {
	return /[A-Za-z0-9_.\-/~]/.test(ch);
}

/** 从 position 找到当前 token 的 start offset（用于 replacement range） */
export function findTokenRange(
	doc: TextDocument,
	pos: Position
): { startOffset: number; endOffset: number; token: string } {
	const text = doc.getText();
	const offset = doc.offsetAt(pos);
	let i = offset - 1;
	while (i >= 0 && isPathChar(text.charAt(i))) {
		i--;
	}
	const start = i + 1;
	let j = offset;
	while (j < text.length && isPathChar(text.charAt(j))) {
		j++;
	}
	const end = j;
	const token = text.slice(start, end);
	return { startOffset: start, endOffset: end, token };
}

//  获取补全上下文
export function getStageCompletionContext(
	document: TextDocument,
	cursorPos: Position,
	match: { text: string; start: number }
): {
	replaceRange: Range;
	fullSegments: string[];
	querySegments: string[];
	prefix: string;
} {
	const cursorOffset = document.offsetAt(cursorPos);
	const relCursor = Math.max(
		0,
		Math.min(cursorOffset - match.start, match.text.length)
	);
	const rawBeforeCursor = match.text.slice(0, relCursor);
	const lastDotIndex = rawBeforeCursor.lastIndexOf(".");
	const replaceStartOffset =
		match.start + (lastDotIndex === -1 ? 0 : lastDotIndex + 1);
	const replaceRange = Range.create(
		document.positionAt(replaceStartOffset),
		cursorPos
	);

	const normalizedBeforeCursor = rawBeforeCursor.startsWith("$")
		? rawBeforeCursor.slice(1)
		: rawBeforeCursor;
	const rawSegments = normalizedBeforeCursor.split(".");
	const fullSegments = rawSegments.filter((part) => part);
	const hasTrailingDot = normalizedBeforeCursor.endsWith(".");
	const prefix = hasTrailingDot
		? ""
		: rawSegments[rawSegments.length - 1] || "";
	const querySegments = hasTrailingDot
		? fullSegments
		: fullSegments.slice(0, -1);

	return { replaceRange, fullSegments, querySegments, prefix };
}
