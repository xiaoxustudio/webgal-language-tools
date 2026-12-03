import { describe, expect, it } from "vitest";
import {
	getState,
	WebGALCommandPrefix,
	WebGALConfigMap,
	WebGALKeywords,
	WebGalProject,
	type WebGalScript
} from "@webgal/language-core";
import type { DocumentLinkCandidate } from "@webgal/language-core";
import type { WebGalHost, WebGalSettings } from "../src/host";
import { computeHover } from "../src/features/hover";

const URI = "file:///game/scene/start.txt";

const settings = (overrides: Partial<WebGalSettings> = {}): WebGalSettings => ({
	maxNumberOfProblems: 1000,
	isShowWarning: true,
	isShowHint: "变量名后",
	isShowImagePreview: true,
	isShowSemanticHighlighting: false,
	...overrides
});

const createHost = (
	files: Record<string, string[]> = { background: ["bg.webp"] }
): WebGalHost => ({
	fs: {
		async currentDirectory() {
			return "/game";
		},
		async join(path) {
			return path.replace(/\/{2,}/g, "/").replace(/\/$/, "");
		},
		async stat(path) {
			const relative = path.replace(/^\/?game\//, "");
			const hit = Object.entries(files).some(([dir, names]) =>
				names.some((name) => `${dir}/${name}` === relative)
			);
			return hit ? { isFile: true, isDirectory: false } : undefined;
		},
		async findFile() {
			return undefined;
		},
		async readDirectory() {
			return undefined;
		}
	},
	resources: {
		async list() {
			return [];
		}
	},
	scenes: {
		async list() {
			return {};
		}
	}
});

const prepare = (text: string) => {
	const project = new WebGalProject();
	return project.update(URI, text);
};

interface HoverOptions {
	text?: string;
	script?: WebGalScript;
	index?: ReturnType<typeof prepare>["index"];
	commandType?: string;
	uri?: string;
	sourceUri?: string;
	candidates?: DocumentLinkCandidate[];
	host?: WebGalHost;
	config?: WebGalSettings;
}

const hover = (offset: number, options: HoverOptions = {}) => {
	const text = options.text ?? "";
	return computeHover({
		text,
		script: options.script,
		index: options.index,
		offset,
		commandType: options.commandType ?? "",
		uri: options.uri ?? URI,
		sourceUri: options.sourceUri ?? options.uri ?? URI,
		candidates: options.candidates,
		host: options.host ?? createHost(),
		config: options.config ?? settings()
	});
};

describe("computeHover：参数文档", () => {
	it("多行语句：续行上的参数也能悬浮出文档", async () => {
		const text = ["changeBg:bg.webp", "  -next", "  -enter=fadeIn;"].join(
			"\n"
		);
		const document = prepare(text);
		const result = await hover(text.indexOf("-enter") + 1, {
			text,
			script: document.script,
			index: document.index,
			commandType: "changeBg"
		});
		expect(result?.kind).toBe("markdown");
		expect((result as { markdown: string }).markdown).toContain(
			"### enter"
		);
	});

	it("光标落在 flag 名字上时给出参数文档（AST 优先）", async () => {
		const text = "changeBg:bg.webp -when=a>1;";
		const document = prepare(text);
		const result = await hover(text.indexOf("when"), {
			text,
			script: document.script,
			index: document.index,
			commandType: "changeBg"
		});
		expect(result?.kind).toBe("markdown");
		if (result?.kind !== "markdown") return;
		expect(result.markdown.startsWith("### when")).toBe(true);
		expect(text.slice(result.span!.start, result.span!.end)).toBe("a>1");
	});

	it("没有 AST 时退回 `-xxx` 正则（旧实现的兜底路径）", async () => {
		const text = "changeBg:bg.webp -enter=fadeIn;";
		const result = await hover(text.indexOf("enter"), {
			text,
			commandType: "changeBg"
		});
		expect(result?.kind).toBe("markdown");
		if (result?.kind !== "markdown") return;
		expect(result.markdown.startsWith("### enter")).toBe(true);
		expect(text.slice(result.span!.start, result.span!.end)).toBe("enter");
	});

	it("对话文本里的 `a-b` 不会因为正则而误报参数文档", async () => {
		const text = "say:foo-bar;";
		const document = prepare(text);
		const result = await hover(text.indexOf("bar"), {
			text,
			script: document.script,
			index: document.index,
			commandType: "say"
		});
		expect(result).toBeUndefined();
	});
});

describe("computeHover：状态树文档", () => {
	it("`$stage.*` 命中时给出键名/类型/描述，区间覆盖整条路径", async () => {
		const text = "say:{$stage.bgm.volume};";
		const document = prepare(text);
		const offset = text.indexOf("$stage") + 8;
		const result = await hover(offset, {
			text,
			script: document.script,
			index: document.index,
			commandType: "say"
		});
		expect(result?.kind).toBe("markdown");
		if (result?.kind !== "markdown") return;
		expect(text.slice(result.span!.start, result.span!.end)).toBe(
			"$stage.bgm.volume"
		);
		const info = getState(["stage", "bgm", "volume"])!;
		expect(result.markdown).toContain(
			`\`${info.__WG$key ?? info.type?.key ?? ""}\``
		);
	});

	it("路径不存在时不产出 hover", async () => {
		const text = "say:{$stage.nope.nope};";
		const document = prepare(text);
		expect(
			await hover(text.indexOf("$stage") + 8, {
				text,
				script: document.script,
				index: document.index,
				commandType: "say"
			})
		).toBeUndefined();
	});
});

describe("computeHover：配置项与命令文档", () => {
	it("在 game/config.txt 里给出配置项说明", async () => {
		const text = "Game_name:新的游戏;";
		const result = await hover(text.indexOf("Game_name") + 2, {
			text,
			uri: "file:///game/config.txt"
		});
		expect(result?.kind).toBe("markdown");
		if (result?.kind !== "markdown") return;
		expect(result.markdown.startsWith("**Game_name**")).toBe(true);
		expect(result.markdown).toContain(WebGALConfigMap.Game_name!.desc);
	});

	it("光标落在命令名上时给出命令文档（无 range）", async () => {
		const text = "changeBg:bg.webp;";
		const document = prepare(text);
		const result = await hover(2, {
			text,
			script: document.script,
			index: document.index,
			commandType: "changeBg"
		});
		expect(result?.kind).toBe("markdown");
		if (result?.kind !== "markdown") return;
		expect(result.span).toBeUndefined();
		expect(result.markdown).toContain("### changeBg");
		expect(result.markdown).toContain(`${WebGALCommandPrefix}changeBg`);
		expect(result.markdown).toContain(
			(WebGALKeywords.changeBg.documentation as string).replace(
				/\t+/g,
				""
			)
		);
	});
});

describe("computeHover：变量文档", () => {
	const text = ["; 血量", "setVar:hp=10;", "say:{hp};"].join("\n");

	it("给出前置注释、定义位置与语句原文", async () => {
		const document = prepare(text);
		const result = await hover(text.indexOf("{hp}") + 1, {
			text,
			script: document.script,
			index: document.index,
			commandType: "say"
		});
		expect(result?.kind).toBe("markdown");
		if (result?.kind !== "markdown") return;
		expect(result.markdown).toContain("### hp");
		expect(result.markdown).toContain(" 血量");
		expect(result.markdown).toContain("Position: 2,8");
		expect(result.markdown).toContain("setVar:hp=10;");
	});

	it("取最后一次定义（同名变量多次赋值）", async () => {
		const multi = ["setVar:hp=1;", "setVar:hp=2;", "say:{hp};"].join("\n");
		const document = prepare(multi);
		const result = await hover(multi.indexOf("{hp}") + 1, {
			text: multi,
			script: document.script,
			index: document.index,
			commandType: "say"
		});
		if (result?.kind !== "markdown") throw new Error("expected markdown");
		expect(result.markdown).toContain("Position: 2,8");
		expect(result.markdown).toContain("setVar:hp=2;");
	});

	it("未定义的变量不产出 hover", async () => {
		const text = "say:{nope};";
		const document = prepare(text);
		expect(
			await hover(text.indexOf("{nope}") + 1, {
				text,
				script: document.script,
				index: document.index,
				commandType: "say"
			})
		).toBeUndefined();
	});
});

describe("computeHover：图片预览", () => {
	const text = "changeBg:bg.webp;";
	const candidates: DocumentLinkCandidate[] = [
		{
			line: 0,
			start: "changeBg:".length,
			end: "changeBg:bg.webp".length,
			text: "bg.webp",
			command: "changeBg"
		}
	];

	it("命中图片且宿主能解析时返回 image-preview 与候选区间", async () => {
		const document = prepare(text);
		const result = await hover(text.indexOf("bg.webp") + 2, {
			text,
			script: document.script,
			index: document.index,
			commandType: "changeBg",
			candidates
		});
		expect(result).toEqual({
			kind: "image-preview",
			path: "/game/background/bg.webp",
			span: { start: 9, end: 16 }
		});
	});

	it("图片在后续行时 span 用文档绝对偏移（不是列号）", async () => {
		const multiLine = ["label:start;", "changeBg:bg.webp;"].join("\n");
		const document = prepare(multiLine);
		const candidatesOnLine1: DocumentLinkCandidate[] = [
			{
				line: 1,
				start: "changeBg:".length,
				end: "changeBg:bg.webp".length,
				text: "bg.webp",
				command: "changeBg"
			}
		];
		const result = await hover(multiLine.indexOf("bg.webp") + 2, {
			text: multiLine,
			script: document.script,
			index: document.index,
			commandType: "changeBg",
			candidates: candidatesOnLine1
		});
		expect(result?.kind).toBe("image-preview");
		expect(
			multiLine.slice(result!.span!.start, result!.span!.end)
		).toBe("bg.webp");
	});

	it("关闭图片预览时跳过这一支（回落到参数/命令文档）", async () => {
		const document = prepare(text);
		const result = await hover(text.indexOf("bg.webp") + 2, {
			text,
			script: document.script,
			index: document.index,
			commandType: "changeBg",
			candidates,
			config: settings({ isShowImagePreview: false })
		});
		expect(result).toBeUndefined();
	});

	it("宿主解析不到文件时不产出预览", async () => {
		const document = prepare(text);
		const result = await hover(text.indexOf("bg.webp") + 2, {
			text,
			script: document.script,
			index: document.index,
			commandType: "changeBg",
			candidates,
			host: createHost({ background: [] })
		});
		expect(result).toBeUndefined();
	});
});

describe("computeHover：状态树的「分支节点」", () => {
	const hoverState = async (statement: string) => {
		const text = `say:{${statement}};`;
		const document = prepare(text);
		const result = await hover(text.indexOf("$"), {
			text,
			script: document.script,
			index: document.index,
			commandType: "say"
		});
		expect(result?.kind).toBe("markdown");
		return result?.kind === "markdown" ? result.markdown : "";
	};

	it("中间分支（$stage.bgm）：给出描述与子项，不出现 undefined", async () => {
		const markdown = await hoverState("$stage.bgm");
		expect(markdown).not.toContain("undefined");
		expect(markdown).toContain("### $stage.bgm");
		expect(markdown).toContain("子项：src、enter、volume");
	});

	it("叶节点保持原有信息：类型 + 描述", async () => {
		const markdown = await hoverState("$stage.bgm.volume");
		expect(markdown).toContain("### $stage.bgm.volume");
		expect(markdown).toContain("`number`");
		expect(markdown).toContain("音量调整");
	});

	it("数组节点展示元素类型", async () => {
		const markdown = await hoverState("$stage.freeFigure");
		expect(markdown).not.toContain("undefined");
		expect(markdown).toContain("Array<IFreeFigure>");
	});

	it("$userData 的中间分支同样不出现 undefined", async () => {
		const markdown = await hoverState("$userData.optionData");
		expect(markdown).not.toContain("undefined");
		expect(markdown).toContain("### $userData.optionData");
		expect(markdown).toMatch(/子项：|共 \d+ 个子项/);
	});

	it("顶层接口（$stage）给出接口说明与子项数量", async () => {
		const markdown = await hoverState("$stage");
		expect(markdown).not.toContain("undefined");
		expect(markdown).toContain("### $stage");
		expect(markdown).toMatch(/子项：|共 \d+ 个子项/);
	});
});

describe("computeHover：边界", () => {
	it("落在普通对话文本上没有 hover", async () => {
		const text = "say:你好世界;";
		const document = prepare(text);
		expect(
			await hover(text.indexOf("你好") + 1, {
				text,
				script: document.script,
				index: document.index,
				commandType: "say"
			})
		).toBeUndefined();
	});

	it("offset 越界时安全返回 undefined", async () => {
		expect(await hover(999, { text: "say:a;" })).toBeUndefined();
	});
});
