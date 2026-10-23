import {
	source as coreSource,
	validateText,
	type SemanticDiagnostic,
	type SemanticDiagnosticSeverity,
	type WebGalProject
} from "@webgal/language-core";
import type { Span } from "@webgal/language-core";
import type { WebGalSettings } from "../host";

export type DiagnosticSeverityName = "error" | "warning" | "info" | "hint";

export interface DiagnosticDescriptor {
	span: Span;
	severity: DiagnosticSeverityName;
	message: string;
	code?: string;
	source: string;
	related?: string;
}

const LINT_SOURCE = `${coreSource} Lint`;
const SEMANTIC_SOURCE = `${coreSource} Semantic`;

const SEVERITY: Record<SemanticDiagnosticSeverity, DiagnosticSeverityName> = {
	error: "error",
	warning: "warning",
	hint: "hint"
};

const passesSettings = (
	items: SemanticDiagnostic[],
	isShowWarning: boolean,
	isShowHint: boolean
): SemanticDiagnostic[] =>
	items.filter((item) => {
		if (item.severity === "error") {
			return true;
		}
		if (item.severity === "warning") {
			return isShowWarning;
		}
		return isShowHint;
	});

export interface DiagnosticsInput {
	text: string;
	uri: string;
	project: WebGalProject;
	config: Readonly<WebGalSettings>;
}

export const computeDiagnostics = (
	input: DiagnosticsInput
): DiagnosticDescriptor[] => {
	const { text, uri, project, config } = input;
	const descriptors: DiagnosticDescriptor[] = [];

	if (config.isShowWarning) {
		for (const item of validateText(text, config.maxNumberOfProblems)) {
			descriptors.push({
				span: { start: item.offset, end: item.offset + item.length },
				severity: "warning",
				message: item.category,
				source: LINT_SOURCE,
				related: item.message
			});
		}
	}

	const semantic = passesSettings(
		[
			...project.getFileDiagnostics(uri),
			...project.getProjectDiagnostics(uri)
		],
		config.isShowWarning,
		config.isShowHint !== "关闭"
	);
	for (const item of semantic.slice(0, config.maxNumberOfProblems)) {
		descriptors.push({
			span: item.span,
			severity: SEVERITY[item.severity],
			message: item.message,
			code: item.code,
			source: SEMANTIC_SOURCE
		});
	}

	return descriptors;
};
