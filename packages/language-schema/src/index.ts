/**
 * `@webgal/language-schema` —— WebGAL 的命令表与引擎状态表。
 *
 * 这里只有**数据与查表逻辑**：命令/参数补全项、引擎状态树、可复用的
 * LSP 镜像枚举。没有 parser、没有 project、没有 formatter —— 因此任何宿主
 * （编辑器插件、文档站、WebGAL 本体）都能单独依赖它，不必背上整个 core。
 *
 * 依赖方向：`@webgal/language-core` → 本包，本包**不依赖任何 workspace 包**。
 */
export * from "./provider";
export * from "./state";
export * from "./tableTypes";
export * from "./types";
