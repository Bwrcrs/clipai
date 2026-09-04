// markdown.js —— 极简、零依赖的 Markdown 渲染器。
// 只覆盖 LLM 输出最常见的几种语法：代码块、标题、列表、粗体、斜体、行内代码。
// 关键点：先做 HTML 转义、再做 Markdown 变换，保证任何内容都不会注入脚本（防 XSS）。
// 若以后遇到解析不过来的边角情况，可以把这份换成成熟的 marked / markdown-it。

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderMarkdown(src) {
  // 1. 先把 ``` 代码块抽出来、转义后存起来，用占位符替换，避免被下面的按行处理误伤
  const codeBlocks = [];
  src = src.replace(/```[\s\S]*?```/g, (block) => {
    const idx = codeBlocks.length;
    // 去掉首尾的 ``` 和可能的语言标记，以及末尾多余换行
    const code = block
      .replace(/^```[^\n]*\n?/, "")
      .replace(/```$/, "")
      .replace(/\n$/, "");
    codeBlocks.push(escapeHtml(code));
    return "@@CODE" + idx + "@@";
  });

  const lines = src.split("\n");
  const out = [];
  let inList = false;
  let listType = "";

  const closeList = () => {
    if (inList) {
      out.push("</" + listType + ">");
      inList = false;
      listType = "";
    }
  };

  for (const raw of lines) {
    const line = escapeHtml(raw); // 每行整体先转义（占位符不含特殊字符，不受影响）

    // 代码块占位符
    const codeMatch = line.match(/^@@CODE(\d+)@@$/);
    if (codeMatch) {
      closeList();
      out.push("<pre><code>" + codeBlocks[Number(codeMatch[1])] + "</code></pre>");
      continue;
    }

    // 标题 # / ## / ###
    const h = line.match(/^(#{1,3})\s+(.*)$/);
    if (h) {
      closeList();
      const level = h[1].length;
      out.push("<h" + level + ">" + renderInline(h[2]) + "</h" + level + ">");
      continue;
    }

    // 无序列表 - 或 *
    const ul = line.match(/^\s*[-*]\s+(.*)$/);
    if (ul) {
      if (!inList || listType !== "ul") {
        closeList();
        out.push("<ul>");
        inList = true;
        listType = "ul";
      }
      out.push("<li>" + renderInline(ul[1]) + "</li>");
      continue;
    }

    // 有序列表 1. 2.
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ol) {
      if (!inList || listType !== "ol") {
        closeList();
        out.push("<ol>");
        inList = true;
        listType = "ol";
      }
      out.push("<li>" + renderInline(ol[1]) + "</li>");
      continue;
    }

    // 空行 / 普通段落
    closeList();
    if (line.trim() === "") continue;
    out.push("<p>" + renderInline(line) + "</p>");
  }
  closeList();

  return out.join("\n");
}

// 行内语法：行内代码 `、粗体 **、斜体 *（顺序：先代码，再粗体，再斜体）
function renderInline(s) {
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}
