import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (relative: string) =>
	fileURLToPath(new URL(relative, import.meta.url));

/**
 * 直接指向源码，而不是 `build/`。
 *
 * 否则 language-service / language-server 的测试跑在**上一次构建产物**上：
 * 只改 core 源码不 rebuild，上层测试会对着旧代码通过（假绿）。
 */
const workspaceAliases = {
	"@webgal/language-core": fromRoot(
		"./packages/language-core/src/index.ts"
	),
	"@webgal/language-service": fromRoot(
		"./packages/language-service/src/index.ts"
	),
	"@webgal/protocol": fromRoot("./packages/protocol/src/index.ts")
};

/**
 * 测试骨架（Phase 0）。
 *
 * 目的不是覆盖，而是给现有行为建立**基线**：Phase 1 引入 Lexer/Parser 之后，
 * 同一批输入必须产出同样的结果，否则说明重构引入了回归。
 *
 * 目前 language-server 的源码使用 `@/*` 别名，因此 server 项目单独配置 alias。
 */
export default defineConfig({
	resolve: {
		alias: workspaceAliases
	},
	test: {
		/**
		 * 覆盖率只统计**源码**（架构文档 §5「可测试」验收项写的就是
		 * 「packages 下每个包的 src」）。不限定的话，`language-server` 会 import 到
		 * `@webgal/language-service` 的 `build/index.mjs`，
		 * 于是打包产物混进报告 —— 那不是我们要考核的代码。
		 *
		 * 跑法：`pnpm test:coverage`（需要 `@vitest/coverage-v8`，已进 catalog）。
		 */
		coverage: {
			include: ["packages/*/src/**/*.ts"],
			exclude: [
				// 生成物（由 `pnpm gen` 从引擎类型产出，不手写）
				"packages/language-core/src/schema/state.generated.ts",
				// 纯 re-export / 常量声明，没有可执行逻辑
				"packages/*/src/**/index.ts"
			],
			reporter: ["text", "json-summary"]
		},
		projects: [
			{
				test: {
					name: "core",
					include: ["packages/language-core/tests/**/*.test.ts"]
				}
			},
			{
				test: {
					name: "protocol",
					include: ["packages/protocol/tests/**/*.test.ts"]
				}
			},
			{
				// language-service 的纯 feature 测试：不启动 LSP，是「验收标准」的落点
				test: {
					name: "service",
					include: ["packages/language-service/tests/**/*.test.ts"]
				}
			},
			{
				// language-client 的纯逻辑测试（内存 VFS 等）：它依赖 monaco /
				// @codingame/*，所以只在需要时按 project 单独跑，别拖慢其它套件
				test: {
					name: "client",
					include: ["packages/language-client/tests/**/*.test.ts"]
				}
			},
			{
				resolve: {
					alias: {
						...workspaceAliases,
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
