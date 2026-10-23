import type { SemanticDiagnostic, VarSymbol } from "../binder/types";

export interface UnusedVariableInput {
	variables: Map<string, VarSymbol[]>;
	readNames: ReadonlySet<string>;
}

export const findUnusedVariables = (
	input: UnusedVariableInput
): SemanticDiagnostic[] => {
	const { variables, readNames } = input;
	const diagnostics: SemanticDiagnostic[] = [];
	for (const [name, symbols] of variables) {
		if (readNames.has(name)) {
			continue;
		}
		for (const symbol of symbols) {
			if (symbol.isGlobal) {
				continue;
			}
			diagnostics.push({
				code: "unused-variable",
				severity: "hint",
				message: `变量 "${name}" 被赋值但从未被读取`,
				span: symbol.span,
				line: symbol.line
			});
		}
	}
	return diagnostics;
};
