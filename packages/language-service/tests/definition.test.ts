import { describe, expect, it } from "vitest";
import {
	offsetToPosition,
	WebGalProject,
	type WebGalScript
} from "@webgal/language-core";
import { findDefinitionsAt } from "../src/features/definition";

const URI = "file:///game/scene/t.txt";

const prepare = (text: string) => {
	const project = new WebGalProject();
	return project.update(URI, text);
};

const at = (script: WebGalScript, offset: number) => {
	const { line, character } = offsetToPosition(script.lineStarts, offset);
	return `${line}:${character}`;
};

const goto = (document: ReturnType<typeof prepare>, offset: number): string[] =>
	(
		findDefinitionsAt(document.script, document.index, offset)?.targets ??
		[]
	).map((target) => at(document.script, target.span.start));

const TEXT = [
	"setVar:heroine=WebGAL;",
	"label:start;",
	"jumpLabel:start;",
	"{heroine}:你好世界;"
].join("\n");

describe("findDefinitionsAt", () => {
	it("jumpLabel 的目标能跳到 label 定义", () => {
		const document = prepare(TEXT);
		const offset = TEXT.indexOf("jumpLabel:start;") + "jumpLabel:".length;
		expect(goto(document, offset)).toEqual(["1:6"]);
	});

	it("对话里的 {heroine} 插值能跳到 setVar 定义", () => {
		const document = prepare(TEXT);
		const offset = TEXT.indexOf("{heroine}") + 1;
		expect(goto(document, offset)).toEqual(["0:7"]);
	});

	it("定义的完整区间覆盖标签名（selectionSpan 与 span 相同）", () => {
		const document = prepare(TEXT);
		const offset = TEXT.indexOf("jumpLabel:start;") + "jumpLabel:".length;
		const [target] = findDefinitionsAt(
			document.script,
			document.index,
			offset
		)!.targets;
		expect(TEXT.slice(target!.span.start, target!.span.end)).toBe("start");
		expect(target!.selectionSpan).toEqual(target!.span);
	});

	it("originSpan 指向引用处（光标所在的那个节点）", () => {
		const document = prepare(TEXT);
		const offset = TEXT.indexOf("jumpLabel:start;") + "jumpLabel:".length;
		const result = findDefinitionsAt(
			document.script,
			document.index,
			offset
		)!;
		expect(TEXT.slice(result.originSpan.start, result.originSpan.end)).toBe(
			"start"
		);
	});

	it("落在纯文本上没有跳转目标（但仍知道光标在一个值上）", () => {
		const document = prepare(TEXT);
		const offset = TEXT.indexOf("你好世界");
		const result = findDefinitionsAt(
			document.script,
			document.index,
			offset
		);
		expect(result?.targets).toEqual([]);
		expect(result?.originSpan).toEqual({
			start: offset,
			end: offset + "你好世界".length
		});
	});

	it("落在命令名上时没有跳转目标", () => {
		const document = prepare(TEXT);
		const offset = TEXT.indexOf("jumpLabel:start;") + 2;
		expect(goto(document, offset)).toEqual([]);
	});

	it("choose 的分支目标（label）能跳转", () => {
		const text = [
			"label:userInput;",
			"getUserInput:name;",
			"label:toNextPart;",
			"choose:尝试一下:userInput|算了吧:toNextPart;"
		].join("\n");
		const document = prepare(text);
		const line = "choose:尝试一下:userInput|算了吧:toNextPart;";
		const offset = text.indexOf(line) + line.indexOf("userInput") + 2;
		expect(goto(document, offset)).toEqual(["0:6"]);
	});

	it("重复定义的变量跳到全部定义点", () => {
		const text = [
			"setVar:bg=bg.webp;",
			"setVar:bg=other.webp;",
			"changeBg:{bg};"
		].join("\n");
		const document = prepare(text);
		const offset = text.indexOf("{bg}") + 1;
		expect(goto(document, offset)).toEqual(["0:7", "1:7"]);
	});

	it("未定义的符号不产生跳转目标", () => {
		const document = prepare("jumpLabel:nope;");
		const offset = "jumpLabel:".length;
		const result = findDefinitionsAt(
			document.script,
			document.index,
			offset
		);
		expect(result?.targets).toEqual([]);
	});

	it("注释行里的 label 单词不会被误跳转", () => {
		const text = [";jumpLabel:start;", "label:start;"].join("\n");
		const document = prepare(text);
		const offset = ";jumpLabel:".length;
		expect(findDefinitionsAt(document.script, document.index, offset)).toBe(
			undefined
		);
	});

	it("说话人插值 {heroine} 落在命令位上也能跳转", () => {
		const document = prepare(TEXT);
		const offset = TEXT.indexOf("{heroine}") + 3;
		expect(goto(document, offset)).toEqual(["0:7"]);
	});
});
