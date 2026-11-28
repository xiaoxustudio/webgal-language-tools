import { describe, expect, it } from "vitest";
import {
	buildScriptIndex,
	declarationSiteOf,
	declaringFlagOf,
	hasScriptInitializer,
	isPositionalVariableDeclaration,
	isVariableDeclaringCommand,
	parseWebgalScript,
	validateText,
	VARIABLE_DECLARING_COMMAND_NAMES,
	variableValueSourceOf
} from "../src";

/**
 * 「会声明变量的指令」这张表是全仓库唯一来源：
 * 解析器（varDef）、binder（VarSymbol.command）、诊断（变量命名规则）、
 * InlayHint（类型提示）都从它派生。这里钉住表本身和三条派生路径。
 */

const URI = "file:///game/scene/t.txt";

const varDefOf = (text: string) => {
	const script = parseWebgalScript(text, { uri: URI });
	const arg = script.statements[0]?.args.find(
		(item) => item.value.kind === "varDef"
	);
	return arg?.value.kind === "varDef" ? arg.value : undefined;
};

describe("VARIABLE_DECLARING_COMMANDS 表", () => {
	it("声明指令与值来源、声明位置", () => {
		expect(VARIABLE_DECLARING_COMMAND_NAMES).toEqual([
			"setVar",
			"getUserInput",
			"callScene"
		]);
		expect(declarationSiteOf("setVar")).toEqual({ kind: "positional" });
		expect(declarationSiteOf("getUserInput")).toEqual({
			kind: "positional"
		});
		expect(declarationSiteOf("callScene")).toEqual({
			kind: "flag",
			flag: "writeReturnTo"
		});
		expect(variableValueSourceOf("setVar")).toBe("script");
		expect(variableValueSourceOf("getUserInput")).toBe("userInput");
		expect(variableValueSourceOf("callScene")).toBe("return");
	});

	it("三种派生判定各自只看自己关心的维度", () => {
		// 会声明变量（任意位置）
		for (const command of [
			"setVar",
			"getUserInput",
			"callScene",
			"  setVar  "
		]) {
			expect(isVariableDeclaringCommand(command)).toBe(true);
		}
		// 变量名在位置参数里
		expect(isPositionalVariableDeclaration("setVar")).toBe(true);
		expect(isPositionalVariableDeclaration("getUserInput")).toBe(true);
		// callScene 的变量在 flag 里，位置参数是场景文件名
		expect(isPositionalVariableDeclaration("callScene")).toBe(false);
		expect(declaringFlagOf("callScene")).toBe("writeReturnTo");
		expect(declaringFlagOf("setVar")).toBeUndefined();
		// 位置参数是不是 name=init（决定格式化器要不要美化 = 右侧）
		expect(hasScriptInitializer("setVar")).toBe(true);
		expect(hasScriptInitializer("getUserInput")).toBe(false);
		expect(hasScriptInitializer("callScene")).toBe(false);
	});

	it("对非声明指令一律返回假值", () => {
		for (const command of ["say", "changeBg", "choose", "setVarX", ""]) {
			expect(isVariableDeclaringCommand(command)).toBe(false);
			expect(variableValueSourceOf(command)).toBeUndefined();
			expect(declarationSiteOf(command)).toBeUndefined();
			expect(declaringFlagOf(command)).toBeUndefined();
			expect(hasScriptInitializer(command)).toBe(false);
		}
		expect(variableValueSourceOf(" getUserInput ")).toBe("userInput");
	});
});

describe("解析器从表派生 varDef", () => {
	it("setVar 的位置参数是 varDef，值来源 script", () => {
		const varDef = varDefOf("setVar:hp=1;");
		expect(varDef).toMatchObject({
			name: "hp",
			isGetUserInput: false
		});
	});

	it("getUserInput 的位置参数是 varDef，值来源 userInput", () => {
		const varDef = varDefOf("getUserInput:player_name -title=名称;");
		expect(varDef).toMatchObject({
			name: "player_name",
			isGetUserInput: true
		});
	});

	it("非声明指令即使写成 name=value 也不产生 varDef", () => {
		for (const command of ["say", "choose", "callScene"]) {
			expect(varDefOf(`${command}:a=1;`)).toBeUndefined();
		}
	});
});

