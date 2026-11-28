import { copyFile, mkdir, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 把 TextMate 语法 / 语言配置从**唯一来源**同步到扩展目录。
 *
 * 来源：`packages/language-client/syntaxes/`（发布包 `@webgal/language-client`
 * 需要把它们打进 tarball，且 `./syntaxes` 子路径对外导出）。
 * 目标：`extension/vscode-extension/syntaxes/` —— VS Code 的
 * `contributes.grammars[].path` 只认包内相对路径，所以必须是物理文件。
 *
 * 这两个目录以前各存一份、靠人工同步（外加一条跨包测试兜底比对）。
 * 现在目标目录是**生成物**：`pnpm run build` 时覆盖，且已加入 .gitignore，
 * 因此不存在「忘记同步」这种失败模式。
 */
const here = dirname(fileURLToPath(import.meta.url));
const sourceDir = join(here, "../../../packages/language-client/syntaxes");
const targetDir = join(here, "../syntaxes");

const files = (await readdir(sourceDir)).filter((name) =>
	name.endsWith(".json")
);

if (files.length === 0) {
	console.error(`[sync-syntaxes] 源目录为空：${sourceDir}`);
	process.exit(1);
}

await mkdir(targetDir, { recursive: true });
for (const file of files) {
	await copyFile(join(sourceDir, file), join(targetDir, file));
}

console.log(
	`[sync-syntaxes] 已从 language-client 同步 ${files.length} 个文件：${files.join(", ")}`
);
