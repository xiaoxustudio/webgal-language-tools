import {
	buildLineStarts,
	COMMAND_RESOURCE_TYPE,
	findPatternAtOffset,
	findWordAtOffset,
	getState,
	globalArgs,
	isKnownCommand,
	locateStatementAtOffset,
	offsetToPosition,
	stripStateMeta,
	WebGALConfigCompletionMap,
	WebGALKeywords,
	WebgGALKeywordsCompletionMap
} from "@webgal/language-core";
import type {
	CommandNameSpecial,
	ResourceType,
	ScriptIndex,
	Span,
	StateMap,
	WebGalScript
} from "@webgal/language-core";
import type { WebGalHost } from "../host";

const KIND = {
	Function: 3,
	Variable: 6,
	File: 17,
	Folder: 19,
	Constant: 21
} as const;

export interface CompletionDescriptor {
	label: string;
	kind?: number;
	documentation?: string | MarkupLike;
	detail?: string;
	filterText?: string;
	insertText?: string;
	insertTextFormat?: number;
	replaceSpan?: Span;
}

export interface MarkupLike {
	kind: "markdown" | "plaintext";
	value: string;
}

export interface CompletionInput {
	text: string;
	script?: WebGalScript;
	index?: ScriptIndex;
	offset: number;
	uri: string;
	enableResourceCompletion: boolean;
	host: WebGalHost;
}

const isPathChar = (ch: string): boolean => /[A-Za-z0-9_.\-/~]/.test(ch);

const findPathToken = (
	text: string,
	offset: number
): { token: string; start: number; end: number } => {
	let i = offset - 1;
	while (i >= 0 && isPathChar(text.charAt(i))) {
		i--;
	}
	const start = i + 1;
	let j = offset;
	while (j < text.length && isPathChar(text.charAt(j))) {
		j++;
	}
	return { token: text.slice(start, j), start, end: j };
};

const lineAt = (
	text: string,
	lineStarts: readonly number[],
	offset: number
): { text: string; start: number; character: number } => {
	const { line, character } = offsetToPosition(lineStarts, offset);
	const start = lineStarts[line] ?? 0;
	const end = lineStarts[line + 1] ?? text.length + 1;
	return {
		text: text.slice(start, end - 1).replace(/\r$/, ""),
		start,
		character
	};
};

const stageContext = (
	cursorOffset: number,
	match: { text: string; start: number }
) => {
	const relCursor = Math.max(
		0,
		Math.min(cursorOffset - match.start, match.text.length)
	);
	const rawBeforeCursor = match.text.slice(0, relCursor);
	const lastDotIndex = rawBeforeCursor.lastIndexOf(".");
	const replaceStart =
		match.start + (lastDotIndex === -1 ? 0 : lastDotIndex + 1);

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

	return { replaceStart, fullSegments, querySegments, prefix };
};

const isMemberNode = (node: object): boolean =>
	typeof (node as StateMap).key === "string" &&
	typeof (node as StateMap).description === "string";

const pathPrefixOf = (line: string): string =>
	line.match("(?<=:\\s*)\\S.*/")?.[0] ?? "";

const choosePathOf = (line: string): string | null => {
	const tail = line.match("(?<=:\\s*)[^:|\\|]*$");
	if (!tail) {
		return null;
	}
	return tail[0].match(".*/")?.[0] ?? "";
};

const animationArgInputOf = (line: string): string | null =>
	line.match(/(?:^|\s)-(?:enter|exit)=([^\s;]*)$/)?.[1] ?? null;

