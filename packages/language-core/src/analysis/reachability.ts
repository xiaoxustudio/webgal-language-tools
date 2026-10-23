import type { Statement, WebGalScript } from "../ast/types";
import type { SemanticDiagnostic } from "../binder/types";

const TERMINATORS = new Set(["end", "return"]);

const hasWhen = (statement: Statement): boolean =>
	statement.args.some((arg) => arg.kind === "flag" && arg.name === "when");

const labelDefinitionOf = (
	statement: Statement
): { name: string; span: { start: number; end: number } } | undefined => {
	if (statement.command !== "label") {
		return undefined;
	}
	const positional = statement.args.find((arg) => arg.kind === "positional");
	const value = positional?.value;
	return value?.kind === "labelDef"
		? { name: value.name, span: value.span }
		: undefined;
};

const jumpTargetsOf = (statement: Statement): string[] => {
	const positional = statement.args.find((arg) => arg.kind === "positional");
	const value = positional?.value;
	if (value?.kind === "labelRef") {
		return [value.name];
	}
	if (value?.kind === "options") {
		return value.items
			.filter((item) => item.target.kind === "labelRef")
			.map((item) => (item.target as { name: string }).name);
	}
	return [];
};

/**
 * 产出「标签 / 代码不可达」诊断。
 *
 * 每个不可达标签单独一条（`unreachable-label`）；连续的不可达代码合并成一条
 * （`unreachable-code`，区间覆盖整段），避免一个十行死代码块刷出十条提示。
 */
export const analyzeReachability = (
	script: WebGalScript
): SemanticDiagnostic[] => {
	const statements = script.statements;
	if (statements.length === 0) {
		return [];
	}

	const labelStatements = new Map<string, number[]>();
	statements.forEach((statement, index) => {
		const definition = labelDefinitionOf(statement);
		if (!definition) {
			return;
		}
		const bucket = labelStatements.get(definition.name);
		if (bucket) {
			bucket.push(index);
		} else {
			labelStatements.set(definition.name, [index]);
		}
	});

	const reachable = new Array<boolean>(statements.length).fill(false);
	const queue: number[] = [0];
	reachable[0] = true;
	for (let head = 0; head < queue.length; head++) {
		const index = queue[head]!;
		const statement = statements[index]!;
		const conditional = hasWhen(statement);

		let resolvedJump = false;
		for (const target of jumpTargetsOf(statement)) {
			const targets = labelStatements.get(target);
			if (!targets || targets.length === 0) {
				continue;
			}
			resolvedJump = true;
			for (const targetIndex of targets) {
				if (!reachable[targetIndex]) {
					reachable[targetIndex] = true;
					queue.push(targetIndex);
				}
			}
		}

		const isJumpLabel = statement.command === "jumpLabel";
		const terminates =
			!conditional &&
			(TERMINATORS.has(statement.command) ||
				(isJumpLabel && resolvedJump));

		const next = index + 1;
		if (!terminates && next < statements.length && !reachable[next]) {
			reachable[next] = true;
			queue.push(next);
		}
	}

	const diagnostics: SemanticDiagnostic[] = [];

	statements.forEach((statement, index) => {
		if (reachable[index]) {
			return;
		}
		const definition = labelDefinitionOf(statement);
		if (!definition) {
			return;
		}
		diagnostics.push({
			code: "unreachable-label",
			severity: "hint",
			message:
				`标签 "${definition.name}" 不可达：` +
				`既没有跳转指向它，也无法从上方顺次执行到`,
			span: definition.span,
			line: statement.line
		});
	});

	let runStart = -1;
	let runEnd = -1;
	const flush = () => {
		if (runStart < 0) {
			return;
		}
		const count = runEnd - runStart + 1;
		diagnostics.push({
			code: "unreachable-code",
			severity: "hint",
			message:
				count === 1
					? "这条语句不可达：上一条语句无条件结束或跳转"
					: `这 ${count} 条语句不可达：上一条语句无条件结束或跳转`,
			span: {
				start: statements[runStart]!.span.start,
				end: statements[runEnd]!.span.end
			},
			line: statements[runStart]!.line
		});
		runStart = -1;
		runEnd = -1;
	};
	statements.forEach((statement, index) => {
		const isCode = !reachable[index] && !labelDefinitionOf(statement);
		if (isCode) {
			if (runStart < 0) {
				runStart = index;
			}
			runEnd = index;
			return;
		}
		flush();
	});
	flush();

	return diagnostics.sort((a, b) =>
		a.span.start === b.span.start
			? a.span.end - b.span.end
			: a.span.start - b.span.start
	);
};
