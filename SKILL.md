# Agentero 资料库

用 Agentero 桌面应用自带的本地 HTTP API 管理研究资料库：论文条目、文件夹、标签、自定义属性、回收站、阅读状态、导入、导出、引用图谱、翻译与在线检索。

## 前置条件

1. **Agentero 应用必须在运行。** 应用未启动、端口关闭或返回连接错误时，不要重试多次，直接告诉用户「Agentero 未运行」，并请其打开应用后在设置或开发者工具的 Network 面板里确认本地服务的基地址（形如 `http://127.0.0.1:<port>`）。**不要猜端口，也不要把基地址写进插件配置。**
2. 需要能发 HTTP 的本地工具（`curl`、`node -e` 或浏览器均可）。下文用 `$AGENTERO` 表示用户确认过的基地址，用 `$WS` 表示当前工作区的绝对路径。
3. 本技能只描述接口与判定规则，不持有任何凭据；凭据（如有）由用户在自己的环境里提供。

## 工作区头（所有请求都要带）

原面板把每个请求都绑定到发起它的会话工作区：请求头 `x-agentero-workspace` 的值是**工作区绝对路径的 `encodeURIComponent` 结果**。缺少该头时服务端使用已配置的默认库。

```sh
WS_HEADER=$(node -e 'process.stdout.write(encodeURIComponent(process.argv[1]))' "$WS")
curl -sS -H "x-agentero-workspace: $WS_HEADER" "$AGENTERO/agentero/api/papers"
```

## 通用约定

- 成功响应直接返回文档本体，少数路由返回 `{ "ok": true, "data": <文档> }`；读取 `data`，只有同时带 `items` / `content` / `properties` 顶层字段时才视为本体。
- 失败响应是 `{ "error": "说明" }` 或 `{ "error": { "message": "说明" } }`；`{ "ok": false }` 同样算失败。HTTP 非 2xx 一律视为失败。
- 空响应体视为 `undefined`，不要当作成功对象继续解析。
- 把 `error` 文本原样转述给用户；它是应用给出的可读原因（例如 `vault is not configured`、`invalid vault`、`invalid papers response`、`directory picker unavailable`）。

## 读取

| 路由 | 说明 |
| --- | --- |
| `GET /agentero/api/vault` | 当前库：`path`、`name`、`scope`、`source`（`workspace`/`configured`/`none`）、`configuredPath`、`workspacePath`、`workspaceName`、`followWorkspace`、`recentVaults`、`availableVaults`、`canPick`；工作区初始化失败时附带 `workspaceInitError`。`canPick` 为假表示本机无法弹目录选择器。 |
| `GET /agentero/api/papers` | 资料库文档：`items`（条目数组，每项含 `path`、`id`、`revision`、`title`、`authors`、`tags`、`folder`、`doi`、`arxivId` 等；`path` 为库内相对路径，写入时用作 `ref`），可选 `folders`（字符串数组）与 `allTags`。旧版应用缺少后两者时按空数组处理。 |
| `GET /agentero/api/papers/properties` | 自定义属性定义（`id`、`name`、`type` 为 `text`/`number`/`select`/`checkbox`/`url`、`options`）。**404 表示没有自定义属性，返回空列表，不要报错。** |
| `GET /agentero/api/papers/relations?ref=<ref>&direction=references\|cited-by` | 参考文献 / 被引列表：每项含 `key`、`title`、`authors`、`year`、`venue`、`doi`、`arxivId`、`citationCount`、`inVault`、`vaultPath`。 |
| `GET /agentero/api/graph` | 引用图谱快照。可能直接给出 `{ nodes, edges }`，也可能包在 `{ data: { nodes, edges } }` 里；两者都不是时按 `invalid graph response` 处理。 |
| `GET /agentero/api/trash` | 回收站条目（`id`、`title`、`originalPath`、`deletedAt`）。 |
| `GET /agentero/api/pdf/thumbnail?ref=<ref>` | PDF 首页缩略图（二进制）。非 2xx 视为没有缩略图，不要当成错误打断流程。 |

## 写入

所有写入都发 `content-type: application/json`，失败判定同上。

