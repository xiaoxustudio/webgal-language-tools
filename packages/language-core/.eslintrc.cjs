/**@type import("eslint").Linter.Config  */
module.exports = {
	extends: ["../../.eslintrc.json"],
	env: {
		node: true
	},
	ignorePatterns: [".eslintrc.cjs"],
	parserOptions: {
		project: ["./tsconfig.eslint.json"],
		tsconfigRootDir: __dirname
	},
	rules: {
		"no-restricted-imports": [
			"error",
			{
				paths: [
					{
						name: "vscode",
						message:
							"language-core 不依赖编辑器宿主：语言知识由 core 自己声明，编辑器集成属于 language-client。"
					},
					...[
						"fs",
						"path",
						"os",
						"url",
						"crypto",
						"child_process",
						"net",
						"http",
						"https"
					].map((name) => ({
						name,
						message:
							"language-core 不依赖 Node API：I/O 由宿主注入（createUnboundFileAccessor + setFsAccessor），Node 实现见 @webgal/language-client/node。"
					}))
				],
				patterns: [
					{
						group: ["@volar/*"],
						message:
							"language-core 不依赖 LSP：补全项类型/文档形状见 schema/tableTypes.ts（core 只对齐数值，不 import 枚举）。"
					},
					{
						group: [
							"vscode-languageserver",
							"vscode-languageserver/*",
							"vscode-languageserver-*",
							"vscode-languageclient",
							"vscode-languageclient/*",
							"vscode-ws-jsonrpc",
							"vscode-ws-jsonrpc/*"
						],
						message:
							"language-core 不依赖 LSP：位置一律用文档绝对 offset 的 Span，LSP 形状由适配层负责。"
					},
					{
						group: ["node:*", "fs/*", "path/*"],
						message:
							"language-core 不依赖 Node API：I/O 由宿主注入（createUnboundFileAccessor + setFsAccessor），Node 实现见 @webgal/language-client/node。"
					}
				]
			}
		]
	}
};
