import { describe, expect, it } from "vitest";
import { WebGalProject } from "@webgal/language-core";
import {
	DEFAULT_WEBGAL_SETTINGS,
	type WebGalSettings
} from "@webgal/language-service";
import onInlayHint from "../src/events/onInlayHint";

const URI = "file:///game/scene/t.txt";

const CONFIG: WebGalSettings = {
	...DEFAULT_WEBGAL_SETTINGS,
	isShowHint: "变量名后"
};

const build = (text: string) => {
	const project = new WebGalProject();
	const document = project.update(URI, text);
	return { index: document.index, script: document.script };
};

describe("provideInlayHints：locale 透传", () => {
	it("zh-cn 出中文标签，两个声明指令都有提示", async () => {
		const { index, script } = build(
			["setVar:hp=1;", "getUserInput:who -title=名字;"].join("\n")
		);
		const hints = await onInlayHint(() => "zh-cn")(index, script, CONFIG);
		expect(hints.map((hint) => hint.label)).toEqual([": 数字", ": 字符串"]);
		expect(hints[0]).toMatchObject({
			kind: 1,
			paddingLeft: true,
			paddingRight: false,
			position: { line: 0, character: 9 }
		});
	});

	it("未提供 locale 时是英文", async () => {
		const { index, script } = build("setVar:hp=1;");
		const hints = await onInlayHint(() => undefined)(index, script, CONFIG);
		expect(hints[0]!.label).toBe(": number");
	});

	it("每次请求重新读取 locale（不在启动时冻结）", async () => {
		let locale: string | undefined = "en-US";
		const handler = onInlayHint(() => locale);
		const { index, script } = build("setVar:hp=1;");

		expect((await handler(index, script, CONFIG))[0]!.label).toBe(
			": number"
		);
		locale = "zh-cn";
		expect((await handler(index, script, CONFIG))[0]!.label).toBe(": 数字");
	});

	it("没有 index / script 时返回空数组", async () => {
		const handler = onInlayHint(() => "zh-cn");
		expect(await handler(undefined, undefined, CONFIG)).toEqual([]);
	});

	it("isShowHint=关闭 时返回空数组", async () => {
		const { index, script } = build("setVar:hp=1;");
		const hints = await onInlayHint(() => "zh-cn")(index, script, {
			...CONFIG,
			isShowHint: "关闭"
		});
		expect(hints).toEqual([]);
	});
});
