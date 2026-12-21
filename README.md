# Agentero 资料库（AGH 插件）

把 Agentero 桌面应用的资料库能力带进 AGH 会话：一个随包发布的技能 `agentero-library`，说明如何在当前工作区里读取和改写论文条目、文件夹、标签、自定义属性、回收站、阅读状态，如何导入 DOI / BibTeX / PDF，如何导出参考文献，以及如何读取引用图谱与翻译文本。

## 上游是什么

上游 npm 包 0.3.0 是 Agentero 的**浏览器面板**：加载器入口只有一个空的 `apply()`，全部功能都在 React 客户端里——论文表格、卡片视图、文件夹列、标签编辑器、回收站、导入导出对话框、引用图谱画布、翻译与在线检索对话框，注册在宿主客户端的右侧栏标签、左侧栏面板与浮层槽位上。所有请求都经注入的 `agentero` 客户端服务发往相对路径 `/agentero/api/*`，并统一带上 `x-agentero-workspace` 头（值为会话工作区绝对路径的 `encodeURIComponent`）。

因此这个包**没有宿主侧逻辑可移植**，真正的契约是那套 HTTP 接口与工作区作用域规则。

## 这次转换做了什么

- 用 `ctx.skills.register` 注册技能 `agentero-library`（`SKILL.md` 在 `apply` 里用 `readFileSync` 读取，走 `name` / `description` / `body`，不传 `path`）。
- 技能把上游客户端里实际用到的每条路由、请求体字段、响应包络（`{ ok, data }` 与文档本体两种形态）、错误包络（`{ error: string | { message } }`）、以及各类回退规则（`/papers/properties` 404 视为空列表、`/export` 404 时仅全库 BibTeX 回退到 `/export/bib`、`/search/online` 404/501/`unsupported` 回退到 `/discover`、`/translate` 的 `text` 与 `data.text` 两种位置）写成可执行的操作指南。
- 用 `curl` 示例固定了两个契约细节：`x-agentero-workspace` 头的编码方式，以及「基地址由用户确认、插件不猜端口」。

## 为什么不是网页面板

AGH 没有与上游客户端运行时等价的可注入 React 槽位体系（上游依赖客户端侧栏标签、左侧栏面板、浮层等槽位与一套 UI 组件库）。把面板重写成 `workbench.panel` 原生客户端模块，等于重写一万余行 UI，而且它依赖的 `agentero` 注入服务（由 Agentero 应用提供、负责按会话解析工作区并转发请求）在 AGH 里不存在。与其交付一个未经运行验证的壳，这里保留可跨宿主复用、可被真实校验的部分：接口契约、作用域规则、失败语义。面板本体仍在 Agentero 桌面应用里使用。

同样未移植的部分：`POST /agentero/api/context` 这条「把选中条目写进会话上下文」的通路，AGH 没有可写的会话上下文接口，技能改为把条目摘要直接回给对话。

## 安装与使用

```sh
agh plugins pack <candidate-dir> agentero-library-0.3.0.tgz
agh plugins add agentero-library-0.3.0.tgz --yes
```

装好后与会话对话即可，例如「把我资料库里关于 diffusion policy 的条目列出来并打上 `to-read` 标签」。技能会先确认 Agentero 应用在运行、库已选定，再按上面的路由逐步操作。

## 配置

插件本身没有配置项，也不读取任何环境变量或凭据。基地址 `$AGENTERO`（形如 `http://127.0.0.1:<port>`）与库路径都由用户在会话中提供；技能要求先向用户确认，不允许猜端口。

## 已验证与未验证

- 已通过：`agh plugins pack` 打包、静态契约检查（包形状、许可证、插件注册、debranding 干净）、以及在隔离 `AGH_HOME` 中安装后 `agh skills list` 出现 `agentero-library`。
- 未验证（需要真实 Agentero 实例）：各条路由的实际响应。技能里的路由、字段与回退规则均取自上游源码（客户端请求层与面板调用点），但本环境没有运行中的 Agentero 应用，无法端到端调用。

## 版权与许可

`package.json` 的 `license` 为 `MIT`，与工厂抓取元数据 `source.json` 一致。上游快照里没有 `LICENSE` 文件（仓库根路径同样没有），仓库也未见其它许可声明，因此候选没有附带推断出来的许可证正文；如需分发，请以上游仓库当前声明为准。
