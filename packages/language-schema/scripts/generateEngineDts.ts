/**
 * 从 WebGAL 引擎源码生成状态类型的 d.ts 文本（纯函数，不碰文件系统）。
 *
 * 为什么是「声明切片」而不是重新打印类型：`gen.ts` 的属性描述取自**尾注释**
 * （`bgm: { ... } // 背景音乐`），引擎源码通篇如此。把声明原文连同注释、JSDoc
 * 一起搬过来，注释就自动保住了；用 checker 重新格式化会把它们丢掉。
 *
 * 只沿**类型引用**做可达性遍历（从 `IStageState` / `IUserData` 出发），
 * 产出一份自包含、可按源文件顺序 review 的最小 d.ts。
 */
import ts from "typescript";
import type { EngineSource } from "./engineSource";
import {
	createEngineProgram,
	normalizeEol,
	readEngineCommit,
	ROOT_SYMBOL
} from "./engineSource";

export const HEADER = (commit: string) =>
	[
		"/**",
		" * 由 `pnpm gen:state` 从 WebGAL 引擎源码生成，**请勿手改**。",
		" * 改类型请改引擎，或在 scripts/generateEngineDts.ts 里调整规则后重新生成。",
		` * 引擎：WebGAL @ ${commit}`,
		" */",
		""
	].join("\n");

interface CollectedDeclaration {
	name: string;
	fileName: string;
	position: number;
	text: string;
}

/**
 * 稳定排序：不用 `localeCompare`（受 ICU / 系统语言影响，Windows 与 CI 可能给出
 * 不同顺序，会让 `gen:state:check` 在不同平台产生假失败）。
 */
const comparePath = (left: string, right: string): number =>
	left < right ? -1 : left > right ? 1 : 0;

const topLevelDeclarationOf = (node: ts.Node): ts.Node | undefined => {
	let current: ts.Node = node;
	while (current.parent && !ts.isSourceFile(current.parent)) {
		current = current.parent;
	}
	return current.parent && ts.isSourceFile(current.parent)
		? current
		: undefined;
};

const declarationNameOf = (node: ts.Node): string | undefined => {
	if (
		ts.isInterfaceDeclaration(node) ||
		ts.isTypeAliasDeclaration(node) ||
		ts.isEnumDeclaration(node) ||
		ts.isClassDeclaration(node)
	) {
		return node.name?.getText();
	}
	return undefined;
};

/** 收集声明文本里出现的类型引用名（只扫类型位置） */
const typeReferenceNamesOf = (node: ts.Node): ts.Node[] => {
	const names: ts.Node[] = [];
	const visit = (child: ts.Node) => {
		if (ts.isTypeReferenceNode(child)) {
			// `Array<X>` / `Record<K,V>`：登记被引用的名字，泛型实参继续往下走
			names.push(child.typeName);
			child.typeArguments?.forEach(visit);
			return;
		}
		if (ts.isExpressionWithTypeArguments(child)) {
			names.push(child.expression);
			child.typeArguments?.forEach(visit);
			return;
		}
		ts.forEachChild(child, visit);
	};
	ts.forEachChild(node, visit);
	return names;
};

/** 语言内置 / 全局可用的名字：出现在 d.ts 里但不需要额外声明 */
const GLOBAL_TYPE_NAMES = new Set([
	"string",
	"number",
	"boolean",
	"any",
	"unknown",
	"void",
	"never",
	"object",
	"symbol",
	"bigint",
	"null",
	"undefined",
	"Array",
	"ReadonlyArray",
	"Record",
	"Readonly",
	"Partial",
	"Required",
	"Pick",
	"Omit",
	"Exclude",
	"Extract",
	"NonNullable",
	"ReturnType",
	"InstanceType",
	"Parameters",
	"ConstructorParameters",
	"Awaited",
	"Promise",
	"Map",
	"Set",
	"WeakMap",
	"WeakSet",
	"Date",
	"RegExp",
	"Error",
	"Function",
	"Iterable",
	"Iterator",
	"AsyncIterable",
	"JSON"
]);

/**
 * 自检：产物里引用的每个类型名都必须能在这份 d.ts 里找到声明，或者是语言/全局内置。
 * 少一个就说明可达性遍历漏了声明（历史 bug：经 import 引入的类型要先解 alias，
 * 否则整条链会断，生成出来的 d.ts 里只有引用、没有定义）。
 */
const assertNoDanglingReferences = (
	text: string,
	declared: ReadonlySet<string>,
	fileName: string
): void => {
	const sourceFile = ts.createSourceFile(
		fileName,
		text,
		ts.ScriptTarget.Latest,
		true
	);
	const dangling = new Set<string>();
	const visit = (node: ts.Node) => {
		if (ts.isTypeReferenceNode(node)) {
			const name = node.typeName.getText(sourceFile).split(".").pop();
			if (name && !declared.has(name) && !GLOBAL_TYPE_NAMES.has(name)) {
				dangling.add(name);
			}
		}
		ts.forEachChild(node, visit);
	};
	ts.forEachChild(sourceFile, visit);
	if (dangling.size > 0) {
		throw new Error(
			`生成的 d.ts 存在未声明引用：${[...dangling].sort().join(", ")}\n` +
				"说明可达性遍历漏了声明，请检查 scripts/generateEngineDts.ts"
		);
	}
};

