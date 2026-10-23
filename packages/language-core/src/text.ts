export interface WordRange {
	word: string;
	start: number;
	end: number;
}

/**
 * 取 offset 处的单词。
 *
 * `charRegex` 给定时只用于**判断单个字符**是否属于词（会去掉 `g` 标志，
 * 避免 `lastIndex` 影响结果）；不给定时用默认字符类。
 */
export function findWordAtOffset(
	text: string,
	offset: number,
	charRegex?: RegExp
): WordRange | null {
	if (offset < 0 || offset > text.length) {
		return null;
	}
	const testChar = (ch: string) => {
		if (!charRegex) {
			return /[\p{L}\p{N}_]_?[\p{L}\p{N}_]*/u.test(ch);
		}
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
	return { word: text.slice(start, end), start, end };
}

export interface PatternRange {
	text: string;
	start: number;
	end: number;
	groups?: RegExpExecArray;
}

/**
 * 取 offset 处（或跨越 offset）的第一个正则匹配。
 *
 * 搜索窗口是 `[offset - maxRadius, offset + maxRadius]`，并在 `maxRadius + 2048`
 * 的范围内向前找最近的分隔符（空白或 `[ ( ; , >`）来收紧起点，
 * 目的是避免在超长行上把整行都塞进正则。
 */
export function findPatternAtOffset(
	text: string,
	offset: number,
	pattern: RegExp,
	maxRadius = 512
): PatternRange | null {
	if (offset < 0 || offset > text.length) {
		return null;
	}

	const cleanFlags = (pattern.flags || "").replace(/[gy]/g, "");
	const re = new RegExp(pattern.source, cleanFlags + "g");

	let startSearch = Math.max(0, offset - maxRadius);
	const lookBehindLimit = Math.max(0, offset - maxRadius - 2048);

	for (let i = offset - 1; i >= lookBehindLimit; i--) {
		const char = text[i];
		if (/[\s[(;,>]/.test(char!)) {
			startSearch = i + 1;
			break;
		}
	}

	const endSearch = Math.min(text.length, offset + maxRadius);
	const substr = text.slice(startSearch, endSearch);

	let m: RegExpExecArray | null;
	re.lastIndex = 0;

	while ((m = re.exec(substr)) !== null) {
		const matchStart = startSearch + m.index;
		const matchEnd = matchStart + m[0].length;

		if (offset >= matchStart && offset <= matchEnd) {
			return {
				text: m[0],
				start: matchStart,
				end: matchEnd,
				groups: m
			};
		}
	}

	return null;
}
