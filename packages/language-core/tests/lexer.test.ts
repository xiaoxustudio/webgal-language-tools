import { describe, expect, it } from "vitest";
import { parseWebgalScript, tokenizeWebgal } from "../src";
import type { CommentStatement, Statement } from "../src/ast/types";

const statements = (text: string) =>
	tokenizeWebgal(text).filter(
		(node): node is Statement => node.kind === "statement"
	);

describe("tokenizeWebgal", () => {
	it("识别空行 / 注释 / 语句", () => {
		const nodes = tokenizeWebgal("changeBg:bg.webp;\n\n; 注释\nend;\n");
		expect(nodes.map((n) => n.kind)).toEqual([
			"statement",
			"blank",
			"comment",
			"statement",
			"blank"
		]);
	});

	it("切分命令名与 body", () => {
		const [statement] = statements("changeBg:bg.webp -next;");
		expect(statement!.command).toBe("changeBg");
		expect(statement!.hasColon).toBe(true);
		expect(statement!.body).toBe("bg.webp -next");
	});

	it("无冒号语句（end;）parser 也能取到 body", () => {
		const [statement] = statements("end;");
		expect(statement!.command).toBe("end");
		expect(statement!.hasColon).toBe(false);
		expect(statement!.body).toBe("end");
		expect(statement!.terminatorSpan).toEqual({ start: 3, end: 4 });
	});

	it("转义的 \\; 不会终止语句", () => {
		const [statement] = statements("say:a\\;b;");
		expect(statement!.command).toBe("say");
		expect(statement!.body).toBe("a\\;b");
	});

	it("转义的 \\: 不会被当成命令分隔符", () => {
		const [statement] = statements("say:a\\:b;");
		expect(statement!.command).toBe("say");
		expect(statement!.body).toBe("a\\:b");
	});

	it("缺少结尾分号时报告 unterminated-statement", () => {
		const [statement] = statements("changeBg:bg.webp");
		expect(statement!.syntaxErrors.map((e) => e.code)).toEqual([
			"unterminated-statement"
		]);
	});

	it("CRLF：行文本不含 \\r", () => {
		const [statement] = statements("changeBg:bg.webp;\r\nsay:hi;\r\n");
		expect(statement!.text).toBe("changeBg:bg.webp;");
	});

	it("注释内容去掉前导分号", () => {
		const nodes = tokenizeWebgal("; 你好\n");
		expect((nodes[0] as CommentStatement).content).toBe(" 你好");
	});

	it("行号与 span 正确（多行）", () => {
		const text = "a:1;\nb:2;\n";
		const nodes = statements(text);
		expect(nodes.map((n) => n.line)).toEqual([0, 1]);
		expect(text.slice(nodes[1]!.span.start, nodes[1]!.span.end)).toBe(
			"b:2;"
		);
	});

	it("缩进语句跳过前导空白", () => {
		const [statement] = statements("   changeBg:bg.webp;");
		expect(statement!.command).toBe("changeBg");
		expect(statement!.commandSpan.start).toBe(3);
	});
});

describe("多行语句：续行折叠（对齐 webgal-parser 4.6.3+）", () => {
	const text = [
		"changeBg:bg.png",
		"  -next",
		"  -enter=fadeIn;",
		"say:hi;"
	].join("\n");

	it("续行并入上一条语句，不另起语句", () => {
		const list = statements(text);
		expect(list.map((statement) => statement.command)).toEqual([
			"changeBg",
			"say"
		]);
		expect(list[0]!.line).toBe(0);
		expect(list[0]!.endLine).toBe(2);
		expect(list[0]!.body).toBe("bg.png\n  -next\n  -enter=fadeIn");
		expect(list[0]!.syntaxErrors).toEqual([]);
	});

	it("参数在续行里照样解析成 flag", () => {
		const [statement] = parseWebgalScript(text).statements;
		const flags = statement!.args.filter((arg) => arg.kind === "flag");
		expect(flags.map((flag) => flag.name)).toEqual(["next", "enter"]);
		expect(flags[1]!.value).toMatchObject({
			kind: "animation",
			name: "fadeIn"
		});
	});

	it("span 覆盖整段多行语句，行号仍指向真实行", () => {
		const list = statements(text);
		expect(text.slice(list[0]!.span.start, list[0]!.span.end)).toBe(
			"changeBg:bg.png\n  -next\n  -enter=fadeIn;"
		);
		expect(list[1]!.line).toBe(3);
	});

	it("`|` 续行也并入同一条语句", () => {
		const list = statements("intro:第一行|\n  |第二行;");
		expect(list).toHaveLength(1);
		expect(list[0]!.endLine).toBe(1);
	});

	it("含 -concat 的续行不折叠（引擎的显式例外）", () => {
		const lines = statements("say:第一句\n  -concat;");
		expect(lines.map((statement) => statement.line)).toEqual([0, 1]);
	});

	it("空行会打断续行", () => {
		const lines = statements("say:第一句\n\n  -next;");
		expect(lines.map((statement) => statement.line)).toEqual([0, 2]);
	});

	it("首行已收尾时，续行按引擎行为并入同一语句但不产生参数", () => {
		const [statement, ...rest] = statements("changeBg:a.png;\n  -next;");
		expect(rest).toHaveLength(0);
		expect(statement!.args).toEqual([]);
		expect(statement!.endLine).toBe(1);
	});
});

describe("parseWebgalScript", () => {
	it("产出 statements / comments / lineStarts", () => {
		const script = parseWebgalScript("; hi\nlabel:a;\n");
		expect(script.statements).toHaveLength(1);
		expect(script.comments).toHaveLength(1);
		expect(script.lineStarts).toEqual([0, 5, 14]);
	});

	it("languageId 与 uri 透传", () => {
		const script = parseWebgalScript("", {
			uri: "file:///a.txt",
			languageId: "webgal-config"
		});
		expect(script.uri).toBe("file:///a.txt");
		expect(script.languageId).toBe("webgal-config");
	});
});
