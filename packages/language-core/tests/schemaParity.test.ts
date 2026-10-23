import { describe, expect, it } from "vitest";
import {
	argsMap,
	COMMAND_RESOURCE_TYPE,
	commandType,
	EXT_RESOURCE_TYPE,
	getTypeDirectory,
	globalArgs,
	guessResourceType,
	parseWebgalScript,
	POSITIONAL_RESOURCE_TYPE,
	RESOURCE_EXTENSIONS,
	RESOURCE_FILE_EXTENSIONS,
	RESOURCE_TYPES,
	WebgGALKeywordsCompletionMap,
	WebGALKeywords,
	WebGALKeywordsKeys
} from "../src";
import type { CommandNameSpecial } from "../src";
import {
	OFFICIAL_ADD_NEXT_ARG_LIST,
	OFFICIAL_COMMAND_TYPE_MEMBERS,
	OFFICIAL_PARSER_VERSION,
	OFFICIAL_SCRIPT_CONFIG,
	OFFICIAL_VOICE_SHORTHAND_EXTS
} from "./officialCommandTable";
import {
	OFFICIAL_DOC_ARGS,
	OFFICIAL_ENGINE_ARGS,
	OFFICIAL_ENGINE_COMMIT,
	OFFICIAL_GLOBAL_ARGS
} from "./officialCommandArgs";

const memberNames = (record: object) =>
	Object.keys(record).filter((key) => Number.isNaN(Number(key)));

const ourCommandTypes = new Set(memberNames(commandType));

const ourScriptStrings = new Set<string>([
	...Object.keys(WebGALKeywords),
	...ourCommandTypes
]);

const officialScriptStrings = new Set(
	OFFICIAL_SCRIPT_CONFIG.map(([scriptString]) => scriptString)
);
const officialCommandTypes = new Set<string>(OFFICIAL_COMMAND_TYPE_MEMBERS);

const missing = (a: Set<string>, b: Set<string>) =>
	[...a].filter((item) => !b.has(item)).sort();

