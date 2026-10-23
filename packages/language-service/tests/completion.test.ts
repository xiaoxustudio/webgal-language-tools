import { describe, expect, it } from "vitest";
import { WebGalProject } from "@webgal/language-core";
import type { WebGalHost } from "../src/host";
import { computeCompletionItems } from "../src/features/completion";

const URI = "file:///game/scene/start.txt";

interface HostCalls {
	resources: { type: string; subDir: string | undefined }[];
}

const createHost = (
	entries: { name: string; isDirectory: boolean }[] = []
): { host: WebGalHost; calls: HostCalls } => {
	const calls: HostCalls = { resources: [] };
	const host: WebGalHost = {
		fs: {
			async currentDirectory() {
				return "/game";
			},
			async join(path) {
				return path;
			},
			async stat() {
				return undefined;
			},
			async findFile() {
				return undefined;
			},
			async readDirectory() {
				return undefined;
			}
		},
		resources: {
			async list(type, subDir) {
				calls.resources.push({ type, subDir });
				return entries;
			}
		},
		scenes: {
			async list() {
				return {};
			}
		}
	};
	return { host, calls };
};

interface Options {
	uri?: string;
	index?: ReturnType<typeof prepare>["index"];
	script?: ReturnType<typeof prepare>["script"];
	host?: WebGalHost;
	enableResourceCompletion?: boolean;
}

const prepare = (text: string) => {
	const project = new WebGalProject();
	return project.update(URI, text);
};

const complete = (text: string, offset: number, options: Options = {}) =>
	computeCompletionItems({
		text,
		script: options.script,
		index: options.index,
		offset,
		uri: options.uri ?? URI,
		enableResourceCompletion: options.enableResourceCompletion ?? true,
		host: options.host ?? createHost().host
	});

const labels = (items: { label: string }[]) => items.map((item) => item.label);

describe("computeCompletionItems：命令名与收尾项", () => {
	it("光标前是合法命令名前缀时给出命令补全，并以 $stage / $userData 收尾", async () => {
		const text = "cha";
		const items = await complete(text, text.length, prepare(text));
		expect(labels(items)).toContain("changeBg");
		expect(labels(items)).toContain("changeFigure");
		expect(labels(items).slice(-2)).toEqual(["$stage", "$userData"]);
	});

	it("光标前不是命令名前缀时不给命令补全（只留收尾项）", async () => {
		const text = "changeBg:bg.png;";
		const items = await complete(text, text.length, prepare(text));
		expect(labels(items)).toEqual(["$stage", "$userData"]);
	});
});

describe("computeCompletionItems：flag 段", () => {
	it("输入 `-` 时只给参数，按 label 去重且不再追加 $stage / $userData", async () => {
		const text = "changeBg:bg.png -";
		const items = await complete(text, text.length, prepare(text));
		const names = labels(items);
		expect(names).toContain("when");
		expect(names).toContain("enter");
		expect(names).toContain("exit");
		expect(names.filter((name) => name === "when")).toHaveLength(1);
		expect(names).not.toContain("$stage");
	});

	it("changeFigureDiff 给出差分参数，且不带 changeFigure 的动画参数", async () => {
		const text = "changeFigureDiff:hero/smile.png -";
		const items = await complete(text, text.length, prepare(text));
		const names = labels(items);
		expect(names).toContain("id");
		expect(names).toContain("mouthOpen");
		expect(names).toContain("animationFlag");
		expect(names).not.toContain("enter");
		expect(names).not.toContain("zIndex");
	});
});

describe("computeCompletionItems：状态树段", () => {
	it("`$stage.` 列出成员，替换区间从最后一个点之后开始", async () => {
		const text = "say:{$stage.";
		const items = await complete(text, text.length, prepare(text));
		expect(items.length).toBeGreaterThan(0);
		expect(items.every((item) => item.replaceSpan)).toBe(true);
		expect(items[0]!.replaceSpan!.start).toBe(text.lastIndexOf(".") + 1);
		expect(items[0]!.replaceSpan!.end).toBe(text.length);
		expect(labels(items)).not.toContain("$stage");
	});

	it("路径已到叶子（单个属性值）时不再给补全", async () => {
		const text = "say:{$stage.bgm.volume.";
		const items = await complete(text, text.length, prepare(text));
		expect(items).toEqual([]);
	});

	it("输入到某个成员名时按前缀过滤出该成员（不是叶子）", async () => {
		const text = "say:{$stage.bgm.volume";
		const items = await complete(text, text.length, prepare(text));
		expect(labels(items)).toEqual(["volume"]);
	});
});

