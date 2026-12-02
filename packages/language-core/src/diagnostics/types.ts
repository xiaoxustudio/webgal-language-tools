export interface DiagnosticItem {
	offset: number;
	length: number;
	message: string;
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