describe("schema parity：与官方命令表对齐", () => {
	it(`快照来自 webgal-parser v${OFFICIAL_PARSER_VERSION}`, () => {
		expect(OFFICIAL_PARSER_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
	});

	it("官方每个用户可书写的命令名，我们都能识别", () => {
		expect(missing(officialScriptStrings, ourScriptStrings)).toEqual([]);
	});

	it("官方 enum commandType 的成员，我们一个不少", () => {
		expect(missing(officialCommandTypes, ourCommandTypes)).toEqual([]);
	});

	it("我们不自造官方没有的命令（方向干净）", () => {
		expect(missing(ourCommandTypes, officialCommandTypes)).toEqual([]);
	});

	it("官方的枚举成员数与可书写命令名数本就不等，差异是已知的两类", () => {
		expect(missing(officialCommandTypes, officialScriptStrings)).toEqual([
			"comment",
			"pixi",
			"video"
		]);
		expect(missing(officialScriptStrings, officialCommandTypes)).toEqual([
			"pixiPerform",
			"playVideo"
		]);
	});

	it("官方 ADD_NEXT_ARG_LIST 里的命令我们全都认识", () => {
		const scriptStringOf = new Map(
			OFFICIAL_SCRIPT_CONFIG.map(([scriptString, type]) => [
				type,
				scriptString
			])
		);
		const unknown = OFFICIAL_ADD_NEXT_ARG_LIST.map(
			(type) => scriptStringOf.get(type) ?? type
		).filter((scriptString) => !ourScriptStrings.has(scriptString));
		expect(unknown).toEqual([]);
	});

	it("-when / -next / -continue 作为全局参数追加，而非逐条声明", () => {
		expect(globalArgs.map((arg) => arg.label)).toEqual([
			"when",
			"next",
			"continue"
		]);
	});
});

describe("return 命令：官方有、本仓库此前缺失", () => {
	it("已登记进 commandType 与 WebGALKeywords，不再退化成 say", () => {
		expect(ourCommandTypes.has("return")).toBe(true);
		expect(WebGALKeywordsKeys).toContain("return");
		expect(WebGALKeywords.return.type).toBe(commandType.return);
		expect(WebGALKeywords.return.type).not.toBe(commandType.say);
		expect(WebGALKeywords.return.documentation).toContain("callScene");
	});

	it("return; 解析成 return 语句而不是对话，且不报语法错误", () => {
		const script = parseWebgalScript("return;");
		expect(script.statements).toHaveLength(1);
		expect(script.statements[0].command).toBe("return");
		expect(script.statements[0].hasColon).toBe(false);
		expect(script.syntaxErrors).toEqual([]);
	});

	it("return:true -when=<表达式>; 的返回值与 -when 都被解析", () => {
		const [statement] = parseWebgalScript(
			"return:true -when=key_count>0;"
		).statements;
		expect(statement.command).toBe("return");
		expect(statement.hasColon).toBe(true);
		expect(statement.body).toBe("true -when=key_count>0");
		const positional = statement.args.find(
			(arg) => arg.kind === "positional"
		);
		expect(positional?.value).toMatchObject({
			kind: "literal",
			text: "true"
		});
		const when = statement.args.find(
			(arg) => arg.kind === "flag" && arg.name === "when"
		);
		expect(when?.value.kind).toBe("expression");
	});

	it("callScene 声明了 -writeReturnTo，用来接住返回值", () => {
		expect(WebGALKeywords.callScene.args).toContain(argsMap.writeReturnTo);
	});
});

describe("changeFigureDiff：webgal-parser 4.6.5 新增", () => {
	it("已登记进 commandType 与 WebGALKeywords，不再退化成 say", () => {
		expect(ourCommandTypes.has("changeFigureDiff")).toBe(true);
		expect(WebGALKeywordsKeys).toContain("changeFigureDiff");
		expect(WebGALKeywords.changeFigureDiff.type).toBe(
			commandType.changeFigureDiff
		);
		expect(WebGALKeywords.changeFigureDiff.type).not.toBe(commandType.say);
	});

	it("语句内容按立绘路径解析，并登记为 figure 资源", () => {
		const [statement] = parseWebgalScript(
			"changeFigureDiff:hero/smile.png -id=hero;"
		).statements;
		expect(statement.command).toBe("changeFigureDiff");
		expect(
			statement.args.find((arg) => arg.kind === "positional")?.value
		).toMatchObject({
			kind: "resource",
			resourceType: "figure",
			path: "hero/smile.png"
		});
		expect(COMMAND_RESOURCE_TYPE.changeFigureDiff).toBe("figure");
		expect(POSITIONAL_RESOURCE_TYPE.changeFigureDiff).toBe("figure");
	});

	it("参数表覆盖官方文档列出的全部差分参数", () => {
		const labels = WebGALKeywords.changeFigureDiff.args.map((arg) =>
			String(arg.label)
		);
		for (const param of OFFICIAL_DOC_ARGS.changeFigureDiff ?? []) {
			expect(labels, param).toContain(param);
		}
	});
});

describe("say 的语音音量参数", () => {
	it("官方文档的 -volume 已登记，补全与悬浮都能命中", () => {
		expect(WebGALKeywords.say.args).toContain(argsMap.volume);
		expect(OFFICIAL_DOC_ARGS.say).toContain("volume");
	});
});

describe("资源表：单一声明式来源", () => {
	it("每类资源都有扩展名声明，且没有多余的类型", () => {
		expect(Object.keys(RESOURCE_EXTENSIONS).sort()).toEqual(
			[...RESOURCE_TYPES].sort()
		);
	});

	it("EXT_RESOURCE_TYPE 的每一项都出现在对应类型的扩展名列表里", () => {
		const bad = Object.entries(EXT_RESOURCE_TYPE)
			.filter(
				([ext, type]) =>
					!RESOURCE_EXTENSIONS[type].includes(ext.toLowerCase())
			)
			.map(([ext, type]) => `${ext} -> ${type}`);
		expect(bad).toEqual([]);
	});

	it("RESOURCE_FILE_EXTENSIONS 就是各类型扩展名的并集", () => {
		const union = new Set<string>();
		for (const type of RESOURCE_TYPES) {
			for (const ext of RESOURCE_EXTENSIONS[type]) {
				union.add(ext);
			}
		}
		expect([...RESOURCE_FILE_EXTENSIONS].sort()).toEqual([...union].sort());
	});

	it("COMMAND_RESOURCE_TYPE 的每个键都是已识别的命令名", () => {
		expect(
			missing(
				new Set(Object.keys(COMMAND_RESOURCE_TYPE)),
				ourScriptStrings
			)
		).toEqual([]);
	});

	it("POSITIONAL_RESOURCE_TYPE 就是 COMMAND_RESOURCE_TYPE 剔掉 scene", () => {
		const expected = Object.entries(COMMAND_RESOURCE_TYPE)
			.filter(([, type]) => type !== "scene")
			.map(([name]) => name)
			.sort();
		expect(Object.keys(POSITIONAL_RESOURCE_TYPE).sort()).toEqual(expected);
		expect(Object.values(POSITIONAL_RESOURCE_TYPE)).not.toContain("scene");
	});

	it("guessResourceType：认得已知扩展名，认不出时退回 background", () => {
		expect(guessResourceType("a/b/bg.png")).toBe("background");
		expect(guessResourceType("bg.MP4")).toBe("video");
		expect(guessResourceType("v1.opus")).toBe("bgm");
		expect(guessResourceType("start.txt")).toBe("scene");
		expect(guessResourceType("no-extension")).toBe("background");
	});

	it("getTypeDirectory：精确匹配优先，否则模糊匹配，最后退回 scene", () => {
		expect(getTypeDirectory("changeBg", "movie.mp4")).toBe("background");
		expect(getTypeDirectory("changeBg", "bg.png")).toBe("background");
		expect(getTypeDirectory("playEffect", "v1.opus")).toBe("vocal");
		expect(getTypeDirectory("callScene", "chapter-1.txt")).toBe("scene");
		expect(getTypeDirectory("unknownCmd", "bg.png")).toBe("background");
		expect(getTypeDirectory("unknownCmd", "thing.xyz")).toBe("scene");
	});
});

describe("语音简写扩展名：官方含 .opus，本仓库此前漏了", () => {
	it("官方全部简写扩展名都在 vocal 与 bgm 资源表里", () => {
		for (const ext of OFFICIAL_VOICE_SHORTHAND_EXTS) {
			expect(RESOURCE_EXTENSIONS.vocal, ext).toContain(ext);
			expect(RESOURCE_EXTENSIONS.bgm, ext).toContain(ext);
			expect(RESOURCE_FILE_EXTENSIONS, ext).toContain(ext);
		}
	});

	it("每个官方简写扩展名都能被解析成资源值，而不是空字面量", () => {
		for (const ext of OFFICIAL_VOICE_SHORTHAND_EXTS) {
			const value = parseWebgalScript(
				`say:hi -v1.${ext};`
			).statements[0].args.find((arg) => arg.kind === "flag")?.value;
			expect(value, ext).toMatchObject({
				kind: "resource",
				path: `v1.${ext}`
			});
		}
	});

	it("简写正则由资源表生成：表里没有的扩展名不再被当成资源", () => {
		for (const ext of ["gif", "bmp", "svg", "xyz"]) {
			const value = parseWebgalScript(
				`say:hi -v1.${ext};`
			).statements[0].args.find((arg) => arg.kind === "flag")?.value;
			expect(value?.kind, ext).not.toBe("resource");
		}
	});
});

describe("argsMap：参数表自身的自洽性", () => {
	it("每个参数的 insertText 以自己的 label（WebGAL flag 名）开头", () => {
		const bad = Object.entries(argsMap)
			.filter(
				([, arg]) =>
					String(arg.label) === "" ||
					!String(arg.insertText).startsWith(arg.label)
			)
			.map(
				([key, arg]) =>
					`${key}: label=${arg.label}, insertText=${String(arg.insertText)}`
			);
		expect(bad).toEqual([]);
	});

	it("同一条命令的 args 里不出现重复的 flag 名", () => {
		const duplicated: string[] = [];
		for (const [command, config] of Object.entries(WebGALKeywords)) {
			const seen = new Set<string>();
			for (const arg of config.args) {
				if (seen.has(arg.label)) {
					duplicated.push(`${command}: ${arg.label}`);
				}
				seen.add(arg.label);
			}
		}
		expect(duplicated).toEqual([]);
	});

	it("getUserInput 的 ruleText 与 ruleButtonText 都在，且各出现一次", () => {
		const labels = WebGALKeywords.getUserInput.args.map((arg) => arg.label);
		expect(labels).toContain("ruleText");
		expect(labels).toContain("ruleButtonText");
		expect(labels.filter((label) => label === "ruleText")).toHaveLength(1);
	});

	it("argsMap 里没有「没被任何命令引用」的死配置", () => {
		const referenced = new Set<unknown>([
			...globalArgs,
			...Object.values(WebGALKeywords).flatMap((cfg) => [...cfg.args])
		]);
		const orphans = Object.entries(argsMap)
			.filter(([, arg]) => !referenced.has(arg))
			.map(([key, arg]) => `${key}（-${arg.label}）`);
		expect(orphans).toEqual([]);
	});
});

describe("CommandNameSpecial：由命令表派生，不从枚举手写", () => {
	it("表名 ≠ 枚举名的那两条，必须在类型里", () => {
		const playVideo: CommandNameSpecial = "playVideo";
		const pixiPerform: CommandNameSpecial = "pixiPerform";
		expect([playVideo, pixiPerform]).toEqual(["playVideo", "pixiPerform"]);
	});

	it("不在命令表里的名字，类型层必须拒绝", () => {
		// @ts-expect-error setFilter 不在命令表
		const a: CommandNameSpecial = "setFilter";
		// @ts-expect-error chooseLabel 不在命令表
		const b: CommandNameSpecial = "chooseLabel";
		// @ts-expect-error if 不在命令表
		const c: CommandNameSpecial = "if";
		// @ts-expect-error comment 没有用户可书写的命令名
		const d: CommandNameSpecial = "comment";
		// @ts-expect-error video 是引擎枚举名
		const e: CommandNameSpecial = "video";
		// @ts-expect-error pixi 是引擎枚举名
		const f: CommandNameSpecial = "pixi";
		expect([a, b, c, d, e, f]).toHaveLength(6);
	});

	it("运行期：表键就是用户书写的命令名（key === label）", () => {
		expect(WebGALKeywordsKeys).toEqual(Object.keys(WebGALKeywords));
		const mismatched = Object.entries(WebGALKeywords)
			.filter(([key, cfg]) => (cfg as { label?: string }).label !== key)
			.map(([key]) => key);
		expect(mismatched).toEqual([]);
	});
});

describe("命令表自身的结构完整性", () => {
	const entries = Object.entries(WebGALKeywords);

	const docText = (doc: unknown): string => {
		if (typeof doc === "string") return doc;
		if (doc && typeof doc === "object" && !Array.isArray(doc)) {
			const value = (doc as { value?: unknown }).value;
			if (typeof value === "string") return value;
		}
		return "";
	};

	it("每条命令的 type 都是 commandType 的成员", () => {
		const bad = entries
			.filter(([, cfg]) => typeof commandType[cfg.type] !== "string")
			.map(([key, cfg]) => `${key}: type=${String(cfg.type)}`);
		expect(bad).toEqual([]);
	});

	it("每条命令都有非空 desc，且 args 是非空数组", () => {
		const bad = entries.map(([key, cfg]) => {
			const problems: string[] = [];
			if (typeof cfg.desc !== "string" || cfg.desc.trim() === "") {
				problems.push("desc 为空");
			}
			if (!Array.isArray(cfg.args) || cfg.args.length === 0) {
				problems.push("args 为空");
			}
			return problems.length ? `${key}: ${problems.join("、")}` : "";
		});
		expect(bad.filter(Boolean)).toEqual([]);
	});

	it("args 里的每一项都来自 argsMap（同一对象引用）", () => {
		const known = new Set<unknown>(Object.values(argsMap));
		const bad: string[] = [];
		for (const [key, cfg] of entries) {
			for (const arg of cfg.args) {
				if (!known.has(arg)) {
					bad.push(`${key}: ${arg.label}`);
				}
			}
		}
		expect(bad).toEqual([]);
	});

	it("生成出的补全项，每条的文档正文都非空", () => {
		const empty = WebgGALKeywordsCompletionMap.filter(
			(item) => docText(item.documentation).trim() === ""
		).map((item) => String(item.label));
		expect(empty).toEqual([]);
	});
});

describe("命令参数对齐：与官方文档 + 引擎实现比对", () => {
	const GLOBALS = new Set<string>(OFFICIAL_GLOBAL_ARGS);

	const ourArgs = new Map<string, string[]>(
		Object.entries(WebGALKeywords).map(([cmd, cfg]) => [
			cmd,
			cfg.args.map((arg) => String(arg.label))
		])
	);

	const docsOf = (cmd: string) => OFFICIAL_DOC_ARGS[cmd] ?? [];
	const engineOf = (cmd: string) => OFFICIAL_ENGINE_ARGS[cmd] ?? [];

	const ENGINE_ONLY_UNEXPOSED: Record<string, readonly string[]> = {
		changeFigure: ["center"],
		choose: ["defaultChoose"]
	};

	const normalize = (map: Record<string, readonly string[]>) =>
		Object.fromEntries(
			Object.entries(map)
				.map(
					([cmd, params]) =>
						[cmd, [...new Set(params)].sort()] as const
				)
				.filter(([, params]) => params.length > 0)
				.sort(([a], [b]) => a.localeCompare(b))
		);

	it("快照两份权威都非空，且记录了引擎版本", () => {
		expect(Object.keys(OFFICIAL_DOC_ARGS).length).toBeGreaterThan(0);
		expect(Object.keys(OFFICIAL_ENGINE_ARGS).length).toBeGreaterThan(0);
		expect(OFFICIAL_ENGINE_COMMIT).toMatch(/^[0-9a-f]{7,40}$/);
	});

	it("官方文档列出的参数，我们的表全都得有（漏参数就是用户拿不到补全）", () => {
		const missing: string[] = [];
		for (const [cmd, ours] of ourArgs) {
			for (const param of docsOf(cmd)) {
				if (GLOBALS.has(param) || ours.includes(param)) continue;
				missing.push(`${cmd}: -${param}`);
			}
		}
		expect(missing).toEqual([]);
	});

	it("我们的表不许自造参数：每个 flag 都要在官方文档或引擎里出现过", () => {
		const invented: string[] = [];
		for (const [cmd, ours] of ourArgs) {
			const official = new Set([...docsOf(cmd), ...engineOf(cmd)]);
			for (const param of ours) {
				if (GLOBALS.has(param) || official.has(param)) continue;
				invented.push(`${cmd}: -${param}`);
			}
		}
		expect(invented).toEqual([]);
	});

	it("我们表里的每条命令，都要能在官方文档或引擎里找到对应实现", () => {
		const orphan = [...ourArgs.keys()].filter(
			(cmd) =>
				OFFICIAL_DOC_ARGS[cmd] === undefined &&
				OFFICIAL_ENGINE_ARGS[cmd] === undefined
		);
		expect(orphan).toEqual([]);
	});

	it("「引擎独有、故意不暴露」的参数集合，与登记表完全一致", () => {
		const actual: Record<string, string[]> = {};
		for (const [cmd, ours] of ourArgs) {
			const onlyEngine = engineOf(cmd).filter(
				(param) =>
					!GLOBALS.has(param) &&
					!ours.includes(param) &&
					!docsOf(cmd).includes(param)
			);
			if (onlyEngine.length) actual[cmd] = onlyEngine;
		}
		expect(normalize(actual)).toEqual(normalize(ENGINE_ONLY_UNEXPOSED));
	});
});
