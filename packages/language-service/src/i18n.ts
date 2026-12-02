import type { VariableValueType } from "@webgal/language-core";

export type SupportedLocale = "zh-CN" | "en";

const FALLBACK_LOCALE: SupportedLocale = "en";

/** BCP-47 标签 → 支持的语言（`zh`、`zh-cn`、`zh-CN`、`zh-Hans` … 都归到 zh-CN） */
export const normalizeLocale = (locale?: string): SupportedLocale => {
	const tag = (locale ?? "").toLowerCase();
	if (tag === "") {
		return FALLBACK_LOCALE;
	}
	return tag.split(/[-_]/)[0] === "zh" ? "zh-CN" : FALLBACK_LOCALE;
};

const VARIABLE_TYPE_LABELS: Record<
	SupportedLocale,
	Record<VariableValueType, string>
> = {
	"zh-CN": {
		number: "数字",
		boolean: "布尔值",
		string: "字符串",
		unknown: "未知"
	},
	en: {
		number: "number",
		boolean: "boolean",
		string: "string",
		unknown: "unknown"
	}
};

/** 变量类型标签（不含前导冒号与空格） */
export const variableTypeLabel = (
	type: VariableValueType,
	locale?: string
): string => VARIABLE_TYPE_LABELS[normalizeLocale(locale)][type];
