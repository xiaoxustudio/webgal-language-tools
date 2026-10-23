import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import {
	LanguageServerSettings,
	defaultFeatureOptions,
	defaultSettings,
	mergeSettingsWithDefaults
} from "../src/server/setting";
import type { WebGalSettings } from "../src/types";

const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));

const readCode = (relative: string) =>
	readFileSync(join(PACKAGE_ROOT, relative), "utf8")
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/\/\/[^\n]*/g, "");

describe("配置单一路径", () => {
	it("初始快照就是默认值，且已冻结", () => {
		const settings = new LanguageServerSettings();
		expect(settings.snapshot).toEqual(defaultSettings);
		expect(Object.isFrozen(settings.snapshot)).toBe(true);
		expect(Object.isFrozen(settings.getFeatureOptions())).toBe(true);
		expect(Object.isFrozen(settings.clientCapabilities)).toBe(true);
	});

	it("updateSettings 与默认值合并，缺省字段不会丢", () => {
		const settings = new LanguageServerSettings();
		settings.updateSettings({ maxNumberOfProblems: 7 });
		expect(settings.snapshot).toEqual({
			...defaultSettings,
			maxNumberOfProblems: 7
		});
	});

	it("updateSettings 忽略 undefined，不会覆盖默认值", () => {
		expect(
			mergeSettingsWithDefaults({
				isShowWarning: undefined,
				isShowHint: "关闭"
			})
		).toEqual({ ...defaultSettings, isShowHint: "关闭" });
	});

	it("快照是拷贝而非别名：改入参、发新配置都动不到已发出的快照", () => {
		const settings = new LanguageServerSettings();

		const input: Partial<WebGalSettings> = { isShowWarning: false };
		settings.updateSettings(input);
		const first = settings.snapshot;

		input.isShowWarning = true;
		expect(first.isShowWarning).toBe(false);

		settings.updateSettings({ maxNumberOfProblems: 5 });
		expect(first.isShowWarning).toBe(false);
		expect(first.maxNumberOfProblems).toBe(
			defaultSettings.maxNumberOfProblems
		);
		expect(settings.snapshot).not.toBe(first);
		expect(settings.snapshot.maxNumberOfProblems).toBe(5);
	});

	it("拉取式配置 API 与 TTL 缓存已从原型与实例上彻底移除", () => {
		const removedMethods = [
			"getDocumentSettings",
			"clearDocumentSettings",
			"removeDocumentSettings",
			"setGlobalSettings"
		];
		const prototype = LanguageServerSettings.prototype as unknown as Record<
			string,
			unknown
		>;
		for (const name of removedMethods) {
			expect(prototype[name], `${name} 应已删除`).toBeUndefined();
		}

		const settings = new LanguageServerSettings();
		for (const field of [
			"cachedConfig",
			"cachedAt",
			"clientSettingsVersion",
			"globalSettings"
		]) {
			expect(field in settings, `${field} 应已删除`).toBe(false);
		}
	});

	it("能力位只记录、不参与配置控制流：默认全 false，记录后反映客户端声明", () => {
		const settings = new LanguageServerSettings();
		expect(settings.clientCapabilities).toEqual({
			hasConfigurationCapability: false,
			hasWorkspaceFolderCapability: false,
			hasDiagnosticRelatedInformationCapability: false
		});

		settings.applyClientCapabilities({
			capabilities: {
				workspace: { configuration: true, workspaceFolders: true },
				textDocument: {
					publishDiagnostics: { relatedInformation: true }
				}
			}
		} as never);
		expect(settings.clientCapabilities).toEqual({
			hasConfigurationCapability: true,
			hasWorkspaceFolderCapability: true,
			hasDiagnosticRelatedInformationCapability: true
		});
		expect(settings.snapshot).toEqual(defaultSettings);
	});

	it("featureOptions 是独立于配置的一路，且同样不可变", () => {
		const settings = new LanguageServerSettings();
		expect(settings.getFeatureOptions()).toEqual(defaultFeatureOptions);
		settings.setFeatureOptions({ hover: false });
		expect(settings.getFeatureOptions().hover).toBe(false);
		expect(settings.getFeatureOptions().completion).toBe(true);
		expect(settings.snapshot).toEqual(defaultSettings);
	});
});

describe("配置单一路径的回归守卫", () => {
	it("setting.ts 不再有 getConfiguration 分支 / TTL 缓存 / 版本计数器", () => {
		const code = readCode("src/server/setting.ts");
		expect(code).not.toMatch(/getConfiguration/);
		expect(code).not.toMatch(/CACHE_TTL/);
		expect(code).not.toMatch(/clientSettingsVersion/);
		expect(code).not.toMatch(/cachedConfig/);
	});

	it("onDid.ts 只保留 webgal/updateConfiguration 一条入口", () => {
		const code = readCode("src/events/onDid.ts");
		expect(code).not.toMatch(/onDidChangeConfiguration/);
		expect(code).not.toMatch(/didChangeConfiguration/);
		expect(code).toMatch(/updateSettings\(/);
	});
});
