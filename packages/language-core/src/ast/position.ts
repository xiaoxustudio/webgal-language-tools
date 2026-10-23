import type { Span, TextPosition } from "./types";

/**
 * 计算每行起始字符偏移。
 *
 * 只认 `\n`：WebGAL 脚本在读取时通常已归一化为 `\n`，
 * 且 legacy 实现（`text.split(/\r?\n/)`）对 `\r` 的处理也不一致，这里统一。
 */
export const buildLineStarts = (text: string): number[] => {
	const starts = [0];
	for (let i = 0; i < text.length; i++) {
		if (text.charCodeAt(i) === 10) {
			starts.push(i + 1);
		}
	}
	return starts;
};

/** 二分查找 offset 所属行号 */
export const getLineFromOffset = (
	lineStarts: readonly number[],
	offset: number
): number => {
	let low = 0;
	let high = lineStarts.length - 1;
	while (low <= high) {
		const mid = (low + high) >> 1;
		const start = lineStarts[mid]!;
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

/** offset → {line, character}；只读换算，接受只读行首表（调用方常持有 readonly 视图） */
export const offsetToPosition = (
	lineStarts: readonly number[],
	offset: number
): TextPosition => {
	const line = getLineFromOffset(lineStarts, offset);
	return { line, character: offset - (lineStarts[line] ?? 0) };
};

/** {line, character} → offset */
export const positionToOffset = (
	lineStarts: number[],
	position: TextPosition
): number => {
	const lineStart = lineStarts[position.line];
	if (lineStart === undefined) {
		return lineStarts[lineStarts.length - 1] ?? 0;
	}
	return lineStart + position.character;
};

/** span → {start: TextPosition, end: TextPosition} */
export const spanToPositions = (
	lineStarts: number[],
	span: Span
): { start: TextPosition; end: TextPosition } => ({
	start: offsetToPosition(lineStarts, span.start),
	end: offsetToPosition(lineStarts, span.end)
});

export const spanOf = (start: number, end: number): Span => ({ start, end });
