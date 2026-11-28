import { describe, expect, it } from "vitest";
import { defaultConfig, formatLine, formatText } from "../src";
import { listScenes, readScene } from "./fixtures";

describe("formatLine", () => {
	it("补齐结尾分号", () => {
		expect(formatLine("changeBg:bg.webp")).toBe("changeBg: bg.webp;");
	});

	it("已有分号时不再追加", () => {
		expect(formatLine("changeBg:bg.webp;")).toBe("changeBg: bg.webp;");
	});

	it("冒号后补空格", () => {
		expect(formatLine("changeBg:bg.webp;")).toBe("changeBg: bg.webp;");
	});

	it("空行保持为空", () => {
		expect(formatLine("")).toBe("");
	});

	it("注释行规范为分号加一个空格", () => {
		expect(formatLine(";;; 注释")).toBe("; 注释");
	});
});

describe("formatText", () => {
	it("折叠指令参数前多余的空格", () => {
		expect(formatText("changeBg:bg.webp    -next;")).toBe(
			"changeBg: bg.webp -next;"
		);
	});

	it("对空文本安全", () => {
		expect(formatText("")).toBe("");
	});

	it("幂等：格式化一次后再格式化结果不变", () => {
		const once = formatText("changeBg:bg.webp   -next;");
		expect(formatText(once)).toBe(once);
	});
});

describe("格式化真实语料快照（example/game/scene）", () => {
	for (const name of listScenes()) {
		it(`formatText: ${name}`, () => {
			expect(formatText(readScene(name))).toMatchSnapshot();
		});
	}
});

describe("多行语句与 JSON", () => {
	it("续行保留缩进，也不会被补分号", () => {
		const text = "changeBg:bg.png\n  -next\n  -enter=fadeIn;";
		expect(formatText(text)).toBe(text);
	});

	it("setVar 里的 JSON 对象不会被 js-beautify 拆成多行", () => {
		const formatted = formatText('setVar:a={"x":1,"y":2};');
		expect(formatted).not.toContain("\n");
		expect(formatted).toBe('setVar: a={"x":1,"y":2};');
	});

	it("formatText 把 config 透传给 formatLine", () => {
		expect(
			formatText("changeBg:bg.webp;", {
				...defaultConfig,
				keyValueSpace: false
			})
		).toBe("changeBg:bg.webp;");
	});
});

describe("表达式美化只作用于「位置参数带初值」的指令", () => {
	it("setVar 的 = 右侧交给 js-beautify", () => {
		expect(formatLine("setVar:a=1+2;")).toBe("setVar: a=1 + 2;");
	});

	it("名字相近但不是声明指令时不动表达式", () => {
		// 旧实现用 `startsWith("setVar")`，会把 setVarX 也美化
		expect(formatLine("setVarX:a=1+2;")).toBe("setVarX: a=1+2;");
	});

	it("getUserInput 行内的 = 属于 flag，不会被当成表达式美化", () => {
		// 回归：一旦误判，js-beautify 会把 -buttonText=y 拆成 `- buttonText = y`
		expect(formatLine("getUserInput:name -title=x -buttonText=y;")).toBe(
			"getUserInput: name -title=x -buttonText=y;"
		);
	});

	it("flag 形式的声明（callScene -writeReturnTo）同样不动", () => {
		expect(
			formatLine("callScene:check_key.txt -writeReturnTo=has_key;")
		).toBe("callScene: check_key.txt -writeReturnTo=has_key;");
	});

	it("含对象字面量时保持原样（js-beautify 会拆行）", () => {
		expect(formatLine("setVar:a={x:1};")).toBe("setVar: a={x:1};");
	});
});

describe("defaultConfig", () => {
	it("默认值保持 2 空格缩进与尾随分号", () => {
		expect(defaultConfig).toMatchObject({
			indentSize: 2,
			indentStyle: "space",
			trailingSemicolon: true
		});
	});
});
