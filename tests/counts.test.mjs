import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

// 计数散落多处，历史上漏同步过 5 处（见 CLAUDE.md「同步计数与导航」）。
// 本测试把那份人工清单变成检查：新技能增删后，任何一处没跟上都会红。
const SKILLS_DIR = '.claude/skills';

function actualCounts() {
  let atomic = 0;
  let total = 0;
  for (const d of readdirSync(SKILLS_DIR)) {
    if (!d.startsWith('re-') || !existsSync(`${SKILLS_DIR}/${d}/SKILL.md`)) continue;
    total++;
    const m = /^type:\s*(\w+)/m.exec(readFileSync(`${SKILLS_DIR}/${d}/SKILL.md`, 'utf8'));
    const kind = m ? m[1] : 'atomic';
    if (kind !== 'gateway' && kind !== 'entry') atomic++;
  }
  return { total, atomic };
}

// file → [正则, 期望口径, 说明]；正则第 1 个捕获组是要比对的数字
const SITES = [
  ['README.md', /^(\d+) 个逆向工程技能/m, 'total', '首段技能总数'],
  ['README_EN.md', /^(\d+) reverse engineering skills/m, 'total', '首段技能总数'],
  ['AGENTS.md', /^本仓库是通用逆向工程 AI 技能库（(\d+) 个技能）/m, 'total', '首段技能总数'],
  ['AGENTS.md', /^- 原子技能（(\d+)）/m, 'atomic', '原子技能行'],
  ['CLAUDE.md', /^通用逆向工程 AI 技能库（(\d+) 个技能）/m, 'total', '仓库性质段'],
  ['CLAUDE.md', /OK: (\d+) skills validated/, 'total', '校验输出示例'],
  ['CLAUDE.md', /原子技能（type: atomic，(\d+) 个）/m, 'atomic', '架构图'],
  ['package.json', /"description":\s*"[^"]*?(\d+) 个技能/, 'total', 'npm 描述'],
  ['.claude-plugin/marketplace.json', /"description":\s*"[^"]*?(\d+) 个技能/, 'total', '插件市场描述'],
];

test('各处的技能计数与实际目录一致', () => {
  const c = actualCounts();
  const bad = [];
  for (const [file, re, kind, label] of SITES) {
    const text = readFileSync(file, 'utf8');
    const m = re.exec(text);
    if (!m) { bad.push(`${file}（${label}）：找不到计数，模式可能已失效`); continue; }
    const nums = m.slice(1).map(Number);
    const want = kind === 'total' ? [c.total]
      : kind === 'atomic' ? [c.atomic]
        : [c.gateway, c.atomic];
    nums.forEach((n, i) => {
      if (n !== want[i]) bad.push(`${file}（${label}）：写的是 ${n}，实际 ${want[i]}`);
    });
  }
  assert.deepEqual(bad, [], `计数不同步：\n${bad.join('\n')}`);
});

test('中英文 README 的本地链接都存在', () => {
  for (const file of ['README.md', 'README_EN.md']) {
    const text = readFileSync(file, 'utf8');
    for (const [, path] of text.matchAll(/\]\(((?!https?:\/\/)[^\s)#]+)(?:#[^)]*)?\)/g)) {
      assert.ok(existsSync(path), `${file}: 找不到 ${path}`);
    }
  }
});

test('中英文 README 都直接链接技能目录', () => {
  for (const file of ['README.md', 'README_EN.md']) {
    assert.ok(readFileSync(file, 'utf8').includes('](.claude/skills/)'), `${file}: 缺少技能目录链接`);
  }
});

// 测试计数也曾漂移过：CLAUDE.md 写「validate + 103 项测试」，实际已到 168。
// 技能计数有上面的 SITES 看住，测试计数此前无人看——补上同样的检查：
// 顶层 test( 的静态计数与 `node --test` 报告的 tests 数一致，故可静态比对。
test('CLAUDE.md 的测试计数与实际测试数一致', () => {
  let n = 0;
  for (const f of readdirSync('tests')) {
    if (!f.endsWith('.test.mjs')) continue;
    n += (readFileSync(`tests/${f}`, 'utf8').match(/^test\(/gm) || []).length;
  }
  const m = /`npm test` = validate \+ (\d+) 项测试/.exec(readFileSync('CLAUDE.md', 'utf8'));
  assert.ok(m, 'CLAUDE.md 的「检查分层」段应写明测试项数');
  assert.equal(
    Number(m[1]), n,
    `CLAUDE.md 写 ${m[1]} 项，实际 ${n} 项——增删测试后需同步该计数`,
  );
});
