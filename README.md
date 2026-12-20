# rev-skills

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE) [![License: CC BY 4.0](https://img.shields.io/badge/License-CC_BY_4.0-lightgrey.svg)](LICENSE-docs.md)

[English](README_EN.md)

122 个逆向工程技能。[技能目录](.claude/skills/)

仅用于已获授权的分析。

## 安装

安装器需要 Node.js 22 或更新版本。npm 的 `0.0.7-fix1` 在通过符号链接启动时可能无输出、也没有安装技能。目前请从 GitHub 源码运行安装器。

```bash
# 在要安装技能的项目目录执行
git clone https://github.com/dslsdzc/rev-skills.git
node rev-skills/bin/install.mjs install --project --dry-run
node rev-skills/bin/install.mjs install --project
# node rev-skills/bin/install.mjs uninstall --project
```

用 `--global` 或 `--project` 指定范围。Cline、Cursor、Copilot、Windsurf 只支持项目安装。其他宿主用 `--target <值>`：

| 宿主 | 值 | 安装结果 |
|---|---|---|
| Claude Code / Gemini CLI / Cline / Codex CLI | `claude` / `gemini` / `cline` / `codex` | 原生技能 |
| Cursor / GitHub Copilot / Windsurf | `cursor` / `copilot` / `windsurf` | 聚合规则文件 |

**DeepSeek Harness：** GitHub 源码支持 DSH；npm 已发布的 `0.0.7-fix1` 不识别 `--target dsh`，也不包含独立预设。见 [DSH 指南](docs/dsh-integration.md)。

也可用标准 CLI：`npx skills add dslsdzc/rev-skills`（`-l` 只列目录，`-g` 全局安装）。手动安装时，从技能目录复制所需条目到宿主的技能目录。

Claude Code 插件市场：

```text
/plugin marketplace add dslsdzc/rev-skills
/plugin install rev-skills
```

## 开发

`npm test` 检查技能结构和安装器。文档：[CC BY 4.0](LICENSE-docs.md)；代码：[Apache-2.0](LICENSE)。
