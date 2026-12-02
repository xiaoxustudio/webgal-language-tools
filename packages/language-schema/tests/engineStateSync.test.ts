import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveEngineSource } from "../scripts/engineSource";
import { generateEngineDts } from "../scripts/generateEngineDts";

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