describe("computeCompletionItems：资源段", () => {
	it("按命令的资源类型请求目录，过滤隐藏项并区分文件/目录", async () => {
		const text = "changeBg:";
		const { host, calls } = createHost([
			{ name: "bg.webp", isDirectory: false },
			{ name: "sub", isDirectory: true },
			{ name: ".hidden", isDirectory: false }
		]);
		const items = await complete(text, text.length, {
			...prepare(text),
			host
		});
		expect(calls.resources).toEqual([
			{ type: "background", subDir: undefined }
		]);
		expect(labels(items)).toEqual(["bg.webp", "sub"]);
		expect(items.map((item) => item.kind)).toEqual([17, 19]);
		expect(labels(items)).not.toContain("$stage");
	});

	it("资源结果为空时回退到基础补全", async () => {
		const text = "changeBg:";
		const { host } = createHost([]);
		const items = await complete(text, text.length, {
			...prepare(text),
			host
		});
		expect(labels(items)).toContain("$stage");
	});

	it("关闭资源补全时不请求宿主，直接走基础补全", async () => {
		const text = "changeBg:";
		const { host, calls } = createHost([
			{ name: "bg.webp", isDirectory: false }
		]);
		const items = await complete(text, text.length, {
			...prepare(text),
			host,
			enableResourceCompletion: false
		});
		expect(calls.resources).toEqual([]);
		expect(labels(items)).toContain("$stage");
	});

	it("动画参数（-enter=）请求 animation 目录，并去掉 .json 后缀", async () => {
		const text = "changeBg:bg.png -enter=";
		const { host, calls } = createHost([
			{ name: "fadeIn.json", isDirectory: false },
			{ name: "animationTable.json", isDirectory: false },
			{ name: "nested", isDirectory: true }
		]);
		const items = await complete(text, text.length, {
			...prepare(text),
			host
		});
		expect(calls.resources).toEqual([
			{ type: "animation", subDir: undefined }
		]);
		expect(labels(items)).toEqual(["fadeIn", "nested/"]);
	});

	it("changeFigureDiff 走立绘资源目录", async () => {
		const text = "changeFigureDiff:";
		const { host, calls } = createHost([
			{ name: "hero", isDirectory: true }
		]);
		const items = await complete(text, text.length, {
			...prepare(text),
			host
		});
		expect(calls.resources).toEqual([
			{ type: "figure", subDir: undefined }
		]);
		expect(labels(items)).toEqual(["hero"]);
	});
});

describe("computeCompletionItems：变量段", () => {
	it("已定义变量按输入片段过滤，文档取最后一次定义", async () => {
		const text = ["; 血量", "setVar:heal=1;", "he"].join("\n");
		const items = await complete(text, text.length, prepare(text));
		const variable = items.find((item) => item.label === "heal");
		expect(variable).toMatchObject({ kind: 6, documentation: " 血量" });
	});

	it("没有 AST 时也能给出收尾项（不抛错）", async () => {
		const items = await complete("say:", 4, {});
		expect(labels(items)).toContain("$stage");
	});
});

describe("computeCompletionItems：配置文件", () => {
	it("只补配置键，带 Snippet 插入文本", async () => {
		const text = "Ga";
		const items = await complete(text, text.length, {
			uri: "file:///game/config.txt"
		});
		const gameName = items.find((item) => item.label === "Game_name");
		expect(gameName).toMatchObject({
			insertText: "Game_name:$1;",
			insertTextFormat: 2
		});
		expect(labels(items)).not.toContain("$stage");
	});
});
