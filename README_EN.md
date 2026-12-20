# rev-skills

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE) [![License: CC BY 4.0](https://img.shields.io/badge/License-CC_BY_4.0-lightgrey.svg)](LICENSE-docs.md)

[中文](README.md)

122 reverse engineering skills. [Skill directory](.claude/skills/)

Use only for authorized analysis.

## Installation

The installer requires Node.js 22 or newer. npm release `0.0.7-fix1` can exit silently without installing skills when launched via a symlink. For now, run the installer from the GitHub source.

```bash
# Run from the project where you want to install skills
git clone https://github.com/dslsdzc/rev-skills.git
node rev-skills/bin/install.mjs install --project --dry-run
node rev-skills/bin/install.mjs install --project
# node rev-skills/bin/install.mjs uninstall --project
```

Use `--global` or `--project` to set the scope. Cline, Cursor, Copilot, and Windsurf support project installs only. For other hosts, pass `--target <value>`:

| Host | Value | Output |
|---|---|---|
| Claude Code / Gemini CLI / Cline / Codex CLI | `claude` / `gemini` / `cline` / `codex` | Native skills |
| Cursor / GitHub Copilot / Windsurf | `cursor` / `copilot` / `windsurf` | Combined rule files |

**DeepSeek Harness:** The GitHub source supports DSH. npm version `0.0.7-fix1` does not recognize `--target dsh` or ship the standalone preset. See the [DSH guide (Chinese)](docs/dsh-integration.md).

You can also use `npx skills add dslsdzc/rev-skills` (`-l` lists skills, `-g` installs globally), or copy the skills you need into your host's skill directory.

Claude Code marketplace:

```text
/plugin marketplace add dslsdzc/rev-skills
/plugin install rev-skills
```

## Development

`npm test` checks skill structure and the installer. Docs: [CC BY 4.0](LICENSE-docs.md). Code: [Apache-2.0](LICENSE).
