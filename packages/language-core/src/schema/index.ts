/**
 * WebGAL 语言的声明式知识：命令表、参数表、配置项、资源目录映射。
 *
 * 这些是「语言是什么」的唯一事实来源，之前散落在 `language-server` 里，
 * 导致 `language-core`（真正的内核）拿不到命令定义。现统一收纳到此处。
 *
 * 后续（Phase 3）会把它改造成真正的声明式 schema，
 * 由它自动生成补全项、hover 文档与参数校验诊断。
 */
export * from "./provider";
export * from "./resources";
