// @ts-nocheck
/**
 * 从**已安装**的 `webgal-parser` 重新生成官方命令表快照。
 *
 * 用法：
 *   pnpm --filter @webgal/language-core gen:commands
 *   WEBGAL_PARSER_DIR=/path/to/webgal-parser pnpm --filter @webgal/language-core gen:commands
 *
 * 只重写 `tests/officialCommandTable.ts` 的命令 / 枚举 / next 列表与版本号；
 * `tests/officialCommandArgs.ts` 里的参数来自官方文档与引擎实现，不在这里生成。
 *
 * 安全策略：已安装版本比现有快照旧时**拒绝写入**（否则会把快照降级）。
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT = path.resolve(here, "..", "tests", "officialCommandTable.ts");

const CANDIDATES = [
	process.env.WEBGAL_PARSER_DIR,
	path.resolve(here, "..", "node_modules", "webgal-parser"),
	path.resolve(
		here,
		"..",
		"..",
		"..",
		"extension",
		"vscode-extension",
		"node_modules",
		"webgal-parser"
	)
].filter(Boolean);

const VOICE_SHORTHAND_EXTS = ["ogg", "mp3", "wav", "opus"];

const findParser = () => {
	for (const dir of CANDIDATES) {
		if (fs.existsSync(path.join(dir, "package.json"))) {
			return dir;
		}
	}
	return undefined;
};

const parseVersion = (version) =>
	version
		.split("-")[0]
		.split(".")
		.map((part) => Number.parseInt(part, 10) || 0);

const compareVersion = (a, b) => {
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

const readEnumMembers = (dir) => {
	const candidates = [
		"build/es/interface/sceneInterface.d.ts",
		"build/types/interface/sceneInterface.d.ts",
		"build/cjs/interface/sceneInterface.d.ts"
	]
		.map((name) => path.join(dir, name))
		.filter((file) => fs.existsSync(file));
	if (candidates.length === 0) {
		return [];
	}
	const source = fs.readFileSync(candidates[0], "utf-8");
	const body = /(?:declare\s+)?enum\s+commandType\s*\{([\s\S]*?)\}/.exec(
		source
	)?.[1];
	if (!body) {
		return [];
	}
	// 枚举成员可能显式写值（`say = 0,`），也可能省略——都按顺序兜底
	return body
		.split(",")
		.map((line) => line.trim())
		.filter(Boolean)
		.map((line, index) => {
			const [rawName, rawValue] = line.split("=");
			const name = rawName.trim();
			const value =
				rawValue === undefined ? index : Number.parseInt(rawValue, 10);
			return { name, value };
		})
		.filter(
			(member) =>
				/^[A-Za-z_$][\w$]*$/.test(member.name) &&
				Number.isFinite(member.value)
		);
};

const main = async () => {
	const dir = findParser();
	if (!dir) {
		console.error(
			"找不到 webgal-parser。请先安装，或用 WEBGAL_PARSER_DIR 指定目录。"
		);
		process.exit(1);
	}

	const pkg = JSON.parse(
		fs.readFileSync(path.join(dir, "package.json"), "utf-8")
	);
	const entry = ["build/es/index.js", "build/cjs/index.cjs"]
		.map((name) => path.join(dir, name))
		.find((file) => fs.existsSync(file));
	if (!entry) {
		console.error(
			`在 ${dir} 下找不到可导入的构建产物（build/es 或 build/cjs）。`
		);
		process.exit(1);
	}

	const previous = fs.existsSync(OUTPUT)
		? fs.readFileSync(OUTPUT, "utf-8")
		: "";
	const previousVersion = /OFFICIAL_PARSER_VERSION\s*=\s*"([^"]+)"/.exec(
		previous
	)?.[1];
	if (previousVersion && compareVersion(pkg.version, previousVersion) < 0) {
		console.error(
			`拒绝降级：已安装 ${pkg.version} 比现有快照 ${previousVersion} 旧。`
		);
		process.exit(1);
	}

	const module = await import(pathToFileURL(entry).href);
	const scriptConfig = module.SCRIPT_CONFIG ?? [];
	const addNext = module.ADD_NEXT_ARG_LIST ?? [];
	const members = readEnumMembers(dir);
	if (scriptConfig.length === 0 || members.length === 0) {
		console.error(
			"解析 webgal-parser 失败：SCRIPT_CONFIG 或 commandType 为空。"
		);
		process.exit(1);
	}

	const lines = [];
	const emitList = (name, items) => {
		lines.push(`export const ${name} = [`);
		items.forEach((item, index) => {
			lines.push(`\t${item}${index === items.length - 1 ? "" : ","}`);
		});
		lines.push("] as const;");
		lines.push("");
	};

	lines.push(`export const OFFICIAL_PARSER_VERSION = "${pkg.version}";`);
	lines.push("");
	emitList(
		"OFFICIAL_COMMAND_TYPE_MEMBERS",
		members.map((member) => `"${member.name}"`)
	);
	emitList(
		"OFFICIAL_SCRIPT_CONFIG",
		scriptConfig.map((item) => {
			const typeName =
				members.find((member) => member.value === item.scriptType)
					?.name ?? item.scriptString;
			return `["${item.scriptString}", "${typeName}"]`;
		})
	);
	emitList(
		"OFFICIAL_ADD_NEXT_ARG_LIST",
		// 这里保存的是**枚举成员名**，与测试里的 type → scriptString 映射约定一致
		addNext.map((type) => {
			const name =
				members.find((member) => member.value === type)?.name ?? type;
			return `"${name}"`;
		})
	);
	emitList(
		"OFFICIAL_VOICE_SHORTHAND_EXTS",
		VOICE_SHORTHAND_EXTS.map((ext) => `"${ext}"`)
	);

	const output =
		"/** 由 `pnpm gen:commands` 从已安装的 webgal-parser 生成，请勿手改。 */\n" +
		lines.join("\n");

	fs.writeFileSync(OUTPUT, output);
	console.log(`读取: ${dir}（webgal-parser ${pkg.version}）`);
	console.log(output === previous ? "无变化。" : `已写入: ${OUTPUT}`);
};

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
