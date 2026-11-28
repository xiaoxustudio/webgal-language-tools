/**
 * 补全项的非 LSP 依赖镜像类型。
 *
 * core 不能依赖 `vscode-languageserver-types`（否则浏览器/零依赖出口会被牵连），
 * 而 core 的命令表 `provider.ts` 又需要产出补全项 —— 于是这里用结构化类型
 * 复刻 LSP 的那几个数值/字符串枚举。数值必须与 LSP 规范一致（见注释）。
 *
 * 这是**唯一**一份：service 的补全实现也从这里取 kind，不再自己写一份表。
 */
export const CompletionItemKind = {
	/** LSP `Function` = 3 */
	Function: 3,
	/** LSP `Variable` = 6 */
	Variable: 6,
	/** LSP `Keyword` = 14 */
	Keyword: 14,
	/** LSP `File` = 17 */
	File: 17,
	/** LSP `Folder` = 19 */
	Folder: 19,
	/** LSP `Constant` = 21 */
	Constant: 21
} as const;

export const InsertTextFormat = {
	Snippet: 2
} as const;

export const MarkupKind = {
	Markdown: "markdown"
} as const;

export interface MarkupContent {
	kind: "markdown" | "plaintext";
	value: string;
}

export interface CompletionItem {
	label: string;
	kind?: number;
	documentation?: string | MarkupContent;
	detail?: string;
	insertText?: string;
	insertTextFormat?: number;
	filterText?: string;
}
