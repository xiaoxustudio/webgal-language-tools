import { describe, expect, it } from "vitest";
import { normalizeLocale, variableTypeLabel } from "../src/i18n";

describe("normalizeLocale", () => {
	it("中文的各种 BCP-47 写法都归到 zh-CN", () => {
		for (const locale of [
			"zh",
			"zh-cn",
			"zh-CN",
			"zh_CN",
			"zh-Hans",
			"ZH"
		]) {
			expect(normalizeLocale(locale)).toBe("zh-CN");
		}
	});

	it("英语与其他语言：英语保留，其余回退英语", () => {
		for (const locale of ["en", "en-US", "en-GB", "ja", "fr-FR", "de"]) {
			expect(normalizeLocale(locale)).toBe("en");
		}
	});

	it("未提供 locale 时回退英语（与历史行为一致）", () => {
		expect(normalizeLocale(undefined)).toBe("en");
		expect(normalizeLocale("")).toBe("en");
	});
});

describe("variableTypeLabel", () => {
	it("中文标签", () => {
		expect(variableTypeLabel("number", "zh-cn")).toBe("数字");
		expect(variableTypeLabel("string", "zh-cn")).toBe("字符串");
		expect(variableTypeLabel("boolean", "zh-cn")).toBe("布尔值");
	});

	it("英文标签", () => {
		expect(variableTypeLabel("number", "en")).toBe("number");
		expect(variableTypeLabel("string", undefined)).toBe("string");
		expect(variableTypeLabel("boolean", "ja")).toBe("boolean");
	});

	it("静态推不出的类型（被调场景返回值）单独有标签", () => {
		expect(variableTypeLabel("unknown", "zh-cn")).toBe("未知");
		expect(variableTypeLabel("unknown", "en")).toBe("unknown");
	});
});
