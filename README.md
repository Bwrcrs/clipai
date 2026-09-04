# ClipAI · 选中即总结

> Select any text on a webpage, right-click to summarize / translate / process it with AI.

一款轻量的 AI 阅读助手浏览器扩展，已上架 [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/clipai-%C2%B7-%E9%80%89%E4%B8%AD%E5%8D%B3%E6%80%BB%E7%BB%93/incgbbcapgmmpbhhejncpjajhhfkgbhc)。

## ✨ 功能

- 选中网页文字 → 右键 → AI **总结 / 翻译 / 自定义动作**
- **流式输出**：结果随到随显示，不用干等
- **Markdown 渲染**：标题 / 列表 / 代码块 / 加粗
- **动作可自定义**：默认总结/翻译，可在设置页任意增删改
- 支持任意 **OpenAI 兼容接口**（DeepSeek / OpenAI 等）
- 完全本地运行，**无服务器、不收集数据**
- **中英双语**（Chrome i18n）

## 🚀 快速开始

1. 安装扩展（见下方「安装」）
2. 点工具栏图标 → 设置页，填你自己的 AI API Key
3. 网页里选中文字 → 右键 → 选动作 → 右上角悬浮面板流式出结果

## 📦 安装

**商店安装（推荐）**：到 [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/clipai-%C2%B7-%E9%80%89%E4%B8%AD%E5%8D%B3%E6%80%BB%E7%BB%93/incgbbcapgmmpbhhejncpjajhhfkgbhc) 点击「获取」。

**开发模式**：

1. 打开 `edge://extensions`（或 `chrome://extensions`），开启「开发人员模式」
2. 点「加载解压缩的扩展」，选择本目录

## 🔑 配置 API

点工具栏图标 →「打开设置」，填三项：

| 字段 | 示例 |
| --- | --- |
| API 地址（baseUrl） | `https://api.deepseek.com/v1` |
| 模型（model） | `deepseek-chat` |
| API Key | 你自己的 key |

换成别的服务，改 baseUrl 和 model 即可（OpenAI、其他兼容代理都行）。

## 🛠 技术栈

- **Manifest V3**，纯原生 JavaScript，**零依赖**
- 流式输出：`fetch` + `ReadableStream` 逐行解析 SSE
- 悬浮面板：content script 注入，Markdown 渲染前先做 HTML 转义（防 XSS）
- i18n：`default_locale` + `_locales`（中英）
- 图标：纯 Python 标准库生成（`python make_icons.py`）

## 📁 项目结构

| 文件 | 职责 |
| --- | --- |
| `manifest.json` | 插件声明：权限、后台脚本、内容脚本入口 |
| `background.js` | 后台：动态右键菜单、流式调 LLM API |
| `content.js` | 注入网页，显示「加载中 / 结果 / 错误」悬浮面板 |
| `content.css` | 悬浮面板样式 |
| `markdown.js` | 零依赖 Markdown 渲染器 |
| `options.html` + `options.js` | 设置页：API Key、模型、自定义动作 |
| `popup.html` + `popup.js` | 工具栏图标小面板 |
| `_locales/` | i18n 语言文件（中英） |
| `make_icons.py` | 生成图标的脚本 |

## 🔒 隐私

扩展无自己的后端服务器，不收集、不存储用户数据。详见 [PRIVACY.md](PRIVACY.md)。

## 📄 License

[MIT](LICENSE)
