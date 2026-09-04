// popup.js —— 点击工具栏图标时的小面板逻辑。

const $ = (id) => document.getElementById(id);

async function init() {
  const data = await chrome.storage.local.get("settings");
  const s = data.settings || {};
  $("status").textContent = s.apiKey
    ? "已配置 · 模型 " + (s.model || "未设置")
    : "尚未配置 API Key";
  $("hint").style.display = s.apiKey ? "none" : "block";
}

$("openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());

init();
