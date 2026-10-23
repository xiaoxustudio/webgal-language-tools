import { describe, expect, it } from "vitest";
import { Position } from "@volar/language-server";
import { TextDocument } from "vscode-languageserver-textdocument";
import onDefinition from "../src/events/onDefinition";
import {
	buildScriptIndex,
	parseWebgalScript,
	type ScriptIndex,
	type WebGalScript
} from "@webgal/language-core";

const provideDefinition = onDefinition();

const makeDoc = (text: string) =>
	TextDocument.create("file:///game/scene/t.txt", "webgal", 0, text);

const at = (line: number, character: number) =>
	Position.create(line, character);

const prepare = (text: string) => {
	const document = makeDoc(text);
	const script: WebGalScript = parseWebgalScript(document.getText());
	const index: ScriptIndex = buildScriptIndex(script);
	return { document, script, index };
};

const goto = (
	prepared: ReturnType<typeof prepare>,
	position: Position
): { line: number; character: number }[] => {
	const links = provideDefinition(
		prepared.document,
		position,
		prepared.index,
		prepared.script
	);
	return links.map(
		(link) =>
			(link as { targetRange: { start: Position } }).targetRange
				.start as unknown as { line: number; character: number }
	);
};

describe("provideDefinition（AST + ScriptIndex）", () => {
	const text = [
		"setVar:heroine=WebGAL;",
		"label:start;",
		"jumpLabel:start;",
		"{heroine}:你好世界;"
	].join("\n");

	it("jumpLabel 的目标能跳到 label 定义", () => {
		const prepared = prepare(text);
		const targets = goto(prepared, at(2, 12));
		expect(targets).toEqual([{ line: 1, character: 6 }]);
	});

	it("对话里的 {heroine} 插值能跳到 setVar 定义", () => {
		const prepared = prepare(text);
		const targets = goto(prepared, at(3, 3));
		expect(targets).toEqual([{ line: 0, character: 7 }]);
	});

	it("落在纯文本上时没有跳转", () => {
		const prepared = prepare(text);
		expect(goto(prepared, at(3, 12))).toEqual([]);
	});

	it("落在命令名上时没有跳转", () => {
		const prepared = prepare(text);
		expect(goto(prepared, at(2, 2))).toEqual([]);
	});

	it("choose 的分支目标（label）能跳转", () => {
		const prepared = prepare(
			[
				"label:userInput;",
				"getUserInput:name;",
				"label:toNextPart;",
				"choose:尝试一下:userInput|算了吧:toNextPart;"
			].join("\n")
		);
		const line = "choose:尝试一下:userInput|算了吧:toNextPart;";
		const column = line.indexOf("userInput") + 2;
		expect(goto(prepared, at(3, column))).toEqual([
			{ line: 0, character: 6 }
		]);
	});

	it("重复定义的变量跳到全部定义点", () => {
		const prepared = prepare(
			[
				"setVar:bg=bg.webp;",
				"setVar:bg=other.webp;",
				"changeBg:{bg};"
			].join("\n")
		);
		expect(goto(prepared, at(2, 11))).toEqual([
			{ line: 0, character: 7 },
			{ line: 1, character: 7 }
		]);
	});

	it("未定义的符号不产生跳转", () => {
		const prepared = prepare("jumpLabel:nope;");
		expect(goto(prepared, at(0, 12))).toEqual([]);
	});

	it("没有 AST（如 config 文件）时安全返回空", () => {
		const document = makeDoc("x;\n");
		expect(
			provideDefinition(document, at(0, 0), undefined, undefined)
		).toEqual([]);
	});
});

describe("provideDefinition：不该被误命中的情形", () => {
	it("注释行里的 label 单词不会被误跳转", () => {
		const prepared = prepare(
			[";jumpLabel:start;", "label:start;"].join("\n")
		);
		expect(goto(prepared, at(0, 12))).toEqual([]);
	});
});
