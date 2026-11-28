import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (relative: string) =>
	fileURLToPath(new URL(relative, import.meta.url));

/**
 * 直接指向源码，而不是 `build/`。
 *
 * 否则 language-service / language-server 的测试跑在**上一次构建产物**上：
 * 只改 core 源码不 rebuild，上层测试会对着旧代码通过（假绿）。
 *
 * ⚠️ 这份 alias 必须逐个 project 传下去：Vitest 的 `projects` 不会继承根级
 * `resolve.alias`。曾因此出现过「改完 core 源码、测试仍对着旧 build 通过」的假绿
 * （CompletionItemKind 新增成员后服务层测试still绿，实为 build 里没有）。
 * 所以下面每个 project 都显式带 `resolve.alias`。
 */
const workspaceAliases = {
	"@webgal/language-schema": fromRoot(
		"./packages/language-schema/src/index.ts"
	),
	"@webgal/language-core": fromRoot(
		"./packages/language-core/src/index.ts"
	),
	"@webgal/language-core/syntax": fromRoot(
		"./packages/language-core/src/syntax.ts"
	),
	"@webgal/language-core/node": fromRoot("./packages/language-core/src/node.ts"),
	"@webgal/language-service": fromRoot(
		"./packages/language-service/src/index.ts"
	),
	"@webgal/protocol": fromRoot("./packages/protocol/src/index.ts")
};

const project = (
	name: string,
	include: string[],
	extraAliases: Record<string, string> = {}
) => ({
	resolve: {
		alias: { ...workspaceAliases, ...extraAliases }
	},
	test: {
		name,
		include
	}
});

/**
 * 测试分层：core / protocol / service / client / server 各自成 project，
 * 再加一个仓库级 `contract`（跨包一致性，不属于任何一个包）。
 */
export default defineConfig({
	resolve: {
		alias: workspaceAliases
	},
	test: {
		/**
		 * 覆盖率只统计源码（`packages` 下每个包的 `src`）。
		 * 不限定的话，`language-server` 会 import 到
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
			project("schema", ["packages/language-schema/tests/**/*.test.ts"]),
			project("core", ["packages/language-core/tests/**/*.test.ts"]),
			project("protocol", ["packages/protocol/tests/**/*.test.ts"]),
			// 纯 feature 测试：不启动 LSP，是「验收标准」的落点
			project("service", ["packages/language-service/tests/**/*.test.ts"]),
			// 纯逻辑测试（内存 VFS 等）：它依赖 monaco / @codingame/*，
			// 所以只在需要时按 project 单独跑，别拖慢其它套件
			project("client", ["packages/language-client/tests/**/*.test.ts"]),
			// server 源码使用 `@/*` 别名
			project(
				"server",
				["packages/language-server/tests/**/*.test.ts"],
				{ "@": fromRoot("./packages/language-server/src") }
			),
			// 仓库级契约：检验**跨包**一致性（配置默认值、枚举 …
			// 以及将来其他「同一事实只允许一个来源」的断言）。
			// 归到任何一个包里都会变成那个包的跨包耦合，所以单独成一个 project。
			project("contract", ["tests/**/*.test.ts"])
		]
	}
});
