import { describe, expect, it } from "vitest";
import { buildScriptIndex, parseWebgalScript } from "../src";
import { listScenes, readScene } from "./fixtures";

const index = (text: string) => buildScriptIndex(parseWebgalScript(text));

const brief = (diagnostics: { code: string; message: string }[]) =>
	diagnostics.map((item) => `${item.code}: ${item.message}`);

describe("buildScriptIndex：变量符号", () => {
	it("setVar 记录名字、初始值与推断类型", () => {
		const result = index("setVar:hp=10;");
		const symbols = result.variables.get("hp")!;
		expect(symbols).toHaveLength(1);
		expect(symbols[0]).toMatchObject({
			name: "hp",
			line: 0,
			isGlobal: false,
			isGetUserInput: false,
			inferredType: "number",
			initText: "10"
		});
		expect(result.variables.get("hp")![0]!.span).toEqual({
			start: 7,
			end: 9
		});
	});

	it("布尔与字符串初始值能推断出类型", () => {
		const result = index("setVar:flag=true;\nsetVar:name=WebGAL;");
		expect(result.variables.get("flag")![0]!.inferredType).toBe("boolean");
		expect(result.variables.get("name")![0]!.inferredType).toBe("string");
	});

	it("getUserInput 无初始值，类型为 string", () => {
		const result = index("getUserInput:playerName;");
		expect(result.variables.get("playerName")![0]).toMatchObject({
			isGetUserInput: true,
			inferredType: "string",
			initText: undefined
		});
	});

	it("-global 由真正的 flag 判定", () => {
		const result = index("setVar:a=1 -global;\nsetVar:b=2 -notglobal;");
		expect(result.variables.get("a")![0]!.isGlobal).toBe(true);
		expect(result.variables.get("b")![0]!.isGlobal).toBe(false);
	});

	it("紧邻的前置注释成为变量文档", () => {
		const result = index("; 主角好感度\nsetVar:favor=0;\n");
		expect(result.variables.get("favor")![0]!.doc).toBe(" 主角好感度");
	});

	it("同名变量多次定义都保留", () => {
		const result = index("setVar:a=1;\nsetVar:a=2;");
		expect(result.variables.get("a")).toHaveLength(2);
	});
});

describe("buildScriptIndex：标签与引用", () => {
	it("label 定义进符号表，jumpLabel 进引用表", () => {
		const result = index("label:start;\njumpLabel:start;");
		expect(result.labels.get("start")).toHaveLength(1);
		const refs = result.references.filter((item) => item.kind === "label");
		expect(refs).toHaveLength(1);
		expect(refs[0]).toMatchObject({
			name: "start",
			line: 1,
			command: "jumpLabel",
			crossFile: false,
			syntax: "literal"
		});
	});

	it("标签是本文件作用域的，未定义就报 undefined-label", () => {
		const result = index("jumpLabel:nowhere;");
		expect(brief(result.diagnostics)).toEqual([
			'undefined-label: 未找到标签 "nowhere"'
		]);
		expect(result.diagnostics[0]!.severity).toBe("error");
	});

	it("重复定义标签报 duplicate-label（指向第二个定义）", () => {
		const result = index("label:dup;\ndialogue;\nlabel:dup;");
		expect(brief(result.diagnostics)).toEqual([
			'duplicate-label: 标签 "dup" 在同一场景中被重复定义，跳转只会命中第一个'
		]);
		expect(result.diagnostics[0]!.severity).toBe("warning");
		expect(result.diagnostics[0]!.line).toBe(2);
	});

	it("{var} 插值产生 variable 引用", () => {
		const result = index("say:血量是{hp};");
		const refs = result.references.filter(
			(item) => item.kind === "variable"
		);
		expect(refs).toHaveLength(1);
		expect(refs[0]).toMatchObject({
			name: "hp",
			syntax: "interpolation",
			crossFile: true
		});
	});

	it("命令位的 {heroine} 也是变量引用（说话人）", () => {
		const result = index("{heroine}:你好;");
		const refs = result.references.filter(
			(item) => item.kind === "variable"
		);
		expect(refs.map((item) => item.name)).toEqual(["heroine"]);
	});

	it("-when 里的裸标识符是 expression 引用", () => {
		const result = index("changeScene:a.txt -when=hp>1;");
		const refs = result.references.filter(
			(item) => item.kind === "variable"
		);
		expect(refs).toHaveLength(1);
		expect(refs[0]).toMatchObject({
			name: "hp",
			syntax: "expression",
			fromFlagArgument: true
		});
	});

	it("if 的位置参数也是表达式", () => {
		const result = index("if:score>=60;");
		expect(
			result.references
				.filter((item) => item.kind === "variable")
				.map((item) => item.name)
		).toEqual(["score"]);
	});

	it("表达式里的字符串字面量不算变量引用", () => {
		const result = index('changeScene:a.txt -when=name=="abc";');
		expect(
			result.references.filter((item) => item.kind === "variable")
		).toHaveLength(1);
	});

	it("setVar 右值里的文件名不算变量引用", () => {
		const result = index("setVar:bg=WebGalEnter.webp;");
		expect(
			result.references.filter((item) => item.kind === "variable")
		).toEqual([]);
	});

	it("JSON 载荷里的花括号不算插值", () => {
		const result = index(
			'setTransform:{"position": {"x": 500,"y": 0}} -target=fig-left -next;'
		);
		expect(
			result.references.filter((item) => item.kind === "variable")
		).toEqual([]);
	});

	it("中文变量名可以作为插值", () => {
		const result = index("setVar:好感度=0;\nsay:现在是{好感度};");
		expect(
			result.references
				.filter((item) => item.kind === "variable")
				.map((item) => item.name)
		).toEqual(["好感度"]);
	});
});

describe("buildScriptIndex：场景依赖", () => {
	it("changeScene / callScene 的位置参数产生依赖", () => {
		const result = index("changeScene:start.txt;\ncallScene:sub.txt;");
		expect(result.deps.map((dep) => dep.fileName)).toEqual([
			"start.txt",
			"sub.txt"
		]);
		expect(result.deps.map((dep) => dep.command)).toEqual([
			"changeScene",
			"callScene"
		]);
	});

	it("choose 的两个分支都是依赖，且位置指向各自文件名", () => {
		const result = index("choose: A:a.txt| B:b.txt;");
		expect(result.deps.map((dep) => dep.fileName)).toEqual([
			"a.txt",
			"b.txt"
		]);
		expect(result.deps.map((dep) => dep.command)).toEqual([
			"choose",
			"choose"
		]);
		expect(result.deps[0]!.span.start).toBeLessThan(
			result.deps[1]!.span.start
		);
	});

	it("choose 的 label 分支进引用表而不是依赖表", () => {
		const result = index("choose:A:toLabel|B:toScene.txt;");
		expect(result.deps.map((dep) => dep.fileName)).toEqual(["toScene.txt"]);
		expect(
			result.references
				.filter((item) => item.kind === "label")
				.map((item) => item.name)
		).toEqual(["toLabel"]);
	});

	it("依赖与场景引用一一对应", () => {
		const result = index("changeScene:a.txt;\nchoose:B:b.txt;");
		expect(
			result.references
				.filter((item) => item.kind === "scene")
				.map((item) => item.name)
		).toEqual(result.deps.map((dep) => dep.fileName));
	});
});

describe("语料：example/game/scene 全量不应误报", () => {
	for (const name of listScenes()) {
		it(`${name}：无 undefined-label / duplicate-label`, () => {
			const result = index(readScene(name));
			expect(brief(result.diagnostics)).toEqual([]);
		});
	}
});
