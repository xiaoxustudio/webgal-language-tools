import jsBeautify from "js-beautify";
import { isContinuationLine } from "../lexer";
import { hasScriptInitializer } from "../variableCommands";

/** 参数前多余空格的收敛（`a.png   -next` → `a.png -next`） */
const extraSpaces = /(\s{2,}-\S+)/;

/**
 * 取行首指令名（到 `:` 或 `;` 为止）。
 *
 * 格式化器是按行处理的，不解析 AST；但「哪些指令的 `=` 右侧是表达式」
 * 这件事必须和解析器同源 —— 走 `VARIABLE_DECLARING_COMMANDS`，
 * 而不是自己再写一个 `startsWith("setVar")`（那还会误伤 `setVarX:`）。
 */
const commandOfLine = (line: string): string => {
	const colon = line.indexOf(":");
	const semicolon = line.indexOf(";");
	const end =
		colon === -1
			? semicolon
			: semicolon === -1
				? colon
				: Math.min(colon, semicolon);
	return (end === -1 ? line : line.slice(0, end)).trim();
};

export interface FormatConfig {
	indentSize: number;
	indentStyle: "space" | "tab";
	trailingSemicolon: boolean;
	keyValueSpace: boolean;
	normalizeWhitespace: boolean;
	keepWhitespaceBeginComment: boolean;
}

export const defaultConfig: FormatConfig = {
	indentSize: 2,
	indentStyle: "space",
	trailingSemicolon: true,
	keyValueSpace: true,
	normalizeWhitespace: true,
	keepWhitespaceBeginComment: true
};

/**
 * 多行语句（续行）由缩进表达，格式化器**不能**碰它们：
 * 去掉缩进或补分号都会改掉语句边界。
 */
const formatContinuationLine = (line: string): string =>
	line.replace(/[ \t]+$/, "");

export function formatText(
	text: string,
	config: FormatConfig = defaultConfig
): string {
	const lines = text.split("\n");
	return lines
		.map((line, index) => {
			const nextLine = lines[index + 1];
			const isContinuation = isContinuationLine(line);
			const startsMultiline =
				nextLine !== undefined && isContinuationLine(nextLine);
			if (isContinuation || startsMultiline) {
				return formatContinuationLine(line);
			}
			let current = line;
			if (config.normalizeWhitespace) {
				while (extraSpaces.test(current)) {
					current = current.replace(extraSpaces, (value) =>
						value.replace(/^[\s]+/, " ")
					);
				}
			}
			return formatLine(current, config);
		})
		.join("\n");
}

export function formatLine(
	line: string,
	config: FormatConfig = defaultConfig
): string {
	let processedLine = line;

	if (config.trailingSemicolon) {
		if (
			processedLine.length > 0 &&
			!processedLine.includes(";") &&
			processedLine !== "\r"
		) {
			const colonIndex = processedLine.indexOf(":");
			if (colonIndex !== -1) {
				const keyPart = processedLine.substring(0, colonIndex);
				const valuePart = processedLine.substring(colonIndex).trimEnd();
				processedLine = keyPart + valuePart + ";";
			} else {
				processedLine = processedLine.trimEnd() + ";";
			}
		}
	}

	if (processedLine.includes(":")) {
		const colonIndex = processedLine.indexOf(":");
		const key = processedLine.substring(0, colonIndex).trim();
		const value = processedLine.substring(colonIndex + 1).trim();
		if (config.keyValueSpace) {
			processedLine = `${key}: ${value}`;
		} else {
			processedLine = `${key}:${value}`;
		}
	}

	if (
		hasScriptInitializer(commandOfLine(processedLine)) &&
		processedLine.includes("=")
	) {
		const equalIndex = processedLine.indexOf("=");
		const leftPart = processedLine.substring(0, equalIndex);
		const rightPart = processedLine.substring(equalIndex + 1);

		// js-beautify 会把 JSON 对象拆成多行，直接把一条语句写坏；
		// 含对象字面量时保持原样。
		if (rightPart.includes("{")) {
			return processedLine;
		}

		const indentStr =
			config.indentStyle === "tab" ? "\t" : " ".repeat(config.indentSize);

		const options = {
			indent_size: config.indentSize,
			indent_char: indentStr,
			space_in_empty_paren: true
		};
		const beautifiedCode = jsBeautify(rightPart, options);

		processedLine = leftPart + "=" + beautifiedCode;
	}

	if (processedLine.startsWith(" ")) {
		processedLine = processedLine.trimStart();
	}

	if (config.keepWhitespaceBeginComment && processedLine.startsWith(";")) {
		processedLine = processedLine.replace(/^;+\s*/, "; ");
	}

	return processedLine;
}
