import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 打包前清空 `build/`。
 *
 * rolldown 的 `output.dir` 不会自动清理：它每次给 chunk 起内容哈希文件名，
 * 于是历次构建的产物会累积下来（一次实测 300+ 个文件），而 `.vscodeignore`
 * 只排除了 `src` / `scripts` / `tsconfig`，**不排除 `build`** ——
 * 这些历史 chunk 会整个打进 vsix，白白撑大体积。
 *
 * 因此 `build`（以及 `pack` / `publish`，它们都先跑 build）总是从干净目录开始。
 */
const buildDir = join(dirname(fileURLToPath(import.meta.url)), "../build");

rmSync(buildDir, { recursive: true, force: true });
console.log(`[clean-build] 已清空 ${buildDir}`);
