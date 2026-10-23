# @webgal/language-client

[English](./README.en.md) | 中文

WebGAL 语言**客户端**集成包：Monaco 初始化、语法与主题资源、虚拟文件系统（VFS）
与客户端请求处理器。

本包从 `@webgal/language-service` 拆出。语言逻辑本身不在
这里 —— 它属于 `@webgal/language-service`，且不依赖 Monaco / vscode。

两者已完全解耦：`@webgal/language-service` 不再 re-export 本包。Monaco、VFS、
客户端请求处理器、语法与主题资源请一律从本包导入。

## 安装

```bash
npm i @webgal/language-client
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-client