export const generateEngineDts = (source: EngineSource): string => {
	const program = createEngineProgram(source);
	const checker = program.getTypeChecker();

	const collected = new Map<string, CollectedDeclaration>();
	const external = new Map<string, string>();
	const queue: ts.Node[] = [];
	const visited = new Set<ts.Node>();

	const enqueue = (node: ts.Node) => {
		if (visited.has(node)) {
			return;
		}
		visited.add(node);
		queue.push(node);
	};

	const resolveRoot = (name: string) => {
		for (const sourceFile of program.getSourceFiles()) {
			if (
				!sourceFile.fileName
					.replace(/\\/g, "/")
					.includes("/packages/webgal/src/")
			) {
				continue;
			}
			for (const statement of sourceFile.statements) {
				if (declarationNameOf(statement) === name) {
					enqueue(statement);
					return;
				}
			}
		}
		throw new Error(`引擎源码里找不到根符号 ${name}`);
	};

	resolveRoot(ROOT_SYMBOL.stage);
	resolveRoot(ROOT_SYMBOL.userData);

	while (queue.length > 0) {
		const node = queue.shift()!;
		const name = declarationNameOf(node);
		if (!name) {
			continue;
		}
		const fileName = node.getSourceFile().fileName;
		if (!collected.has(name)) {
			collected.set(name, {
				name,
				fileName,
				position: node.getStart(),
				text: node.getFullText().trim()
			});
		}

		for (const referenceNode of typeReferenceNamesOf(node)) {
			let symbol = checker.getSymbolAtLocation(referenceNode);
			if (!symbol) {
				// 关键字 / 泛型参数等，不是可搬运的声明
				continue;
			}
			// 经 import 引入的类型，这里拿到的是 alias 符号（声明是 ImportSpecifier）；
			// 必须解到真正的声明，否则会把 import 语句当成声明搬过去。
			if (symbol.flags & ts.SymbolFlags.Alias) {
				try {
					symbol = checker.getAliasedSymbol(symbol);
				} catch {
					// 解不动的（例如外部模块缺失）按外部类型处理
				}
			}
			const declarations = symbol.getDeclarations() ?? [];
			const engineDeclarations = declarations.filter((declaration) => {
				const file = declaration.getSourceFile();
				return (
					file.fileName
						.replace(/\\/g, "/")
						.includes("/packages/webgal/src/") &&
					!program.isSourceFileDefaultLibrary(file)
				);
			});
			if (engineDeclarations.length === 0) {
				const first = declarations[0];
				if (
					first &&
					!program.isSourceFileDefaultLibrary(first.getSourceFile())
				) {
					external.set(
						symbol.getName(),
						first.getSourceFile().fileName
					);
				}
				continue;
			}
			const top = topLevelDeclarationOf(engineDeclarations[0]!);
			if (top) {
				enqueue(top);
			}
		}
	}

	const declarations = [...collected.values()].sort((left, right) => {
		const leftFile = relativePath(source, left.fileName);
		const rightFile = relativePath(source, right.fileName);
		return leftFile === rightFile
			? left.position - right.position
			: comparePath(leftFile, rightFile);
	});

	// 同名不同声明在 d.ts 里会互相覆盖，宁可报错也不要静默生成错误数据
	const byName = new Map<string, CollectedDeclaration>();
	for (const declaration of declarations) {
		const existing = byName.get(declaration.name);
		if (existing && existing.text !== declaration.text) {
			throw new Error(
				`类型名冲突：${declaration.name}\n` +
					`  ${relativePath(source, existing.fileName)}\n` +
					`  ${relativePath(source, declaration.fileName)}\n` +
					`（需要在 scripts/generateEngineDts.ts 里加别名规则）`
			);
		}
		byName.set(declaration.name, declaration);
	}

	const stubs = [...external.entries()]
		.filter(([name]) => !byName.has(name))
		.sort(([a], [b]) => comparePath(a, b))
		.map(
			([name, file]) =>
				`export type ${name} = any; // 外部类型：${relativePath(source, file)}，LSP 不展开`
		);

	const body = [...byName.values()].map((declaration) => declaration.text);
	const text = normalizeEol(
		`${HEADER(readEngineCommit(source))}${[...body, ...stubs].join("\n\n")}\n`
	);
	assertNoDanglingReferences(
		text,
		new Set([...byName.keys(), ...external.keys()]),
		"index.d.ts"
	);
	return text;
};

const relativePath = (source: EngineSource, fileName: string): string =>
	fileName
		.replace(/\\/g, "/")
		.replace(source.root.replace(/\\/g, "/"), "")
		.replace(/^\//, "");
