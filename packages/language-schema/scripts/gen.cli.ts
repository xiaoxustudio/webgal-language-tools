// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";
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

const raw = `${HEADER}
import type { StateTree } from "./types";

const stateTree: StateTree = ${literal};

export default stateTree;
`;

/**
 * 先格式化，再和磁盘上的文件比较。
 *
 * 之前是「生成器原文」直接和「prettier 之后的磁盘文件」对比：两者排版永远不同，
 * 于是每次 `pnpm gen` 都打印「已更新」，而内容其实一个字没变。
 * 现在格式化收敛进本脚本，比较的就是最终落盘内容 —— 「未变化」才真的表示没变化。
 *
 * ⚠️ Prettier 的 API **不会**像 CLI 那样自动读取 `.prettierrc`：
 * 必须自己 `resolveConfig(filepath)` 再传进去。少了这一步，`format` 会用默认
 * 配置（2 空格）把整份文件重排，结果「每次运行都全文件变更」——
 * 正是这个脚本要消除的噪声，甚至更糟。
 *
 * 顺带的好处：没变化时不写盘，文件的 mtime 也不会被无谓刷新。
 */
const prettierOptions = (await resolveConfig(outputPath)) ?? {};
const formatted = await format(raw, {
	...prettierOptions,
	filepath: outputPath
});

const previous = fs.existsSync(outputPath)
	? fs.readFileSync(outputPath, "utf-8")
	: "";

console.log(`读取: ${typeDefPath}`);

if (formatted === previous) {
	console.log(`未变化: ${outputPath}`);
} else {
	fs.writeFileSync(outputPath, formatted);
	console.log(
		`已更新: ${outputPath}（${previous.split("\n").length} → ${
			formatted.split("\n").length
		} 行）`
	);
}
