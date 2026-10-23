export interface DiagnosticItem {
	offset: number;
	length: number;
	/** 给人看的说明（诊断的 `message`） */
	message: string;
	/** 规则 id（诊断的 `code`），例如 `MISSING_ENDING_SEMICOLON` */
	code: string;
}

export interface RuleContext {
	script: import("../ast/types").WebGalScript;
	maxProblems: number;
}

export interface DiagnosticRule {
	id: string;
	label: string;
	validate(ctx: RuleContext): DiagnosticItem[];
}
