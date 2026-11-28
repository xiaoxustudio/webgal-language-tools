import type { VariableValueType } from "@webgal/language-core";

/**
 * InlayHint 等**用户可见文案**的本地化。
 *
 * 语言服务里大部分文案（诊断、悬停的说明）目前只有中文；但 InlayHint 的标签
 * 是紧贴在代码里的「`: number`」这种极短标记，跟着编辑器语言走才不会和
 * VS Code 界面语言打架，所以它是第一处做 i18n 的地方。
 *
 * locale 来自 LSP 的 `InitializeParams.locale`（VS Code 会发 `zh-cn` / `en`
 * 这类 BCP-47 标签）。这里只做「主语言」粒度：中文 / 英语，其余回退英语。
 */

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
