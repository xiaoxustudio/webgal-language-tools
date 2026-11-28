/**
 * core 的 schema 出口。
 *
 * 命令表与引擎状态表已经独立成 `@webgal/language-schema`：
 * - `resources.ts` 留在 core，因为它属于**语法层**（parser 需要识别资源文件类型），
 *   而语法出口 `@webgal/language-core/syntax` 必须保持零依赖。
 * - 其余（命令/参数补全项、状态树、LSP 镜像枚举）从新包统一再导出，
 *   于是 `@webgal/language-core` 的公开 API 一个都没少。
 */
export * from "./resources";
export * from "@webgal/language-schema";
