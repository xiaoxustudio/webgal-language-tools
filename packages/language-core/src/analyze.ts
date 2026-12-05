import type { IDefinetionMap, IDepItem, IVChooseToken, IVToken } from "./types";
import type { Statement, WebGalScript, ValueNode } from "./ast/types";
import type { ScriptIndex } from "./binder/types";
import {
	buildScriptIndex,
	collectDocComment,
	emptyScriptIndex
} from "./binder";
import { offsetToPosition } from "./ast/position";
import { RESOURCE_FILE_EXTENSIONS } from "./schema/resources";

export interface DocumentLinkCandidate {
	line: number;
	start: number;
	end: number;
	text: string;
	command: string;
}

export interface FoldingRangeCandidate {
	startLine: number;
	endLine: number;
	collapsedText: string;
}

const RESOURCE_EXT = RESOURCE_FILE_EXTENSIONS.join("|");

const RESOURCE_EXT_PATTERN = new RegExp(
	String.raw`\\.|([A-Za-z0-9_$@\-+]+\.(?:${RESOURCE_EXT}))`,
	"g"
);

const RESOURCE_PATH_SEGMENT = String.raw`[^\\/:*?"<>|\s]+`;
const RESOURCE_NAME = new RegExp(
	String.raw`^(?:${RESOURCE_PATH_SEGMENT}[\\/])*${RESOURCE_PATH_SEGMENT}\.(?:${RESOURCE_EXT})$`,
	"i"
);
const looksLikeResource = (text: string) => RESOURCE_NAME.test(text);

const positionOf = (script: WebGalScript, offset: number) =>
	offsetToPosition(script.lineStarts, offset);

const toVarToken = (
	script: WebGalScript,
	statement: Statement,
	node: Extract<ValueNode, { kind: "varDef" }>
): IVToken => ({
	word: node.name,
	position: positionOf(script, node.nameSpan.start),
	input: statement.text,
	value: node.init ? node.init.text : undefined,
	desc: collectDocComment(script.nodes, script.nodes.indexOf(statement)),
	isGlobal: node.isGlobal,
	isGetUserInput: node.isGetUserInput
});

export const scriptToDefinitionMap = (
	script: WebGalScript,
	index: ScriptIndex = buildScriptIndex(script)
): IDefinetionMap => {
	const map: IDefinetionMap = {
		label: {},
		setVar: {},
		choose: {},
		deps: scriptToDeps(script, index)
	};

	for (const statement of script.statements) {
		const positional = statement.args.find(
			(arg) => arg.kind === "positional"
		);
		const value = positional?.value;
		if (!value) {
			continue;
		}
		if (value.kind === "varDef") {
			(map.setVar[value.name] ??= []).push(
				toVarToken(script, statement, value)
			);
		} else if (value.kind === "labelDef") {
			(map.label[value.name] ??= []).push({
				word: value.name,
				position: positionOf(script, value.span.start),
				input: statement.text,
				value: statement.text
			});
		} else if (value.kind === "options") {
			const token: IVChooseToken = {
				line: statement.line,
				options: value.items.map((item) => ({
					text: item.text,
					value: item.target.text
				}))
			};
			map.choose[statement.line] = token;
		}
	}

	return map;
};

/**
 * 场景依赖（出边）。
 *
 * 依赖直接从 `ScriptIndex.deps` 取 —— 依赖的识别规则只保留一份，
 * 与 `references`（引用表）天然同源，不会再出现「依赖说引用了、引用表里没有」的漂移。
 * `position` 指向**被引用的文件名**（指向命令起始处对多选项的 choose 是错的）。
 */
export const scriptToDeps = (
	script: WebGalScript,
	index: ScriptIndex = buildScriptIndex(script)
): IDepItem[] =>
	index.deps.map((dep) => ({
		fileName: dep.fileName,
		command: dep.command,
		position: positionOf(script, dep.span.start),
		line: dep.line
	}));

/**
 * 文档链接候选。
 *
 * 精确来源：resource / scene / animation 节点。
 * 模糊来源：其他文本中形如 `xxx.png` 且扩展名属于资源的片段（如
 * `setVar:bg=WebGalEnter.webp;` 也会产生链接）。
 */
