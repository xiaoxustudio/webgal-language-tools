// @ts-nocheck
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { generateStateTree, OUTPUT_FILE_NAME, TYPE_DEF_FILE_NAME } from "./gen";

const HEADER =
	"/** 由 `pnpm gen` 自 scripts/index.d.ts 生成，请勿手改；改动请改 index.d.ts 后重新生成。 */";

const here = path.dirname(fileURLToPath(import.meta.url));
const typeDefPath = path.join(here, TYPE_DEF_FILE_NAME);
const outputPath = path.resolve(here, "..", OUTPUT_FILE_NAME);

if (!fs.existsSync(typeDefPath)) {
	console.error(`错误: 找不到 ${TYPE_DEF_FILE_NAME} 文件`);
	process.exit(1);
}

const literal = generateStateTree(
	typeDefPath,
	fs.readFileSync(typeDefPath, "utf-8")
);

const output = `${HEADER}
import type { StateTree } from "../types";

const stateTree: StateTree = ${literal};

export default stateTree;
`;

const previous = fs.existsSync(outputPath)
	? fs.readFileSync(outputPath, "utf-8")
	: "";

fs.writeFileSync(outputPath, output);

console.log(`读取: ${typeDefPath}`);
console.log(
	previous === output
		? `未变化: ${outputPath}`
		: `已更新: ${outputPath}（${previous.split("\n").length} → ${
				output.split("\n").length
			} 行）`
);
