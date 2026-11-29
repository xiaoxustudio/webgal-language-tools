# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.3.0](https://github.com/xiaoxustudio/webgal-language-tools/compare/%40webgal%2Flanguage-core%400.2.0...%40webgal%2Flanguage-core%400.3.0) (2026-11-29)

### Bug Fixes

* **ci:** build all workspace packages before typecheck ([b9c3f52](https://github.com/xiaoxustudio/webgal-language-tools/commit/b9c3f5268670775ff0ab47dd7278528c3d8e39e7))

### Features

* add codeAction quickfixes, changeFigureDiff command, and multiline statements ([7c8b2cb](https://github.com/xiaoxustudio/webgal-language-tools/commit/7c8b2cb49fb7522feea50d0c9de2f539fc5ffb82))
* add language-client package and update documentation ([8287d8d](https://github.com/xiaoxustudio/webgal-language-tools/commit/8287d8dea6e1fc910e29b7fbba522304119559c8))
* **inlay-hint:** locale-aware labels and command-driven matching ([006324d](https://github.com/xiaoxustudio/webgal-language-tools/commit/006324dca758bae3feb6fe7af426de8b2924567e))
* **language-core:** add zero-dependency syntax layer export ([ddfa5ae](https://github.com/xiaoxustudio/webgal-language-tools/commit/ddfa5aee61c8bc02bd5db57cd2770747b484a796))

### BREAKING CHANGES

* **inlay-hint:** inferVariableType 第二参数由 isGetUserInput: boolean 改为
  valueSource；VarDefValue 新增 valueSource；VarSymbol 新增 command。