| 路由与方法 | 请求体 |
| --- | --- |
| `PUT /agentero/api/vault` | `{ "path"?: "<绝对路径>", "followWorkspace"?: true }`，返回新的库信息。应用不支持目录选择器（`directory picker unavailable`）时，让用户自己提供路径。 |
| `POST /agentero/api/papers/read` | `{ "ref": "<ref>", "read": true\|false, "revision"?: "<revision>" }` |
| `POST /agentero/api/papers/tags` | `{ "ref": "<ref>", "op": "add" \| "rm", "tag": "<标签>" }` |
| `POST /agentero/api/papers/update` | `{ "ref": "<ref>", "revision"?: "...", "paperRevision"?: "...", "title"?, "authors"?: [], "venue"?, "date"?, "doi"?, "arxivId"?, "status"?, "state"?: "read"\|"unread", "abstract"?, "customProperties"?: {} }` |
| `POST /agentero/api/papers/move` | `{ "refs": ["<ref>"], "targetFolder": "<文件夹路径>" }` |
| `POST /agentero/api/papers/folders` | `{ "op": "create" \| "rename" \| "delete", "path": "<路径>", "to"?: "<新路径>" }`（`create`/`delete` 不带 `to`） |
| `POST /agentero/api/papers/delete` | `{ "ref": "<ref>" }` → 返回回收站条目 id（顶层 `id`，或包在 `data`/`receipt`/`item`/`trash` 里的 id），恢复时要用它 |
| `POST /agentero/api/trash/restore` | `{ "id": "<回收站 id>" }` |
| `POST /agentero/api/trash/purge` | `{ "id": "<回收站 id>" }` —— **不可恢复，必须先得到用户明确同意** |
| `PUT /agentero/api/papers/properties` | `{ "properties": [ { "id", "name", "type", "options"? } ] }`，返回保存后的定义 |
| `POST /agentero/api/papers/analyze` | `{ "ref": "<ref>", "refresh": true }` |
| `POST /agentero/api/papers/download` | `{ "ref": "<ref>" }`。响应可能含 `assets`/`summary.available`/`summary.unavailable`：只有全部资产不可用时才算失败，不可用项要连同 `message` 一起转述。 |
| `POST /agentero/api/import` | `{ "text": "<DOI 或标识>" }` |
| `POST /agentero/api/import/bib` | `{ "text": "<BibTeX 文本>" }` |
| `POST /agentero/api/import/pdf` | `{ "files": [ { "name": "<文件名>", "dataBase64": "<base64>" } ], "into": "papers" }`；`into` 省略时默认 `papers`。返回 `items` 时按条数汇报，否则按提交文件数汇报 |
| `POST /agentero/api/export` | `{ "format": "bibtex"\|"biblatex"\|"ris"\|"csl-json"\|"text", "scope": { "kind": "all" }\|{ "kind": "folder", "path": "...", "recursive": true }\|{ "kind": "paths", "paths": [...] }, ... }`；同时给出 CLI 风格简写：`refs`（路径数组）、`folder` + `flat`（非递归时 `flat: true`）、`text` 格式时带 `style`（`apa`/`mla`/`ieee`/`gbt7714`/`chicago`，默认 `apa`）。响应含 `content`、`count`、`filename`、`ext`、`report.warnings`、`report.skipped` |
| `GET /agentero/api/export/bib` | 旧版应用没有 `POST /export`（404/405）时，仅当导出「全库 BibTeX」才回退到该路由 |
| `POST /agentero/api/discover` | `{ "keyword": "<关键词>" }`，返回候选文献列表 |
| `POST /agentero/api/search/online` | `{ "query": "...", "scope": "all"\|"scholarly"\|"open-access"\|"biomedical", "limit": 15 }`。返回 404、501 或 `code: "unsupported"` 时自动回退到 `/discover`，并在结果里标明是回退结果 |
| `POST /agentero/api/translate` | `{ "text": "<纯文本或 Markdown>" }`。译文可能在 `text`，也可能在 `data.text`；`ok: false` 视为失败 |

## 典型流程

1. **确认库位置**：`GET /vault`；`scope` 为 `none` 或 `path` 为空时，先让用户确认库路径，再 `PUT /vault`。工作区头与 `followWorkspace` 同时存在时，以工作区为准。
2. **读库 → 改一条 → 回读**：`GET /papers` 取条目的 `path`（作为写入的 `ref`）与 `revision`，写操作带上 `revision` 避免覆盖别人的修改；写完重新 `GET /papers` 复核。
3. **标签与文件夹**：标签是幂等集合操作（同一标签 `add` 两次无副作用）；`folders` 的 `rename`/`delete` 会影响其下全部条目，先列出目标文件夹内容并向用户确认。
4. **导入 PDF**：先读文件转 base64，再 `POST /import/pdf`；单文件失败不影响其他文件，逐条汇报。
5. **引用图谱**：`GET /graph` 后按 `nodes` 的 id 与 `edges` 的 `from`/`to` 关联；节点很多时只汇报统计与重点子图，不要把整图原样打印。
6. **把条目加入对话**：原面板通过 `POST /context { sessionId, text }` 把选中条目写进会话上下文。AGH 没有可写的会话上下文通道，改为把条目摘要（标题、作者、年份、出处、DOI、`ref`）直接放在回复里交给用户。

## 失败对照表

| 现象 | 含义 | 处理 |
| --- | --- | --- |
| 连接被拒绝 / `ECONNREFUSED` | Agentero 未运行或端口不对 | 停下，请用户启动应用并确认基地址 |
| `vault is not configured` | 还没有选定资料库 | 让用户提供库路径后 `PUT /vault` |
| `invalid vault` | 路径不是有效的资料库目录 | 请用户确认目录，不要自行创建 |
| `directory picker unavailable` | 应用无法弹选择器 | 让用户手填路径 |
| `invalid papers response` | 响应不是资料库文档 | 报告原文，不要自行编造条目 |
| 404 于 `/papers/properties` | 没有自定义属性 | 视为空列表 |
| `unsupported` 于 `/search/online` | 应用版本过旧 | 回退 `/discover` 并说明 |
| 非 2xx + `error` 文本 | 应用拒绝操作 | 原样转述错误文本 |

## 安全边界

- 删除条目只进回收站；`purge` 永久删除，必须先取得用户明确同意，且一次只处理用户点名的 id。
- 不把用户的库路径、DOI、笔记正文写进日志或插件配置。
- 不要把 `$AGENTERO` 指向非本机地址，也不要在 URL 里塞 token。
