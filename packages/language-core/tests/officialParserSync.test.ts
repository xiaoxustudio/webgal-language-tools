import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
	OFFICIAL_ADD_NEXT_ARG_LIST,
	OFFICIAL_COMMAND_TYPE_MEMBERS,
	OFFICIAL_PARSER_VERSION,
	OFFICIAL_SCRIPT_CONFIG
} from "./officialCommandTable";

const CANDIDATES = [
	new URL("../node_modules/webgal-parser/", import.meta.url),
	new URL("../../../node_modules/webgal-parser/", import.meta.url)
];

const resolveInstalled = (): URL | undefined =>
	CANDIDATES.find((dir) =>
		existsSync(fileURLToPath(new URL("package.json", dir)))
	);

const parseVersion = (version: string): number[] =>
	version
		.split("-")[0]!
		.split(".")
		.map((part) => Number.parseInt(part, 10) || 0);

const compareVersion = (a: string, b: string): number => {
	const left = parseVersion(a);
	const right = parseVersion(b);
	for (let i = 0; i < Math.max(left.length, right.length); i++) {
		const diff = (left[i] ?? 0) - (right[i] ?? 0);
		if (diff !== 0) {
			return diff;
		}
	}
	return 0;
};

interface InstalledParser {
	version: string;
	scriptConfig: { scriptString: string; scriptType: number }[];
	commandTypeMembers: string[];
	addNextArgList: number[];
}

const readCommandTypeMembers = (dir: URL): string[] => {
	const declarationCandidates = [
		"build/es/interface/sceneInterface.d.ts",
		"build/types/interface/sceneInterface.d.ts",
		"build/cjs/interface/sceneInterface.d.ts"
	]
		.map((name) => new URL(name, dir))
		.filter((candidate) => existsSync(fileURLToPath(candidate)));
	const file = declarationCandidates[0];
	if (!file) {
		return [];
	}
	const source = readFileSync(fileURLToPath(file), "utf8");
	const body = /(?:declare\s+)?enum\s+commandType\s*\{([\s\S]*?)\}/.exec(
		source
	)?.[1];
	if (!body) {
		return [];
	}
	return body
		.split(",")
		.map((line) => line.split("=")[0]!.trim())
		.filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
};

const loadInstalled = async (
	dir: URL
): Promise<InstalledParser | undefined> => {
	const { version } = JSON.parse(
		readFileSync(fileURLToPath(new URL("package.json", dir)), "utf8")
	) as { version: string };

	const entryCandidates = ["build/es/index.js", "build/cjs/index.cjs"].map(
		(name) => new URL(name, dir)
	);
	const entry = entryCandidates.find((candidate) =>
		existsSync(fileURLToPath(candidate))
	);
	if (!entry) {
		return undefined;
	}

	const module = (await import(pathToFileURL(fileURLToPath(entry)).href)) as {
		SCRIPT_CONFIG?: { scriptString: string; scriptType: number }[];
		ADD_NEXT_ARG_LIST?: number[];
	};
	const scriptConfig = module.SCRIPT_CONFIG ?? [];
	if (scriptConfig.length === 0) {
		return undefined;
	}

	return {
		version,
		scriptConfig,
		commandTypeMembers: readCommandTypeMembers(dir),
		addNextArgList: module.ADD_NEXT_ARG_LIST ?? []
	};
};

const installedDir = resolveInstalled();

describe.skipIf(!installedDir)("快照与已安装的 webgal-parser 同步", () => {
	it("快照版本不旧于已安装版本（升级依赖后必须刷新快照）", async () => {
		const installed = await loadInstalled(installedDir!);
		if (!installed) {
			return;
		}
		expect(
			compareVersion(OFFICIAL_PARSER_VERSION, installed.version),
			`已安装 webgal-parser ${installed.version} 比快照 ${OFFICIAL_PARSER_VERSION} 新：` +
				`请更新 tests/officialCommandTable.ts（可跑 gen:commands 自动生成）`
		).toBeGreaterThanOrEqual(0);
	});

	it("已安装版本的命令名都在快照里", async () => {
		const installed = await loadInstalled(installedDir!);
		if (!installed) {
			return;
		}
		const snapshot = new Set<string>(
			OFFICIAL_SCRIPT_CONFIG.map(([scriptString]) => scriptString)
		);
		const missing = installed.scriptConfig
			.map((item) => item.scriptString)
			.filter((scriptString) => !snapshot.has(scriptString));
		expect(missing).toEqual([]);
	});

	it("已安装版本的枚举成员都在快照里", async () => {
		const installed = await loadInstalled(installedDir!);
		if (!installed) {
			return;
		}
		expect(installed.commandTypeMembers.length).toBeGreaterThan(0);
		const snapshot = new Set<string>(OFFICIAL_COMMAND_TYPE_MEMBERS);
		const missing = installed.commandTypeMembers.filter(
			(member) => !snapshot.has(member)
		);
		expect(missing).toEqual([]);
	});

	it("ADD_NEXT_ARG_LIST 的编号都能在快照命令表里找到对应命令", async () => {
		const installed = await loadInstalled(installedDir!);
		if (!installed) {
			return;
		}
		const byType = new Map(
			installed.scriptConfig.map((item) => [
				item.scriptType,
				item.scriptString
			])
		);
		const snapshot = new Set<string>(
			OFFICIAL_SCRIPT_CONFIG.map(([scriptString]) => scriptString)
		);
		const unknown = installed.addNextArgList
			.map((type) => byType.get(type))
			.filter((name): name is string => name !== undefined)
			.filter((name) => !snapshot.has(name));
		expect(unknown).toEqual([]);
		expect(new Set(OFFICIAL_ADD_NEXT_ARG_LIST).size).toBe(
			OFFICIAL_ADD_NEXT_ARG_LIST.length
		);
	});
});
