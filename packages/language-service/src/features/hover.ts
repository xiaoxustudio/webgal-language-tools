import {
	argsMap,
	buildLineStarts,
	findPatternAtOffset,
	findWordAtOffset,
	resolveState,
	isGameConfigUri,
	locateValueAtOffset,
	offsetToPosition,
	WebGALCommandPrefix,
	WebGALConfigMap,
	WebGALKeywords
} from "@webgal/language-core";
import type {
	CommandNameSpecial,
	DocumentLinkCandidate,
	IArgs,
	ScriptIndex,
	Span,
	WebGalScript
} from "@webgal/language-core";
import type { WebGalHost, WebGalSettings } from "../host";
import { isImageFile, resolveResourceFile } from "./documentLinks";

export type HoverResult =
	| { kind: "markdown"; markdown: string; span?: Span }
	| { kind: "image-preview"; path: string; span: Span };

export interface HoverInput {
	text: string;
	script?: WebGalScript;
	index?: ScriptIndex;
	offset: number;
	commandType: string;
	uri: string;
	sourceUri: string;
	candidates?: readonly DocumentLinkCandidate[];
	host: WebGalHost;
	config: Readonly<WebGalSettings>;
}

const STATE_PATH_PATTERN = /\$(stage|userData)((?:\.[\w-]+)+|\b)/;
const FLAG_PATTERN = /(?<=-)[\w]+/;

const argMarkdown = (argsData: IArgs): string => {
	const documentation = argsData.documentation;
	return [
		`### ${argsData.label}`,
		typeof documentation === "string" ? documentation : documentation.value
	].join("\n\n");
};

export const computeHover = async (
	input: HoverInput
): Promise<HoverResult | undefined> => {
	const { text, script, index, offset, commandType, uri, sourceUri } = input;
	const lineStarts = script?.lineStarts ?? buildLineStarts(text);

	if (input.config.isShowImagePreview) {
		const position = offsetToPosition(lineStarts, offset);
		const candidate = input.candidates?.find(
			(item) =>
				item.line === position.line &&
				position.character >= item.start &&
				position.character <= item.end
		);
		if (candidate && isImageFile(candidate.text)) {
			const resolvedPath = await resolveResourceFile({
				candidate,
				currentDirectory: await input.host.fs.currentDirectory(),
				isConfig: isGameConfigUri(uri),
				host: input.host
			});
			if (resolvedPath && isImageFile(resolvedPath)) {
				const lineStart = lineStarts[candidate.line] ?? 0;
				return {
					kind: "image-preview",
					path: resolvedPath,
					span: {
						start: lineStart + candidate.start,
						end: lineStart + candidate.end
					}
				};
			}
		}
	}

	const located = script ? locateValueAtOffset(script, offset) : undefined;
	const flagArgument = located?.argument;
	const inFlagName =
		flagArgument?.kind === "flag" &&
		flagArgument.nameSpan !== undefined &&
		offset >= flagArgument.nameSpan.start &&
		offset <= flagArgument.nameSpan.end;
	if (inFlagName && flagArgument) {
		const label = flagArgument.name ?? "";
		const commandArgs =
			WebGALKeywords[commandType as CommandNameSpecial]?.args;
		const argsData =
			commandArgs?.find((item) => item.label === label) ??
			Object.values(argsMap).find((item) => item.label === label);
		if (argsData) {
			return {
				kind: "markdown",
				markdown: argMarkdown(argsData),
				span: located!.value.span
			};
		}
	}

	const flagMatch = findPatternAtOffset(text, offset, FLAG_PATTERN);
	if (flagMatch) {
		const commandArgs =
			WebGALKeywords[commandType as CommandNameSpecial]?.args;
		const argsData =
			commandArgs?.find((item) => item.label === flagMatch.text) ??
			Object.values(argsMap).find(
				(item) => item.label === flagMatch.text
			);
		if (argsData) {
			return {
				kind: "markdown",
				markdown: argMarkdown(argsData),
				span: { start: flagMatch.start, end: flagMatch.end }
			};
		}
	}

	const stateMatch = findPatternAtOffset(text, offset, STATE_PATH_PATTERN);
	if (stateMatch) {
		const resolved = resolveState(stateMatch.text.slice(1).split("."));
		if (resolved) {
			const { node, children } = resolved;
			const description =
				[
					node.description,
					node.type?.description,
					node.__WG$description
				].find(
					(value): value is string =>
						typeof value === "string" && value.trim().length > 0
				) ?? "";
			const parts = [`### ${stateMatch.text}`];
			const typeText = children ? "" : (node.type?.key ?? "");
			if (typeText) {
				parts.push(`\`${typeText}\``);
			}
			if (description) {
				parts.push(description);
			}
			if (children) {
				const keys = Object.keys(children).filter(
					(key) => !key.startsWith("__WG$")
				);
				if (keys.length > 0) {
					parts.push(
						keys.length <= 8
							? `子项：${keys.join("、")}`
							: `共 ${keys.length} 个子项`
					);
				}
			}
			return {
				kind: "markdown",
				markdown: parts.join("\n\n"),
				span: { start: stateMatch.start, end: stateMatch.end }
			};
		}
	}

	const findWord = findWordAtOffset(text, offset);
	if (!findWord) {
		return undefined;
	}

	if (sourceUri.endsWith("/game/config.txt")) {
		const entry = WebGALConfigMap[findWord.word];
		if (entry) {
			return {
				kind: "markdown",
				markdown: [`**${findWord.word}**`, `\n${entry.desc}`].join("\n")
			};
		}
		return undefined;
	}

	const commandEntry = WebGALKeywords[commandType as CommandNameSpecial];
	if (commandEntry && findWord.word === commandType) {
		return {
			kind: "markdown",
			markdown: [
				`### ${commandType}`,
				(commandEntry.documentation as string)?.replace(/\t+/g, "") ||
					commandEntry.desc,
				`${WebGALCommandPrefix}${commandType}`
			].join("\n\n")
		};
	}

	const definitions = index?.variables.get(findWord.word);
	if (definitions && definitions.length > 0) {
		const symbol = definitions[definitions.length - 1]!;
		const hoverContent = [`### ${findWord.word}`];
		if (symbol.doc && symbol.doc.length > 0) {
			hoverContent.push("<hr>");
			hoverContent.push(symbol.doc);
		}
		hoverContent.push("<hr>");
		const { line, character } = offsetToPosition(
			lineStarts,
			symbol.span.start
		);
		hoverContent.push(`Position: ${line + 1},${character + 1}`);
		hoverContent.push("```webgal");
		hoverContent.push(
			`${symbol.statementText.replace(/\t\r\n/g, "")}\n\n\`\`\``
		);
		return { kind: "markdown", markdown: hoverContent.join("\n\n") };
	}

	return undefined;
};
