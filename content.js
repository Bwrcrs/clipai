// content.js —— 注入到每个网页，负责显示"加载中 / 结果 / 错误"的悬浮面板。
// 它自己不主动做事，只在收到 background 发来的消息时弹出面板。

// 防止被重复注入两次
if (!window.__clipaiInjected) {
  window.__clipaiInjected = true;

  let panel = null;

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg.type !== "string") return;

    if (msg.type === "showLoading") {
      showPanel("正在思考，请稍候…", "loading");
    } else if (msg.type === "showResult") {
      showResult(msg.text);
    } else if (msg.type === "showError") {
      showPanel("出错了：" + msg.message, "error");
    }
  });

  // 显示结果。若面板已处于结果状态，则原地更新正文——用于流式输出，避免重建面板导致的闪烁和滚动重置。
  function showResult(text) {
    if (panel && panel.classList.contains("clipai-result")) {
      const body = panel.querySelector(".clipai-body");
      body.innerHTML = renderMarkdown(text); // renderMarkdown 内部会先转义，安全
      body.scrollTop = body.scrollHeight; // 流式时自动滚到底部
    } else {
      showPanel(text, "result");
    }
  }

  function showPanel(text, kind) {
    hidePanel();

    panel = document.createElement("div");
    panel.id = "clipai-panel";
    panel.className = "clipai-" + kind;

    // 头部：标题 + 关闭按钮
    const head = document.createElement("div");
    head.className = "clipai-head";
    const title = document.createElement("span");
    title.textContent = "ClipAI";
    const close = document.createElement("button");
    close.className = "clipai-close";
    close.textContent = "×";
    close.addEventListener("click", hidePanel);
    head.appendChild(title);
    head.appendChild(close);

    // 正文
    const body = document.createElement("div");
    body.className = "clipai-body";
    if (kind === "loading") {
      const spinner = document.createElement("span");
      spinner.className = "clipai-spinner";
      body.appendChild(spinner);
      body.appendChild(document.createTextNode(" " + text));
    } else if (kind === "result") {
      // 结果支持 Markdown 渲染；renderMarkdown 内部先做 HTML 转义，防止 XSS
      body.innerHTML = renderMarkdown(text);
    } else {
      body.textContent = text;
    }

    panel.appendChild(head);
    panel.appendChild(body);

    const host = document.body || document.documentElement;
    host.appendChild(panel);
  }

  function hidePanel() {
    if (panel) {
      panel.remove();
      panel = null;
    }
  }
}
