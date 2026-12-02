import { defineConfig } from "tsdown";

export default defineConfig({
	// 三个出口：
	// - index  → 完整语言核心（project / binder / schema / formatter …）
	// - syntax → 只到 AST 的语法层，零外部依赖（见 src/syntax.ts）
	// - node   → Node 宿主的 FileAccessor 适配器，只在 Node 里可用
	entry: ["src/index.ts", "src/syntax.ts", "src/node.ts"],
	format: ["esm", "cjs"],
	dts: { sourcemap: true },
	outDir: "build",
	fixedExtension: true,
	deps: {
		neverBundle: [
			"fs",
			"fs/promises",
			"node:fs",
			"node:fs/promises"
		]
	}
});