describe("binder 记录声明指令", () => {
	it("每条变量符号都带上声明它的指令名", () => {
		const text = ["setVar:hp=1;", "getUserInput:who;", "setVar:hp=2;"].join(
			"\n"
		);
		const script = parseWebgalScript(text, { uri: URI });
		const index = buildScriptIndex(script);
		expect(
			index.variables.get("hp")!.map((symbol) => symbol.command)
		).toEqual(["setVar", "setVar"]);
		expect(index.variables.get("who")![0]!.command).toBe("getUserInput");
		// 每条符号都必须是表里的指令，否则 InlayHint 会把它过滤掉
		for (const symbols of index.variables.values()) {
			for (const symbol of symbols) {
				expect(isVariableDeclaringCommand(symbol.command)).toBe(true);
			}
		}
	});
});

describe("诊断规则同样从表派生", () => {
	it("声明指令里的数字开头变量名会被报出来", () => {
		const codes = (text: string) =>
			validateText(text, 10).map((item) => item.code);
		expect(codes("setVar:1abc=1;")).toContain("VAR_STARTS_WITH_NUMBER");
		expect(codes("getUserInput:2name;")).toContain(
			"VAR_STARTS_WITH_NUMBER"
		);
		expect(codes("say:1abc=1;")).not.toContain("VAR_STARTS_WITH_NUMBER");
	});

	it("flag 形式没有 name=init 可拆，不会误报", () => {
		const codes = validateText(
			"callScene:1scene.txt -writeReturnTo=has_key;",
			10
		).map((item) => item.code);
		expect(codes).not.toContain("VAR_STARTS_WITH_NUMBER");
	});
});

describe("flag 形式的声明：callScene -writeReturnTo", () => {
	const CALL_SCENE = "callScene:check_key.txt -writeReturnTo=has_key;";

	const parse = (text: string) =>
		parseWebgalScript(text, { uri: URI }).statements[0]!;

	it("位置参数仍是场景，flag 的值成为变量定义", () => {
		const statement = parse(CALL_SCENE);
		const positional = statement.args.find(
			(arg) => arg.kind === "positional"
		)!;
		expect(positional.value.kind).toBe("scene");

		const flag = statement.args.find((arg) => arg.kind === "flag")!;
		expect(flag.value).toMatchObject({
			kind: "varDef",
			name: "has_key",
			valueSource: "return",
			isGetUserInput: false
		});
	});

	it("binder 收进索引：命令是 callScene，类型 unknown，锚点覆盖 flag 的值", () => {
		const script = parseWebgalScript(CALL_SCENE, { uri: URI });
		const index = buildScriptIndex(script);
		const symbol = index.variables.get("has_key")?.[0];
		expect(symbol).toBeDefined();
		expect(symbol!.command).toBe("callScene");
		expect(symbol!.inferredType).toBe("unknown");
		expect(CALL_SCENE.slice(symbol!.span.start, symbol!.span.end)).toBe(
			"has_key"
		);
	});

	it("没写 / 写错 flag 时不产生变量", () => {
		for (const text of [
			"callScene:check_key.txt;",
			"callScene:check_key.txt -writeReturnTo;",
			"callScene:check_key.txt -writeReturnTo=;",
			"callScene:check_key.txt -writeReturnToX=has_key;"
		]) {
			const script = parseWebgalScript(text, { uri: URI });
			expect(buildScriptIndex(script).variables.size).toBe(0);
		}
	});

	it("同一个变量名可以同时来自 setVar 与 callScene", () => {
		const script = parseWebgalScript(
			["setVar:has_key=false;", CALL_SCENE, "label:check_key;"].join(
				"\n"
			),
			{ uri: URI }
		);
		const index = buildScriptIndex(script);
		expect(
			index.variables.get("has_key")!.map((symbol) => symbol.command)
		).toEqual(["setVar", "callScene"]);
	});
});
