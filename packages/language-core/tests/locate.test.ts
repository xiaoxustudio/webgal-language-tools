import { describe, expect, it } from "vitest";
import {
	flattenValues,
	locateStatementAtOffset,
	locateValueAtOffset,
	parseWebgalScript
} from "../src";

const script = (text: string) => parseWebgalScript(text);

const offsetOf = (text: string, marker: string, delta = 0) => {
	const index = text.indexOf(marker);
	if (index === -1) {
		throw new Error(`marker 不存在: ${marker}`);
	}
	return index + delta;
};

describe("locateStatementAtOffset", () => {
	it("命中多行文本中正确的那一条", () => {
		const text = ["setVar:a=1;", "label:start;", "end;"].join("\n");
		const s = script(text);
		const offset = offsetOf(text, "label:");
		expect(locateStatementAtOffset(s, offset)?.command).toBe("label");
	});

	it("空行上返回 undefined", () => {
		const text = "setVar:a=1;\n\nend;";
		const s = script(text);
		expect(locateStatementAtOffset(s, 12)).toBeUndefined();
		expect(locateStatementAtOffset(s, 11)?.command).toBe("setVar");
	});

	it("越界返回 undefined", () => {
		const s = script("end;");
		expect(locateStatementAtOffset(s, 999)).toBeUndefined();
	});
});

describe("locateValueAtOffset", () => {
	it("光标在资源路径上命中 resource", () => {
		const text = "changeBg:bg.webp -next;";
		const s = script(text);
		const located = locateValueAtOffset(s, offsetOf(text, "bg.webp") + 1);
		expect(located?.value.kind).toBe("resource");
		expect(located?.argument?.kind).toBe("positional");
	});

	it("光标在 flag 上命中 flag 参数", () => {
		const text = "changeBg:bg.webp -next;";
		const s = script(text);
		const located = locateValueAtOffset(s, offsetOf(text, "-next") + 2);
		expect(located?.argument?.kind).toBe("flag");
		expect(located?.argument?.name).toBe("next");
	});

	it("光标在 choose 分支目标上命中该 target", () => {
		const text = "choose:中文:a.txt|English:someLabel;";
		const s = script(text);
		const located = locateValueAtOffset(s, offsetOf(text, "someLabel") + 1);
		expect(located?.value).toMatchObject({
			kind: "labelRef",
			name: "someLabel"
		});
	});

	it("光标在说话人 {var} 上命中 varRef", () => {
		const text = "{heroine}:你好世界;";
		const s = script(text);
		const located = locateValueAtOffset(s, offsetOf(text, "heroine"));
		expect(located?.value).toMatchObject({
			kind: "varRef",
			name: "heroine"
		});
	});

	it("光标在对话插值上命中 varRef 而不是整句 literal", () => {
		const text = "say:你好 {name}，欢迎;";
		const s = script(text);
		const located = locateValueAtOffset(s, offsetOf(text, "name") + 1);
		expect(located?.value).toMatchObject({ kind: "varRef", name: "name" });
	});

	it("动态资源路径：命中 varRef 而非 resource（同 span 时取最内层）", () => {
		const text = "changeBg:{bg};";
		const s = script(text);
		const located = locateValueAtOffset(s, offsetOf(text, "bg") + 1);
		expect(located?.value).toMatchObject({ kind: "varRef", name: "bg" });
	});

	it("setVar 的初值表达式引用可被命中", () => {
		const text = "setVar:a=b+1;";
		const s = script(text);
		const located = locateValueAtOffset(s, offsetOf(text, "b+1"));
		expect(located?.value).toMatchObject({ kind: "varRef", name: "b" });
	});

	it("光标在注释行上返回 undefined", () => {
		const text = ";label:l2d;\nend;";
		const s = script(text);
		expect(locateValueAtOffset(s, offsetOf(text, "label"))).toBeUndefined();
	});
});

describe("flattenValues", () => {
	it("展开嵌套节点（插值 / 初值 / 分支目标）", () => {
		const s = script("choose:a:{x}|b:c.txt;");
		const [statement] = s.statements;
		const kinds = flattenValues(statement!).map((v) => v.value.kind);
		expect(kinds).toContain("options");
		expect(kinds).toContain("scene");
	});

	it("每个节点都带得到所属语句", () => {
		const s = script("changeBg:bg.webp;");
		const [statement] = s.statements;
		for (const located of flattenValues(statement!)) {
			expect(located.statement).toBe(statement);
		}
	});
});
