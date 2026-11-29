/**
 * CLI：把引擎源码生成到 `scripts/index.d.ts`。
 *
 *   pnpm gen:state          # 生成并写盘
 *   pnpm gen:state --check  # 只比对（漂移检查），不一致退出码 1
 *
 * 生成逻辑见 `generateEngineDts.ts`；引擎定位见 `engineSource.ts`。
 */
import { existsSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	describeEngineLookup,
	normalizeEol,
	readEngineCommit,
	readText,
	resolveEngineSource
} from "./engineSource";
import { generateEngineDts } from "./generateEngineDts";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT_FILE = resolve(HERE, "index.d.ts");

const main = () => {
	const checkOnly = process.argv.includes("--check");
	const source = resolveEngineSource();
	if (!source) {
		console.error(describeEngineLookup());
		process.exit(1);
	}

	let generated: string;
	try {
		generated = generateEngineDts(source);
	} catch (error) {
		console.error(`生成失败：${(error as Error).message}`);
		process.exit(1);
	}

	const previous = existsSync(OUTPUT_FILE) ? readText(OUTPUT_FILE) : "";
	if (previous === normalizeEol(generated)) {
		console.log(`未变化：${relative(process.cwd(), OUTPUT_FILE)}`);
		return;
	}
	if (checkOnly) {
		const previousLines = previous.split("\n");
		const generatedLines = generated.split("\n");
		const firstDiff = previousLines.findIndex(
			(line, index) => line !== generatedLines[index]
		);
		console.error(
			[
				"index.d.ts 与引擎源码不一致（生成物过期）：",
				`  旧 ${previousLines.length} 行 → 新 ${generatedLines.length} 行`,
				firstDiff >= 0
					? `  首个差异在第 ${firstDiff + 1} 行：\n    - ${previousLines[firstDiff] ?? ""}\n    + ${generatedLines[firstDiff] ?? ""}`
					: "  仅行数不同",
				"重新生成：pnpm --filter @webgal/language-schema gen:state"
			].join("\n")
		);
		process.exit(1);
	}

	writeFileSync(OUTPUT_FILE, generated);
	console.log(
		`已更新：${relative(process.cwd(), OUTPUT_FILE)}（引擎 WebGAL @ ${readEngineCommit(source)}）`
	);
};

main();
