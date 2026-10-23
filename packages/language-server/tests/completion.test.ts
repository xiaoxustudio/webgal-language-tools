import { describe, expect, it } from "vitest";
import { Position } from "@volar/language-server";
import type { CompletionItem } from "@volar/language-server";
import { TextDocument } from "vscode-languageserver-textdocument";
import onCompletion from "../src/events/onCompletion";
import {
	buildScriptIndex,
	parseWebgalScript,
	type WebGalScript
} from "@webgal/language-core";
import type { WebGalHost } from "@webgal/language-service";

const trap = (name: string) => (): never => {
	throw new Error(
		`状态补全不应调用宿主 ${name}（client/goPropertyDoc 已删除）`
	);
};

const TRAP_HOST = {
	fs: {
		currentDirectory: trap("fs.currentDirectory"),
		join: trap("fs.join"),
		stat: trap("fs.stat"),
		findFile: trap("fs.findFile"),
		readDirectory: trap("fs.readDirectory")
	},
	resources: { list: trap("resources.list") },
	scenes: { list: trap("scenes.list") }
} as unknown as WebGalHost;

const provideCompletionItems = onCompletion(TRAP_HOST);

const complete = async (text: string) => {
	const document = TextDocument.create(
		"file:///game/scene/t.txt",
		"webgal",
		0,
		text
	);
	const script: WebGalScript = parseWebgalScript(document.getText());
	const lastLine = text.split("\n").length - 1;
	const items = await provideCompletionItems(
		document,
		Position.create(lastLine, text.split("\n")[lastLine].length),
		buildScriptIndex(script),
		script,
		"file:///game/scene/t.txt",
		false
	);
	return items as CompletionItem[];
};

const labelsOf = (items: CompletionItem[]) =>
	items.map((item) => item.label).sort();

describe("状态补全（服务端直接读 core 的状态树）", () => {
	it("`$stage.` 列出 stage 的成员，且不夹带 __WG$* 元数据", async () => {
		const labels = labelsOf(await complete("say:$stage."));

		expect(labels).toContain("bgm");
		expect(labels).toContain("bgName");
		expect(labels).toContain("figName");
		expect(labels.length).toBeGreaterThan(20);
		expect(labels.some((label) => label.startsWith("__WG$"))).toBe(false);
	});

	it("`$userData.` 走的是 userData 分支", async () => {
		const labels = labelsOf(await complete("say:$userData."));

		expect(labels).toContain("globalGameVar");
		expect(labels).not.toContain("bgm");
	});

	it("已输入的片段作为前缀过滤（`$stage.bg`）", async () => {
		const labels = labelsOf(await complete("say:$stage.bg"));

		expect(labels).toContain("bgm");
		expect(
			labels.every((label) => label.includes("bg")),
			`不该出现不匹配前缀的项：${labels.join(", ")}`
		).toBe(true);
	});

	it("路径已到叶子时不再给补全（避免把类型名当成员建议出去）", async () => {
		expect(await complete("say:$stage.bgm.src.")).toEqual([]);
	});

	it("未输入结尾点号时，最后一段只作为前缀过滤父节点的成员", async () => {
		expect(labelsOf(await complete("say:$stage.bgm.src"))).toEqual(["src"]);
	});

	it("路径不存在时不产出状态成员（回落到其它补全来源）", async () => {
		const labels = labelsOf(await complete("say:$stage.nope."));

		expect(labels).not.toContain("bgName");
	});

	it("补全项带文档说明（来自引擎类型的字段注释）", async () => {
		const items = await complete("say:$stage.bgm.ent");
		const enter = items.find((item) => item.label === "enter");

		expect(enter).toBeDefined();
		expect(enter!.documentation).toBeTruthy();
	});
});