export const scriptToDocumentLinks = (
	script: WebGalScript
): DocumentLinkCandidate[] => {
	const candidates: DocumentLinkCandidate[] = [];
	const seen = new Set<string>();
	const push = (candidate: DocumentLinkCandidate) => {
		const key = `${candidate.line}:${candidate.start}:${candidate.end}`;
		if (seen.has(key)) {
			return;
		}
		seen.add(key);
		candidates.push(candidate);
	};

	for (const statement of script.statements) {
		for (const arg of statement.args) {
			const value = arg.value;
			if (
				(value.kind === "resource" ||
					value.kind === "scene" ||
					value.kind === "animation") &&
				looksLikeResource(value.text)
			) {
				const start = positionOf(script, value.span.start);
				const end = positionOf(script, value.span.end);
				if (start.line === end.line) {
					push({
						line: start.line,
						start: start.character,
						end: end.character,
						text: value.text,
						command: statement.command
					});
				}
				continue;
			}
			const source = script.text.slice(value.span.start, value.span.end);
			RESOURCE_EXT_PATTERN.lastIndex = 0;
			let match: RegExpExecArray | null;
			while ((match = RESOURCE_EXT_PATTERN.exec(source))) {
				if (match[1] === undefined) {
					continue;
				}
				const matchStart = positionOf(
					script,
					value.span.start + match.index
				);
				const matchEnd = positionOf(
					script,
					value.span.start + match.index + match[1].length
				);
				if (matchStart.line !== matchEnd.line) {
					continue;
				}
				push({
					line: matchStart.line,
					start: matchStart.character,
					end: matchEnd.character,
					text: match[1],
					command: statement.command
				});
			}
		}
	}

	return candidates.sort((a, b) =>
		a.line === b.line ? a.start - b.start : a.line - b.line
	);
};

/**
 * 折叠区域：每个 `label:` 到下一个 `label:` / `end` 之前。
 */
export const scriptToFoldingRanges = (
	script: WebGalScript
): FoldingRangeCandidate[] => {
	const ranges: FoldingRangeCandidate[] = [];
	const statements = script.statements;
	const isLineEmpty = (line: number) => {
		const start = script.lineStarts[line];
		const end = script.lineStarts[line + 1] ?? script.text.length + 1;
		return (
			start === undefined ||
			script.text.slice(start, end - 1).trim() === ""
		);
	};

	for (let i = 0; i < statements.length; i++) {
		const statement = statements[i]!;
		if (statement.command !== "label") {
			continue;
		}
		let boundary = script.lineStarts.length;
		for (let j = i + 1; j < statements.length; j++) {
			const next = statements[j]!;
			if (next.command === "label" || next.command === "end") {
				boundary = next.line;
				break;
			}
		}
		let endLine = boundary - 1;
		while (endLine > statement.line && isLineEmpty(endLine)) {
			endLine--;
		}
		if (endLine <= statement.line) {
			continue;
		}
		const def = statement.args
			.map((arg) => arg.value)
			.find((value) => value.kind === "labelDef");
		const name =
			def && def.kind === "labelDef"
				? def.name.replace(/;/g, "").trim()
				: "";
		ranges.push({
			startLine: statement.line,
			endLine,
			collapsedText: name || "..."
		});
	}

	return ranges;
};

export interface ScriptAnalysis {
	script?: WebGalScript;
	index: ScriptIndex;
	definitionMap: IDefinetionMap;
	deps: IDepItem[];
	documentLinks: DocumentLinkCandidate[];
	foldingRanges: FoldingRangeCandidate[];
	lines: string[];
}

export const analyzeScript = (
	script: WebGalScript,
	index: ScriptIndex = buildScriptIndex(script)
): ScriptAnalysis => {
	const lines = script.text.split(/\r?\n/);
	return {
		script,
		index,
		definitionMap: scriptToDefinitionMap(script, index),
		deps: scriptToDeps(script, index),
		documentLinks: scriptToDocumentLinks(script),
		foldingRanges: scriptToFoldingRanges(script),
		lines
	};
};

/**
 * 空分析：用于 `webgal-config` 等非场景文件。
 *
 * 非 `webgal` 语言下所有派生数据都是空数组。
 */
export const emptyScriptAnalysis = (
	uri = "",
	languageId: WebGalScript["languageId"] = "webgal"
): ScriptAnalysis => ({
	index: emptyScriptIndex(uri, languageId),
	definitionMap: { label: {}, setVar: {}, choose: {}, deps: [] },
	deps: [],
	documentLinks: [],
	foldingRanges: [],
	lines: []
});
