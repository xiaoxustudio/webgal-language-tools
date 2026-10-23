import { defineConfig } from "tsdown";

export default defineConfig({
	// 两个出口：
	// - index  → 完整语言核心（project / binder / schema / formatter …）
	// - syntax → 只到 AST 的语法层，零外部依赖（见 src/syntax.ts）
	entry: ["src/index.ts", "src/syntax.ts"],
	format: ["esm", "cjs"],
	dts: true,
	outDir: "build",
	fixedExtension: true,
	deps: {
		neverBundle: ["fs", "fs/promises"]
	}
});
