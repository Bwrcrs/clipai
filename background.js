// background.js —— 扩展的后台 Service Worker（大脑）
// 职责：按用户自定义的"动作"动态生成右键菜单 → 读选中文字 → 流式调 LLM → 推结果给页面。

// 默认动作：右键菜单里的每一项 = 一个菜单项 + 一句提示词。用户可在设置页增删改。
const DEFAULT_ACTIONS = [
  { id: "summarize", title: "总结选中内容", prompt: "你是阅读助手。请用中文把下面这段文字总结成 3~5 条要点，尽量精炼：" },
  { id: "translate", title: "翻译选中内容", prompt: "你是翻译助手。请把下面这段文字翻译成中文，只输出译文：" }
];

// 默认设置。注意：options.js 里也有一份，改动时两边要同步。
const DEFAULT_SETTINGS = {
  baseUrl: "https://api.deepseek.com/v1", // 任何 OpenAI 兼容接口都行
  model: "deepseek-chat",
  apiKey: "", // 首次使用请在设置页填写
  actions: DEFAULT_ACTIONS
};

// 读取设置（用户填的覆盖默认值）
async function getSettings() {
  const data = await chrome.storage.local.get("settings");
  return { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
}

// 根据当前设置重建右键菜单（先 removeAll 再 create，重复加载也不会报"重复 id"）
async function createMenus() {
  await new Promise((resolve) => chrome.contextMenus.removeAll(resolve));
  const settings = await getSettings();
  const actions = settings.actions && settings.actions.length ? settings.actions : DEFAULT_ACTIONS;
  for (const a of actions) {
    chrome.contextMenus.create({
      id: a.id,
      title: "ClipAI：" + a.title,
      contexts: ["selection"]
    });
  }
}

chrome.runtime.onInstalled.addListener(createMenus);

// 设置页保存后，通知后台重建右键菜单
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "rebuildMenus") {
    createMenus().then(() => sendResponse({ ok: true }));
    return true; // 表示会异步调用 sendResponse
  }
});

// 处理右键菜单点击
chrome.contextMenus.onClicked.addListener(async (info) => {
  const text = (info.selectionText || "").trim();
  if (!text) return;

  const settings = await getSettings();

  // 没填 API Key：提示并打开设置页
  if (!settings.apiKey) {
    await sendToActiveTab({ type: "showError", message: "请先在设置页填写 API Key" });
    chrome.runtime.openOptionsPage();
    return;
  }

  // 根据点击的菜单项 id，找到对应动作的提示词
  const actions = settings.actions && settings.actions.length ? settings.actions : DEFAULT_ACTIONS;
  const action = actions.find((a) => a.id === info.menuItemId);
  const systemPrompt = action ? action.prompt : "你是阅读助手，请用中文总结下面的内容：";

  await sendToActiveTab({ type: "showLoading" });

  // 流式输出：结果随到随显示。节流到约 60ms 刷一次，避免每个 token 都发消息。
  let latest = "";
  let flushTimer = null;

  try {
    await callLLMStream(settings, systemPrompt, text, (full) => {
      latest = full;
      if (!flushTimer) {
        flushTimer = setTimeout(() => {
          flushTimer = null;
          sendToActiveTab({ type: "showResult", text: latest });
        }, 60);
      }
    });

    // 流结束，把最后一次内容刷出去
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    await sendToActiveTab({ type: "showResult", text: latest });
  } catch (err) {
    await sendToActiveTab({ type: "showError", message: err && err.message ? err.message : String(err) });
  }
});

// 把消息发给当前活动标签页里的 content script
async function sendToActiveTab(message) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.id != null) {
    try {
      await chrome.tabs.sendMessage(tab.id, message);
    } catch (e) {
      // 页面还没注入 content script（例如安装前就打开的页面），忽略即可
    }
  }
}

// 流式调用 OpenAI 兼容的 chat/completions 接口，每收到一段就回调 onChunk(完整文本)。
// 原理：stream: true 后，响应是 Server-Sent Events (SSE)，逐行解析 "data: {json}"。
async function callLLMStream(settings, systemPrompt, userText, onChunk) {
  const url = settings.baseUrl.replace(/\/+$/, "") + "/chat/completions";

  // 60 秒超时（流式比一次性请求更久）
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + settings.apiKey
      },
      body: JSON.stringify({
        model: settings.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userText }
        ],
        temperature: 0.3,
        stream: true
      }),
      signal: controller.signal
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error("API 请求失败 (" + res.status + "): " + body.slice(0, 200));
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // 按行切分 SSE；最后一行可能不完整，留到下一轮拼接
      const lines = buffer.split("\n");
      buffer = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;

        let json;
        try {
          json = JSON.parse(payload);
        } catch (e) {
          continue; // 忽略解析失败的行
        }

        const delta =
          json.choices && json.choices[0] && json.choices[0].delta && json.choices[0].delta.content;
        if (delta) {
          full += delta;
          onChunk(full);
        }
      }
    }

    if (!full) throw new Error("API 返回内容为空");
    return full;
  } finally {
    clearTimeout(timer);
  }
}
