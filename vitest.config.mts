import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (relative: string) =>
	fileURLToPath(new URL(relative, import.meta.url));

/**
 * 测试骨架（Phase 0）。
 *
 * 目的不是覆盖，而是给现有行为建立**基线**：Phase 1 引入 Lexer/Parser 之后，
 * 同一批输入必须产出同样的结果，否则说明重构引入了回归。
 *
 * 目前 language-server 的源码使用 `@/*` 别名，因此 server 项目单独配置 alias。
 */
export default defineConfig({
	test: {
		projects: [
			{
				test: {
					name: "core",
					include: ["packages/language-core/tests/**/*.test.ts"]
				}
			},
			{
				resolve: {
					alias: {
						"@": fromRoot("./packages/language-server/src")
					}
				},
				test: {
					name: "server",
					include: ["packages/language-server/tests/**/*.test.ts"]
				}
			}
		]
	}
});
