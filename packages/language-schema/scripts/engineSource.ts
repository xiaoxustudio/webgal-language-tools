/**
 * 定位 WebGAL 引擎源码并创建 TypeScript Program。
 *
 * 只走**本地**检出：默认仓库同级的 `../../WebGAL`（即 `F:\ex\webgal\WebGAL`），
 * 可用环境变量 `WEBGAL_ENGINE_DIR` 覆盖。CI 上没有引擎源码，所以这里不做远程拉取；
 * 生成物 `index.d.ts` 提交入库，构建与测试只依赖它。
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const HERE = dirname(fileURLToPath(import.meta.url));

/** 引擎里提供状态类型的两个入口（相对 `<engine>/packages/webgal`） */
export const ENGINE_ENTRY_FILES = [
	"src/Core/Modules/stage/stageInterface.ts",
	"src/store/userDataInterface.ts"
] as const;

/** 状态树的两个根符号，`gen.ts` 依名字把它们映射成 `stage` / `userData` */
export const ROOT_SYMBOL = {
	stage: "IStageState",
	userData: "IUserData"
} as const;

const CANDIDATES = () => [
	process.env.WEBGAL_ENGINE_DIR,
	// scripts -> language-schema -> packages -> 仓库根 -> 上级目录/WebGAL
	resolve(HERE, "../../../../WebGAL"),
	resolve(HERE, "../../../WebGAL")
];

export interface EngineSource {
	/** 引擎仓库根 */
	root: string;
	/** `<root>/packages/webgal` */
	webgalPackage: string;
	tsconfigPath: string;
}

const isEngineRoot = (dir: string): boolean =>
	existsSync(join(dir, "packages/webgal/tsconfig.json")) &&
	ENGINE_ENTRY_FILES.every((file) =>
		existsSync(join(dir, "packages/webgal", file))
	);

export const resolveEngineSource = (): EngineSource | undefined => {
	for (const candidate of CANDIDATES()) {
		if (!candidate) {
			continue;
		}
		const root = resolve(candidate);
		if (isEngineRoot(root)) {
			return {
				root,
				webgalPackage: join(root, "packages/webgal"),
				tsconfigPath: join(root, "packages/webgal/tsconfig.json")
			};
		}
	}
	return undefined;
};

export const describeEngineLookup = (): string =>
	[
		"找不到 WebGAL 引擎源码，`gen:state` 需要它（这份 d.ts 是生成物）。",
		"查找顺序：",
		...CANDIDATES().map((candidate) => `  - ${candidate ?? "(未设置)"}`),
		"可以用环境变量 WEBGAL_ENGINE_DIR 指向检出目录，例如：",
		"  WEBGAL_ENGINE_DIR=F:/ex/webgal/WebGAL pnpm --filter @webgal/language-schema gen:state"
	].join("\n");

/** 读引擎 tsconfig 的编译选项（含 `@/*` 路径映射），供 Program 使用 */
const readEngineCompilerOptions = (source: EngineSource) => {
	const config = ts.readConfigFile(source.tsconfigPath, ts.sys.readFile);
	if (config.error) {
		throw new Error(
			`读取引擎 tsconfig 失败：${ts.flattenDiagnosticMessageText(
				config.error.messageText,
				"\n"
			)}`
		);
	}
	const parsed = ts.parseJsonConfigFileContent(
		config.config,
		ts.sys,
		source.webgalPackage
	);
	return {
		...parsed.options,
		noEmit: true,
		skipLibCheck: true,
		// 只需要类型，不需要检查：引擎自己的报错不该阻塞生成
		noResolve: false,
		types: []
	} satisfies ts.CompilerOptions;
};

export const createEngineProgram = (source: EngineSource) => {
	const rootNames = ENGINE_ENTRY_FILES.map((file) =>
		join(source.webgalPackage, file)
	);
	return ts.createProgram({
		rootNames,
		options: readEngineCompilerOptions(source)
	});
};

/** 引擎当前提交（写进生成物头部，便于追溯是哪一版引擎） */
export const readEngineCommit = (source: EngineSource): string => {
	try {
		return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
			cwd: source.root,
			encoding: "utf8"
		}).trim();
	} catch {
		return "unknown";
	}
};

/** 该文件是否属于引擎自己的类型声明（`packages/webgal/src`） */
export const isEngineDeclarationFile = (
	source: EngineSource,
	fileName: string
): boolean =>
	fileName
		.replace(/\\/g, "/")
		.includes(`${source.webgalPackage.replace(/\\/g, "/")}/src/`);

/** 换行归一化：同一份输入在 Windows / Linux 必须生成同样的文本 */
export const normalizeEol = (text: string): string =>
	text.replace(/\r\n?/g, "\n");

export const readText = (file: string): string =>
	normalizeEol(readFileSync(file, "utf8"));
