# @webgal/language-client

[English](./README.en.md) | 中文

WebGAL 语言**客户端**集成包：Monaco 初始化、语法与主题资源、虚拟文件系统（VFS）
与客户端请求处理器。

本包从 `@webgal/language-service` 拆出。语言逻辑本身不在
这里 —— 它属于 `@webgal/language-service`，且不依赖 Monaco / vscode。

两者已完全解耦：`@webgal/language-service` 不再 re-export 本包。Monaco、VFS、
客户端请求处理器、语法与主题资源请一律从本包导入。

## 出口

| 入口 | 内容 |
| :-- | :-- |
| `@webgal/language-client` | VFS 抽象 + 客户端请求处理器（`createWebgalClientHandlers`） |
| `@webgal/language-client/monaco` | Monaco 初始化、语言客户端（WebSocket / Worker 两种）、工作区封装 |
| `@webgal/language-client/node` | 基于 `node:fs` 的 VFS 实现（`createNodeFileSystem`） |
| `@webgal/language-client/syntaxes` | TextMate 语法与 language-configuration（**唯一来源**） |
| `@webgal/language-client/themes` | 深色 / 浅色主题 |

> `createNodeFileAccessor`（core 的 `FileAccessor` 的 Node 实现）**不在这里**，
> 它随契约走，见 `@webgal/language-core/node`。

## 安装

```bash
npm i @webgal/language-client
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-client
