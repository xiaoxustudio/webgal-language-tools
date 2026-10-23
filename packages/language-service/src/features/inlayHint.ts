import type { ScriptIndex, WebGalScript } from "@webgal/language-core";

const KIND_TYPE = 1;

export interface InlayHintDescriptor {
	offset: number;
	label: string;
	kind: number;
	paddingLeft: boolean;
	paddingRight: boolean;
}

export interface InlayHintInput {
	script: WebGalScript;
	index: ScriptIndex;
	showHint: string;
}

const anchorOffset = (
	script: WebGalScript,
	line: number,
	span: { start: number; end: number },
	showHint: string
): number => {
	switch (showHint) {
		case "最前面":
			return script.lineStarts[line] ?? 0;
		case "变量名前":
			return span.start;
		case "最后面": {
			const lineStart = script.lineStarts[line] ?? 0;
			const lineText = script.text.split(/\r?\n/)[line] ?? "";
			return lineStart + lineText.length;
		}
		default:
			return span.end;
	}
};

/**
 * 配置由调用方按请求传入（`showHint` 来自 `Readonly<WebGalSettings>`），
 * 本模块不持有任何配置状态，也就不可能顺手去读「上一次」的配置。
 */
export const computeInlayHints = (
	input: InlayHintInput
): InlayHintDescriptor[] => {
	const { script, index, showHint } = input;
	if (showHint === "关闭") {
		return [];
	}

	const hints: InlayHintDescriptor[] = [];
	for (const symbols of index.variables.values()) {
		for (const symbol of symbols) {
			hints.push({
				offset: anchorOffset(
					script,
					symbol.line,
					symbol.span,
					showHint
				),
				label: `: ${symbol.inferredType}`,
				kind: KIND_TYPE,
				paddingLeft: showHint === "变量名后" || showHint === "最后面",
				paddingRight: showHint === "最前面" || showHint === "变量名前"
			});
		}
	}
	return hints;
};
