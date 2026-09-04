// options.js —— 设置页逻辑：读取/保存设置、管理右键动作、测试连接。

// 与 background.js 保持一致
const DEFAULT_ACTIONS = [
  { id: "summarize", title: "总结选中内容", prompt: "你是阅读助手。请用中文把下面这段文字总结成 3~5 条要点，尽量精炼：" },
  { id: "translate", title: "翻译选中内容", prompt: "你是翻译助手。请把下面这段文字翻译成中文，只输出译文：" }
];

const DEFAULT_SETTINGS = {
  baseUrl: "https://api.deepseek.com/v1",
  model: "deepseek-chat",
  apiKey: "",
  actions: DEFAULT_ACTIONS
};

const $ = (id) => document.getElementById(id);

let actions = []; // 当前编辑中的动作列表
let seq = 0; // 生成新动作 id 用的计数器

function setStatus(text, ok) {
  const el = $("status");
  el.textContent = text;
  el.style.color = ok ? "#1a7f37" : "#c0392b";
}

async function load() {
  const data = await chrome.storage.local.get("settings");
  const s = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
  $("baseUrl").value = s.baseUrl;
  $("model").value = s.model;
  $("apiKey").value = s.apiKey;
  // 浅拷贝一份，避免编辑时改到默认值
  actions = (s.actions && s.actions.length ? s.actions : DEFAULT_ACTIONS).map((a) => ({ ...a }));
  renderActions();
}

// 渲染动作编辑器（用 createElement 直接赋值，天然防注入）
function renderActions() {
  const box = $("actions");
  box.innerHTML = "";
  actions.forEach((a, i) => {
    const row = document.createElement("div");
    row.className = "action-row";

    const title = document.createElement("input");
    title.className = "a-title";
    title.value = a.title;
    title.placeholder = "动作名，如：解释这段代码";
    title.addEventListener("input", (e) => { actions[i].title = e.target.value; });

    const prompt = document.createElement("textarea");
    prompt.className = "a-prompt";
    prompt.value = a.prompt;
    prompt.placeholder = "提示词，如：你是编程助手，请解释下面这段代码在做什么，并指出可能的坑：";
    prompt.addEventListener("input", (e) => { actions[i].prompt = e.target.value; });

    const del = document.createElement("button");
    del.type = "button";
    del.className = "a-del";
    del.textContent = "删除";
    del.addEventListener("click", () => {
      actions.splice(i, 1);
      renderActions();
    });

    row.appendChild(title);
    row.appendChild(prompt);
    row.appendChild(del);
    box.appendChild(row);
  });
}

$("addAction").addEventListener("click", () => {
  actions.push({ id: "act" + Date.now() + "_" + (seq++), title: "", prompt: "" });
  renderActions();
});

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const settings = {
    baseUrl: $("baseUrl").value.trim() || DEFAULT_SETTINGS.baseUrl,
    model: $("model").value.trim() || DEFAULT_SETTINGS.model,
    apiKey: $("apiKey").value.trim(),
    actions: actions.map((a) => ({ id: a.id, title: a.title.trim() || "未命名", prompt: a.prompt.trim() }))
  };
  await chrome.storage.local.set({ settings });
  chrome.runtime.sendMessage({ type: "rebuildMenus" }); // 通知后台重建右键菜单
  setStatus("已保存 ✓（右键菜单已更新）", true);
});

$("test").addEventListener("click", async () => {
  const baseUrl = $("baseUrl").value.trim() || DEFAULT_SETTINGS.baseUrl;
  const model = $("model").value.trim() || DEFAULT_SETTINGS.model;
  const apiKey = $("apiKey").value.trim();

  if (!apiKey) { setStatus("请先填写 API Key", false); return; }

  setStatus("测试中…", true);
  try {
    const res = await fetch(baseUrl.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
      body: JSON.stringify({ model: model, messages: [{ role: "user", content: "ping" }], max_tokens: 5 })
    });
    if (!res.ok) {
      const t = await res.text();
      setStatus("连接失败 (" + res.status + "): " + t.slice(0, 200), false);
    } else {
      setStatus("连接成功 ✓", true);
    }
  } catch (err) {
    setStatus("请求出错: " + (err && err.message ? err.message : String(err)), false);
  }
});

load();
