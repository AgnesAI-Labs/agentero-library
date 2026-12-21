/* Agentero library — host half.
 *
 * Upstream the package is a browser-only library panel: its loader entry exports an empty
 * `apply()`, and the whole behaviour lives in a React client that renders the papers table,
 * the vault switcher, the tag composer and the citation graph inside the host client's
 * sidebar. Every request went through an injected `agentero` client service (a transport owned
 * by the Agentero app) against relative `/agentero/api/*` routes, so there is no host-side
 * logic to port: the durable contract is the HTTP API and the workspace scoping rule.
 *
 * AGH has no equivalent client runtime, so the panel itself is not portable. The API contract
 * is: this plugin bundles one skill that documents the exact routes, payload shapes, error
 * envelope and `x-agentero-workspace` header, so a session can operate the same library with
 * its own transport (shell, browser, or any HTTP client) and gets a readable failure when the
 * Agentero app is not running.
 */

import { readFileSync } from 'node:fs'

const SKILL_NAME = 'agentero-library'

/** Bundled skill file, read at apply time so the body always matches the packed release. */
const SKILL_FILE = new URL('./SKILL.md', import.meta.url)

function skillBody() {
  try {
    return readFileSync(SKILL_FILE, 'utf8')
  } catch (err) {
    return [
      '# Agentero library',
      '',
      `随包发布的 SKILL.md 无法读取：${(err && err.message) || err}`,
      '请重新安装该插件包，或在 Agentero 桌面应用中直接使用资料库面板。',
      '',
    ].join('\n')
  }
}

export function apply(ctx) {
  const body = skillBody()
  ctx.skills.register({
    name: SKILL_NAME,
    description:
      '操作 Agentero 资料库：列出与改写论文条目、文件夹、标签、回收站、阅读状态，导入 PDF/DOI/BibTeX，导出参考文献，读取引用图谱与翻译文本。所有请求都带 x-agentero-workspace 头，并给出应用未启动时的可读错误。',
    body,
  })
}

export const name = 'agentero-library'
export const inject = ['skills']
export const main = { name, inject, apply }
