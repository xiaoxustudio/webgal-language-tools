import type { Argument, Statement, ValueNode, WebGalScript } from "./types";

export interface LocatedValue {
	statement: Statement;
	argument?: Argument;
	value: ValueNode;
}

const contains = (span: { start: number; end: number }, offset: number) =>
	offset >= span.start && offset <= span.end;

/** 展开一条语句里全部 ValueNode（含嵌套节点） */
export const flattenValues = (statement: Statement): LocatedValue[] => {
	const result: LocatedValue[] = [];
	const push = (value: ValueNode, argument?: Argument) => {
		result.push({ statement, argument, value });
		for (const interpolation of value.interpolations ?? []) {
			result.push({ statement, argument, value: interpolation });
		}
		switch (value.kind) {
			case "varDef":
				if (value.init) {
					push(value.init, argument);
				}
				break;
			case "expression":
				for (const reference of value.references) {
					result.push({ statement, argument, value: reference });
				}
				break;
			case "options":
				for (const item of value.items) {
					push(item.target, argument);
				}
				break;
			default:
				break;
		}
	};
	for (const interpolation of statement.commandInterpolations) {
		result.push({ statement, value: interpolation });
	}
	for (const argument of statement.args) {
		push(argument.value, argument);
	}
	return result;
};

/**
 * 命中 offset 的**最内层** ValueNode。
 *
 * `push` 保证父节点先入栈、子节点紧随其后，因此「span 更短者优先，等长时取后者」
 * 就能拿到最内层 —— 例如 `changeBg:{bg}` 的 resource 与它的 varRef 同 span，
 * 取后者才能正确解析出变量引用。
 */
export const locateValueAtOffset = (
	script: WebGalScript,
	offset: number
): LocatedValue | undefined => {
	const statement = locateStatementAtOffset(script, offset);
	if (!statement) {
		return undefined;
	}
	let best: LocatedValue | undefined;
	let bestLength = Number.POSITIVE_INFINITY;
	for (const located of flattenValues(statement)) {
		if (!contains(located.value.span, offset)) {
			continue;
		}
		const length = located.value.span.end - located.value.span.start;
		if (length <= bestLength) {
			best = located;
			bestLength = length;
		}
	}
	if (best) {
		return best;
	}
	for (const argument of statement.args) {
		if (contains(argument.span, offset)) {
			return {
				statement,
				argument,
				value: argument.value
			};
		}
	}
	return undefined;
};

/** 命中 offset 的语句 */
export const locateStatementAtOffset = (
	script: WebGalScript,
	offset: number
): Statement | undefined => {
	const statements = script.statements;
	let low = 0;
	let high = statements.length - 1;
	while (low <= high) {
		const mid = (low + high) >> 1;
		const current = statements[mid]!;
		if (offset < current.span.start) {
			high = mid - 1;
		} else if (offset > current.span.end) {
			low = mid + 1;
		} else {
			return current;
		}
	}
	return undefined;
};

/** 变量名**定义点**（名字本体）是否被命中，供 rename / highlight 使用 */
export const locateVarDefNameAtOffset = (
	script: WebGalScript,
	offset: number
): LocatedValue | undefined => {
	const located = locateValueAtOffset(script, offset);
	if (located?.value.kind !== "varDef") {
		return undefined;
	}
	return contains(located.value.nameSpan, offset) ? located : undefined;
};
