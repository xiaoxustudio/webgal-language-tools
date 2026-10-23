import { describe, expect, it } from "vitest";
import { analyzeReachability } from "../src/analysis/reachability";
import { buildScriptIndex, parseWebgalScript } from "../src";
import { listScenes, readScene } from "./fixtures";

const parse = (text: string) => parseWebgalScript(text);

const brief = (text: string) =>
	analyzeReachability(parse(text)).map(
		(item) => `${item.code}: ${item.message}`
	);

const spans = (text: string) =>
	analyzeReachability(parse(text)).map((item) =>
		text.slice(item.span.start, item.span.end)
	);

describe("analyzeReachability：可达时不报", () => {
	it("顺序执行、无跳转时全部可达", () => {
		expect(brief("say:a;\nsay:b;\nend;")).toEqual([]);
	});

	it("标签可以靠顺序执行落到（不需要跳转）", () => {
		expect(brief("label:a;\nsay:hi;\nlabel:b;\nsay:bye;")).toEqual([]);
	});

	it("jumpLabel 与其目标都存在时不报", () => {
		expect(brief("jumpLabel:end;\nlabel:end;\nsay:done;")).toEqual([]);
	});

	it("带 -when 的 end 是条件结束，后续代码仍可达", () => {
		expect(brief("end -when=a>1;\nsay:still here;")).toEqual([]);
	});

	it("带 -when 的 jumpLabel 是条件跳转，后续代码仍可达", () => {
		expect(
			brief("label:x;\njumpLabel:x -when=a>1;\nsay:fall through;")
		).toEqual([]);
	});

	it("choose 不当作终止（目标可能是别的场景文件）", () => {
		expect(brief("choose:A:a.txt|B:b.txt;\nsay:after;")).toEqual([]);
	});

	it("choose 指向本文件标签时，分支目标可达", () => {
		expect(
			brief(
				[
					"choose:A:x|B:y;",
					"label:x;",
					"say:x;",
					"jumpLabel:end;",
					"label:y;",
					"say:y;",
					"label:end;",
					"say:done;"
				].join("\n")
			)
		).toEqual([]);
	});

	it("目标写错的 jumpLabel 不当作终止（避免连环误报）", () => {
		expect(brief("jumpLabel:nowhere;\nsay:reachable in practice;")).toEqual(
			[]
		);
	});

	it("文件末尾的 end 不产生任何提示", () => {
		expect(brief("say:a;\nend;")).toEqual([]);
	});
});

describe("analyzeReachability：不可达", () => {
	it("end 之后的代码不可达", () => {
		const text = "say:a;\nend;\nsay:dead;";
		expect(spans(text)).toEqual(["say:dead;"]);
		expect(analyzeReachability(parse(text))[0]!.code).toBe(
			"unreachable-code"
		);
		expect(analyzeReachability(parse(text))[0]!.severity).toBe("hint");
	});

	it("return 之后的代码不可达", () => {
		expect(spans("return;\nsay:dead;")).toEqual(["say:dead;"]);
	});

	it("跳转之后的代码不可达（跳转目标已解析）", () => {
		const text = "label:x;\njumpLabel:x;\nsay:dead;";
		expect(spans(text)).toEqual(["say:dead;"]);
	});

	it("连续的不可达代码合并成一条诊断，区间覆盖整段", () => {
		const text = "end;\nsay:one;\nsay:two;\nsay:three;";
		const diagnostics = analyzeReachability(parse(text));
		expect(diagnostics).toHaveLength(1);
		expect(diagnostics[0]!.message).toContain("3 条语句");
		expect(
			text.slice(diagnostics[0]!.span.start, diagnostics[0]!.span.end)
		).toBe("say:one;\nsay:two;\nsay:three;");
	});

	it("既无跳转指向、也无法顺次落到的标签不可达", () => {
		const text = [
			"jumpLabel:end;",
			"label:dead;",
			"say:dead;",
			"label:end;",
			"say:done;"
		].join("\n");
		const diagnostics = analyzeReachability(parse(text));
		expect(diagnostics.map((item) => item.code)).toEqual([
			"unreachable-label",
			"unreachable-code"
		]);
		expect(
			text.slice(diagnostics[0]!.span.start, diagnostics[0]!.span.end)
		).toBe("dead");
		expect(diagnostics[0]!.message).toContain('标签 "dead"');
	});

	it("不可达代码被标签打断时分段报告", () => {
		const text = [
			"jumpLabel:end;",
			"say:dead1;",
			"label:dead;",
			"say:dead2;",
			"label:end;"
		].join("\n");
		const diagnostics = analyzeReachability(parse(text));
		expect(diagnostics.map((item) => item.code)).toEqual([
			"unreachable-code",
			"unreachable-label",
			"unreachable-code"
		]);
	});
});

describe("语料：example/game/scene 全量不应出现可达性误报", () => {
	for (const name of listScenes()) {
		it(`${name}：无 unreachable-label / unreachable-code`, () => {
			const text = readScene(name);
			expect(
				analyzeReachability(parse(text)).filter(
					(item) =>
						item.code === "unreachable-label" ||
						item.code === "unreachable-code"
				)
			).toEqual([]);
		});

		it(`${name}：并入 ScriptIndex.diagnostics 后仍无提示`, () => {
			const result = buildScriptIndex(parse(readScene(name)));
			expect(
				result.diagnostics
					.filter((item) => item.severity === "hint")
					.map((item) => item.code)
			).toEqual([]);
		});
	}
});