export const computeCompletionItems = async (
	input: CompletionInput
): Promise<CompletionDescriptor[]> => {
	const { text, script, index, offset, uri, host } = input;
	const lineStarts = script?.lineStarts ?? buildLineStarts(text);
	const line = lineAt(text, lineStarts, offset);
	const { token } = findPathToken(text, offset);

	if (uri.endsWith("/game/config.txt")) {
		const items: CompletionDescriptor[] = [];
		for (const key in WebGALConfigCompletionMap) {
			const keyData = WebGALConfigCompletionMap[key]!;
			if (key.toLowerCase().includes(token.toLowerCase())) {
				items.push(fromTableItem(keyData, key));
			}
		}
		return items;
	}

	const stateMatch = findPatternAtOffset(
		text,
		offset,
		/\$(stage|userData)(?:\.[\w-]*)*/
	);
	if (stateMatch) {
		return stateCompletionItems(stateMatch, offset);
	}

	const wordMeta = findWordAtOffset(text, line.start);
	if (token.startsWith("-") && wordMeta) {
		const keyData = WebGALKeywords[wordMeta.word as CommandNameSpecial];
		// 无文档的历史命令（if / chooseLabel / setFilter）没有参数表，
		// 不能退回 say 的参数——那会让用户以为这些参数可用。
		const commandArgs = keyData
			? keyData.args
			: isKnownCommand(wordMeta.word)
				? []
				: WebGALKeywords["say"].args;
		const data: CompletionDescriptor[] = [
			...commandArgs,
			...globalArgs
		].map((arg) => ({
			label: arg.label,
			kind: KIND.Constant,
			documentation: arg.documentation,
			detail: arg.detail
		}));
		return data.filter(
			(item, position) =>
				position ===
				data.findIndex((other) => other.label === item.label)
		);
	}

	const commandType =
		(script
			? locateStatementAtOffset(script, offset)?.command
			: undefined) ?? "";
	const isResourceCommand = Object.keys(COMMAND_RESOURCE_TYPE).includes(
		commandType
	);
	const animationCommandTypes = new Set<string>([
		WebGALKeywords.changeBg.label!,
		WebGALKeywords.changeFigure.label!,
		WebGALKeywords.setTransition.label!
	]);
	const isAnimationArgCompletion =
		/\s-(enter|exit)=[^\s;]*$/.test(line.text) &&
		animationCommandTypes.has(commandType);

	if (isResourceCommand || isAnimationArgCompletion) {
		const items: CompletionDescriptor[] = [];
		let hasResourceResults = false;
		if (input.enableResourceCompletion) {
			let resourceBaseDir: ResourceType | undefined;
			let subDir = "";
			let filterPrefix: string | null = null;
			let isAnimationSuggestion = false;

			if (isAnimationArgCompletion) {
				const argInput = animationArgInputOf(line.text);
				if (argInput !== null) {
					resourceBaseDir = "animation";
					isAnimationSuggestion = true;
					const lastSlashIndex = argInput.lastIndexOf("/");
					subDir =
						lastSlashIndex >= 0
							? argInput.slice(0, lastSlashIndex + 1)
							: "";
					filterPrefix =
						lastSlashIndex >= 0
							? argInput.slice(lastSlashIndex + 1)
							: argInput;
				}
			} else {
				resourceBaseDir =
					COMMAND_RESOURCE_TYPE[commandType as CommandNameSpecial];
				if (commandType === WebGALKeywords.choose.label) {
					subDir = choosePathOf(line.text) ?? "";
				} else {
					subDir = pathPrefixOf(line.text);
				}
				if (token && !token.startsWith("-")) {
					const lastSlash = token.lastIndexOf("/");
					filterPrefix =
						lastSlash >= 0 ? token.slice(lastSlash + 1) : token;
				}
			}

			if (resourceBaseDir) {
				const dirs = await host.resources.list(
					resourceBaseDir,
					subDir || undefined
				);
				const visibleDirs = dirs.filter(
					(dir) => !dir.name.startsWith(".")
				);
				if (isAnimationSuggestion) {
					const filtered = visibleDirs
						.filter((file) => file.name !== "animationTable.json")
						.filter((file) =>
							filterPrefix
								? file.name.startsWith(filterPrefix)
								: true
						);
					for (const file of filtered) {
						if (file.isDirectory) {
							const dirName = `${file.name}/`;
							items.push({
								label: dirName,
								insertText: dirName,
								kind: KIND.Folder
							});
						} else {
							const insertName = file.name.endsWith(".json")
								? file.name.slice(0, -5)
								: file.name;
							items.push({
								label: insertName,
								insertText: insertName,
								kind: KIND.File
							});
						}
					}
				} else {
					const filtered = filterPrefix
						? visibleDirs.filter((entry) =>
								entry.name
									.toLowerCase()
									.startsWith(filterPrefix.toLowerCase())
							)
						: visibleDirs;
					for (const entry of filtered) {
						items.push({
							label: entry.name,
							insertText: entry.name,
							kind: entry.isDirectory ? KIND.Folder : KIND.File
						});
					}
				}
				hasResourceResults = items.length > 0;
			}
		}
		if (hasResourceResults) {
			return items;
		}
	}

	const items: CompletionDescriptor[] = [];

	if (token) {
		for (const [name, symbols] of index?.variables ?? []) {
			if (!name.includes(token)) {
				continue;
			}
			items.push({
				label: name,
				kind: KIND.Variable,
				documentation: symbols[symbols.length - 1]?.doc
			});
		}
	}

	const textBeforeCursor = line.text.slice(0, line.character);
	if (/^[A-Za-z]\w*$/.test(textBeforeCursor)) {
		for (const item of WebgGALKeywordsCompletionMap) {
			items.push(fromTableItem(item, item.label ?? ""));
		}
	}

	items.push({ label: "$stage", kind: KIND.Variable });
	items.push({ label: "$userData", kind: KIND.Variable });
	return items;
};

const isLeafValue = (node: object): boolean =>
	"key" in node && "description" in node && "type" in node && "value" in node;

const stateCompletionItems = (
	match: { text: string; start: number; end: number },
	offset: number
): CompletionDescriptor[] => {
	const items: CompletionDescriptor[] = [];
	const { replaceStart, fullSegments, querySegments, prefix } = stageContext(
		offset,
		match
	);
	const sendPath = querySegments.length ? querySegments : fullSegments;
	const foundState = getState(sendPath);
	if (!foundState) {
		return items;
	}
	const info = stripStateMeta(foundState) as unknown as Record<
		string,
		unknown
	>;
	if (isLeafValue(info)) {
		return items;
	}
	const push = (label: string, description: string) => {
		items.push({
			label,
			kind: KIND.Constant,
			documentation: description,
			filterText: label,
			replaceSpan: { start: replaceStart, end: offset }
		});
	};
	if (isMemberNode(info)) {
		const member = info as unknown as StateMap;
		if (prefix && !member.key.includes(prefix)) {
			return items;
		}
		push(member.key, member.description);
		return items;
	}
	for (const key in info) {
		if (prefix && !key.includes(prefix)) {
			continue;
		}
		push(key, (info[key] as StateMap).description);
	}
	return items;
};

const fromTableItem = (
	item: {
		label?: string;
		kind?: number;
		documentation?: string | MarkupLike;
		detail?: string;
		insertText?: string;
		insertTextFormat?: number;
	},
	fallbackLabel: string
): CompletionDescriptor => ({
	label: item.label ?? fallbackLabel,
	kind: item.kind,
	documentation: item.documentation,
	detail: item.detail,
	insertText: item.insertText,
	insertTextFormat: item.insertTextFormat
});
