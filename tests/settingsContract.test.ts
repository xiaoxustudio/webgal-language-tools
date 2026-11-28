import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
	DEFAULT_WEBGAL_SETTINGS,
	IS_SHOW_HINT_MODES,
	type WebGalSettings
} from "@webgal/language-service";

/**
 * 仓库级契约测试：**配置项只有一个真相**。
 *
 * 同一组开关散落在三处：扩展 `package.json`（用户看到的默认值）、
 * 服务端默认值、客户端回退值。历史上它们互相打架（UI 默认 500、
 * 服务端按 1000 截断），而且没人会发现。这里把三处钉在一起：
 *
 * - 默认值：`@webgal/language-service` 的 `DEFAULT_WEBGAL_SETTINGS`
 * - 枚举值：`IS_SHOW_HINT_MODES`
 * - 扩展 `package.json` 的 `contributes.configuration` 必须与上面一致
 *
 * 放在仓库根目录而不是某个包里，是因为它检验的是**跨包**一致性，
 * 归任何一个包都会变成那个包的跨包耦合（见之前的跨包测试问题）。
 */

const EXTENSION_ROOT = fileURLToPath(
	new URL("../extension/vscode-extension/", import.meta.url)
);

const readJson = (relative: string): Record<string, unknown> =>
	JSON.parse(readFileSync(EXTENSION_ROOT + relative, "utf8")) as Record<
		string,
		unknown
	>;

const nls = readJson("package.nls.json") as Record<string, string>;

/** 解析 `%key%` 形式的 NLS 占位符（VS Code 在运行/打包时替换）。 */
const resolveNls = (value: unknown, path: string): unknown => {
	if (typeof value === "string") {
		const match = /^%(.*)%$/.exec(value);
		if (!match) {
			return value;
		}
		const key = match[1]!;
		const resolved = nls[key];
		expect(resolved, `${path} 引用了不存在的 NLS 键 %${key}%`).toBeTypeOf(
			"string"
		);
		return resolved;
	}
	if (Array.isArray(value)) {
		return value.map((item, index) => resolveNls(item, `${path}[${index}]`));
	}
	return value;
};

interface ConfigurationProperty {
	default?: unknown;
	enum?: unknown[];
	type: string;
}

const extensionPackage = readJson("package.json") as {
	contributes: {
		configuration: {
			properties: Record<string, ConfigurationProperty>;
		};
	};
};

const properties = extensionPackage.contributes.configuration.properties;

const propertyOf = (key: keyof WebGalSettings): ConfigurationProperty => {
	const name = `WebGalLanguageServer.${key}`;
	const property = properties[name];
	expect(property, `扩展 package.json 缺少配置项 ${name}`).toBeDefined();
	return property!;
};

describe("配置默认值的单一来源", () => {
	it("每个 WebGalSettings 字段都在扩展 package.json 里有对应配置项", () => {
		const declared = Object.keys(properties)
			.filter((name) => name.startsWith("WebGalLanguageServer."))
			.map((name) => name.slice("WebGalLanguageServer.".length))
			.sort();
		expect(declared).toEqual(
			Object.keys(DEFAULT_WEBGAL_SETTINGS).sort()
		);
	});

	it("数值 / 布尔默认值与 DEFAULT_WEBGAL_SETTINGS 一致", () => {
		for (const key of [
			"maxNumberOfProblems",
			"isShowWarning",
			"isShowImagePreview",
			"isShowSemanticHighlighting"
		] as const) {
			expect(
				resolveNls(propertyOf(key).default, key),
				`${key} 的默认值在扩展 package.json 与 language-service 之间不一致`
			).toBe(DEFAULT_WEBGAL_SETTINGS[key]);
		}
	});

	it("isShowHint 的枚举与 IS_SHOW_HINT_MODES 完全一致", () => {
		const property = propertyOf("isShowHint");
		expect(property.enum).toBeDefined();
		expect(
			resolveNls(property.enum, "isShowHint.enum")
		).toEqual([...IS_SHOW_HINT_MODES]);
	});

	it("isShowHint 的默认值是枚举成员之一，且等于唯一来源", () => {
		const resolved = resolveNls(
			propertyOf("isShowHint").default,
			"isShowHint.default"
		);
		expect(IS_SHOW_HINT_MODES).toContain(
			DEFAULT_WEBGAL_SETTINGS.isShowHint
		);
		expect(resolved).toBe(DEFAULT_WEBGAL_SETTINGS.isShowHint);
	});

	it("服务端默认值不另写数值（直接取自 language-service）", () => {
		const settingSource = readFileSync(
			new URL(
				"../packages/language-server/src/server/setting.ts",
				import.meta.url
			),
			"utf8"
		);
		expect(settingSource).toContain("DEFAULT_WEBGAL_SETTINGS");
		// 不许再出现第二个 1000/500 之类的硬编码默认值
		expect(settingSource).not.toMatch(/maxNumberOfProblems:\s*\d+/);
	});
});
