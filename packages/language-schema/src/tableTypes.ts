export const CompletionItemKind = {
	Function: 3,
	Variable: 6,
	Keyword: 14,
	File: 17,
	Folder: 19,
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
