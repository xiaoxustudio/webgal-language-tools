import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveEngineSource } from "../scripts/engineSource";
import { generateEngineDts } from "../scripts/generateEngineDts";

/**
 * 生成物同步守卫。
 *
 * `scripts/index.d.ts` 是 `pnpm gen:state` 从 **WebGAL 引擎源码**生成的，引擎是
 * 本仓库之外的本地检出（默认 `../../WebGAL`，可用 `WEBGAL_ENGINE_DIR` 覆盖）。
 * CI 上没有引擎源码，所以这里在缺引擎时 **skip**（与 `officialParserSync.test.ts`
 * 同一套模式）；本地开发时它会直接告诉你「引擎类型变了，该重新生成了」。
 *
 * 生成一次 TS Program 要读整个引擎，几秒钟起步，因此只生成一次并放宽超时：
 * 默认 5s 在跑全量套件（并行）时会误判成失败。
 */
const engine = resolveEngineSource();
const GENERATE_TIMEOUT = 60_000;

describe.skipIf(!engine)("scripts/index.d.ts 与引擎源码同步", () => {
	let generated = "";

	beforeAll(() => {
		generated = generateEngineDts(engine!);
	}, GENERATE_TIMEOUT);

	it(
		"提交的 d.ts 等于现场生成结果",
		() => {
			const committed = readFileSync(
				fileURLToPath(
					new URL("../scripts/index.d.ts", import.meta.url)
				),
				"utf8"
			).replace(/\r\n?/g, "\n");
			expect(committed).toBe(generated);
		},
		GENERATE_TIMEOUT
	);

	it(
		"状态树的根仍能解析到引擎里的 IStageState / IUserData",
		() => {
			expect(generated).toContain("export interface IStageState");
			expect(generated).toContain("export interface IUserData");
		},
		GENERATE_TIMEOUT
	);
});
