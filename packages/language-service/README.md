# @webgal/language-service

[English](./README.en.md) | 中文

WebGAL 语言服务包：纯语言逻辑，输入 `(doc, project, host, cfg)`，输出补全、hover、
定义、引用、诊断等结果。

不依赖 LSP、不做 I/O、不依赖 Monaco / vscode。Monaco 初始化、VFS、客户端请求
处理器等集成能力在 **`@webgal/language-client`**；本包**不再** re-export 客户端代码。

## 安装

```bash
npm i @webgal/language-service
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-service
