export const VIEWER_RESOURCE_URI = "ui://gogoai-media/viewer.html";
export const VIEWER_MIME_TYPE = "text/html;profile=mcp-app";

export function getViewerHtml() {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>GoGoAI Media Viewer</title>
<style>
  :root {
    --bg: var(--color-background-primary, #f7f7f8);
    --surface: var(--color-background-secondary, #ffffff);
    --surface-2: var(--color-background-tertiary, #f0f0f3);
    --text: var(--color-text-primary, #17171a);
    --text-muted: var(--color-text-secondary, #62626d);
    --border: var(--color-border-primary, rgba(23, 23, 26, 0.12));
    --accent: #2563eb;
    --accent-hover: #1d4ed8;
    --danger: #ef4444;
    --amber: #f59e0b;
    --btn-bg: rgba(255, 255, 255, 0.88);
    --btn-text: #17171a;
    --shadow: 0 8px 28px rgba(0, 0, 0, 0.10);
    font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif);
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --bg: var(--color-background-primary, #141416);
      --surface: var(--color-background-secondary, #1c1c20);
      --surface-2: var(--color-background-tertiary, #26262c);
      --text: var(--color-text-primary, #f3f3f6);
      --text-muted: var(--color-text-secondary, #9e9ea9);
      --border: var(--color-border-primary, rgba(255, 255, 255, 0.12));
      --btn-bg: rgba(34, 34, 40, 0.88);
      --btn-text: #f3f3f6;
      --shadow: 0 10px 30px rgba(0, 0, 0, 0.38);
    }
  }
  :root[data-theme="dark"] {
    --bg: var(--color-background-primary, #141416);
    --surface: var(--color-background-secondary, #1c1c20);
    --surface-2: var(--color-background-tertiary, #26262c);
    --text: var(--color-text-primary, #f3f3f6);
    --text-muted: var(--color-text-secondary, #9e9ea9);
    --border: var(--color-border-primary, rgba(255, 255, 255, 0.12));
    --btn-bg: rgba(34, 34, 40, 0.88);
    --btn-text: #f3f3f6;
    --shadow: 0 10px 30px rgba(0, 0, 0, 0.38);
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: var(--text);
  }
  .card {
    width: 100%;
    max-width: 680px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    overflow: hidden;
    box-shadow: var(--shadow);
  }
  .card.zoomed {
    max-width: 100%;
  }
  .stage-wrap {
    position: relative;
    width: 100%;
    background: repeating-conic-gradient(var(--surface-2) 0% 25%, transparent 0% 50%) 50% / 16px 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 220px;
  }
  .stage-inner {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    max-width: 100%;
    line-height: 0;
  }
  #preview-img {
    display: block;
    width: 100%;
    max-width: 100%;
    max-height: 640px;
    object-fit: contain;
    user-select: none;
    -webkit-user-drag: none;
    cursor: zoom-in;
  }
  .card.zoomed #preview-img {
    max-height: none;
    cursor: zoom-out;
  }
  .mode-annotate #preview-img,
  .mode-comment #preview-img {
    cursor: crosshair;
  }
  #draw-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    touch-action: none;
  }
  .mode-annotate #draw-canvas {
    pointer-events: auto;
    cursor: crosshair;
  }
  #pins-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .pin {
    position: absolute;
    width: 24px;
    height: 24px;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    font-size: 12px;
    font-weight: 700;
    line-height: 24px;
    text-align: center;
    transform: translate(-50%, -50%);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    border: 2px solid #fff;
    pointer-events: auto;
    cursor: pointer;
  }
  .loading, .error-box {
    padding: 40px 20px;
    text-align: center;
    color: var(--text-muted);
    font-size: 13px;
    line-height: 1.5;
  }
  .error-box { color: var(--danger); }
  .spinner {
    width: 26px;
    height: 26px;
    margin: 0 auto 10px;
    border-radius: 50%;
    border: 3px solid var(--border);
    border-top-color: var(--accent);
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .switcher {
    position: absolute;
    top: 10px;
    left: 10px;
    display: flex;
    gap: 6px;
    z-index: 4;
  }
  .pill {
    appearance: none;
    border: 1px solid var(--border);
    background: var(--btn-bg);
    color: var(--btn-text);
    backdrop-filter: blur(8px);
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .pill.active {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }
  .meta-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 12px;
    border-top: 1px solid var(--border);
    font-size: 12px;
    color: var(--text-muted);
  }
  .meta-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 8px 12px 10px;
    border-top: 1px solid var(--border);
    background: var(--surface);
  }
  .btn {
    appearance: none;
    border: 1px solid var(--border);
    background: var(--surface-2);
    color: var(--text);
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.15s ease, border-color 0.15s ease;
  }
  .btn:hover { border-color: var(--accent); }
  .btn.active {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }
  .btn.primary {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }
  .btn.primary:hover { background: var(--accent-hover); }
  .btn-spacer { flex: 1; }
  .sub-panel {
    display: none;
    padding: 8px 12px 12px;
    border-top: 1px solid var(--border);
    background: var(--surface-2);
    font-size: 12px;
  }
  .sub-panel.open { display: block; }
  .sub-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
  }
  .color-dot {
    width: 18px;
    height: 18px;
    border-radius: 999px;
    border: 2px solid transparent;
    cursor: pointer;
    padding: 0;
  }
  .color-dot.active { border-color: var(--text); }
  .comment-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 8px;
  }
  .comment-item {
    display: flex;
    align-items: center;
    gap: 6px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 5px 8px;
  }
  .comment-badge {
    width: 18px;
    height: 18px;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
    flex-shrink: 0;
  }
  .comment-item input, .prompt-input {
    flex: 1;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    border-radius: 8px;
    padding: 6px 9px;
    font-size: 12px;
    outline: none;
  }
  .comment-item input {
    border: none;
    padding: 2px 4px;
    background: transparent;
  }
  .toast {
    white-space: pre-wrap;
    display: none;
    margin: 0 12px 10px;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 12px;
    color: var(--text);
    line-height: 1.45;
    word-break: break-word;
  }
  .toast.open { display: block; }
  .hidden { display: none !important; }
</style>
</head>
<body>
<div class="card" id="card">
  <div class="stage-wrap" id="stage-wrap">
    <div class="switcher hidden" id="switcher"></div>
    <div class="loading" id="loading">
      <div class="spinner"></div>
      <div id="loading-text">正在等待图片生成结果…</div>
    </div>
    <div class="error-box hidden" id="error-box"></div>
    <div class="stage-inner hidden" id="stage-inner">
      <img id="preview-img" alt="Generated image preview" />
      <canvas id="draw-canvas"></canvas>
      <div id="pins-layer"></div>
    </div>
  </div>
  <div class="meta-bar" id="meta-bar">
    <span class="meta-text" id="meta-text">gogoai-media</span>
    <span id="meta-size"></span>
  </div>
  <div class="toolbar" id="toolbar">
    <button class="btn" id="btn-zoom" type="button">放大</button>
    <button class="btn" id="btn-annotate" type="button">标注</button>
    <button class="btn" id="btn-comment" type="button">添加评论</button>
    <span class="btn-spacer"></span>
    <button class="btn" id="btn-rmbg" type="button">移除背景</button>
  </div>
  <div class="sub-panel" id="annotate-panel">
    <div class="sub-row">
      <button class="btn active" id="tool-box" type="button">框选</button>
      <button class="btn" id="tool-brush" type="button">画笔</button>
      <button class="color-dot active" id="color-red" type="button" title="红色" style="background:#ef4444"></button>
      <button class="color-dot" id="color-amber" type="button" title="琥珀色" style="background:#f59e0b"></button>
      <span class="btn-spacer"></span>
      <button class="btn" id="btn-undo" type="button">撤销</button>
      <button class="btn" id="btn-clear" type="button">清空标注</button>
    </div>
  </div>
  <div class="sub-panel" id="comment-panel">
    <div class="comment-list" id="comment-list"></div>
    <div class="sub-row" style="margin-bottom:0">
      <input class="prompt-input" id="general-note" type="text" placeholder="点击图片打点添加坐标评论，或直接输入修改说明…" />
      <button class="btn primary" id="btn-send" type="button">发送修改</button>
    </div>
  </div>
  <div class="toast" id="toast"></div>
</div>
<script>
(() => {
  const PROTOCOLS = ["2026-01-26", "2025-11-21"];
  let rpcId = 1;
  const pending = new Map();
  let hostCaps = {};
  let initialized = false;
  let state = {
    model: "",
    files: [],
    activeIndex: 0,
    mode: "view", // view | annotate | comment
    zoomed: false,
    drawTool: "box", // box | brush
    drawColor: "#ef4444",
    shapes: [], // { type: 'box'|'brush', color, x1,y1,x2,y2 | points:[{x,y}] }
    pins: [], // { x, y, text }
    drawing: null,
  };

  const $ = (id) => document.getElementById(id);
  const card = $("card");
  const loadingEl = $("loading");
  const loadingTextEl = $("loading-text");
  const errorEl = $("error-box");
  const stageInner = $("stage-inner");
  const imgEl = $("preview-img");
  const canvasEl = $("draw-canvas");
  const pinsLayer = $("pins-layer");
  const switcherEl = $("switcher");
  const metaTextEl = $("meta-text");
  const metaSizeEl = $("meta-size");
  const annotatePanel = $("annotate-panel");
  const commentPanel = $("comment-panel");
  const commentList = $("comment-list");
  const generalNote = $("general-note");
  const toastEl = $("toast");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("open");
    reportSize();
  }

  function clearToast() {
    toastEl.classList.remove("open");
    toastEl.textContent = "";
  }

  function toPosix(p) {
    return String(p || "").replace(/\\\\/g, "/");
  }

  function fmtBytes(n) {
    const num = Number(n);
    if (!Number.isFinite(num) || num <= 0) return "";
    if (num < 1024) return num + " B";
    if (num < 1024 * 1024) return (num / 1024).toFixed(1) + " KB";
    return (num / (1024 * 1024)).toFixed(2) + " MB";
  }

  function baseName(p) {
    const parts = toPosix(p).split("/");
    return parts[parts.length - 1] || p;
  }

  function postRpc(payload) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, "*");
    }
  }

  function sendRequest(method, params) {
    const id = rpcId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error("RPC timeout: " + method));
        }
      }, 20000);
      pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      postRpc({ jsonrpc: "2.0", id, method, params });
    });
  }

  function sendNotification(method, params = {}) {
    postRpc({ jsonrpc: "2.0", method, params });
  }

  function applyHostContext(ctx) {
    if (!ctx || typeof ctx !== "object") return;
    if (ctx.theme === "dark" || ctx.theme === "light") {
      document.documentElement.setAttribute("data-theme", ctx.theme);
    }
    const vars = ctx.styles && ctx.styles.variables;
    if (vars && typeof vars === "object") {
      for (const [k, v] of Object.entries(vars)) {
        if (typeof k === "string" && k.startsWith("--") && typeof v === "string") {
          document.documentElement.style.setProperty(k, v);
        }
      }
    }
  }

  let lastW = 0;
  let lastH = 0;
  function reportSize() {
    requestAnimationFrame(() => {
      const rect = card.getBoundingClientRect();
      const w = Math.ceil(rect.width);
      const h = Math.ceil(rect.height);
      if (w > 0 && h > 0 && (Math.abs(w - lastW) > 1 || Math.abs(h - lastH) > 1)) {
        lastW = w;
        lastH = h;
        sendNotification("ui/notifications/size-changed", { width: w, height: h });
      }
    });
  }

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => reportSize()).observe(card);
  }

  function extractResultPayload(result) {
    if (!result || typeof result !== "object") return null;
    if (result.structuredContent && typeof result.structuredContent === "object") {
      return result.structuredContent;
    }
    const first = Array.isArray(result.content) ? result.content.find((c) => c && c.type === "text" && c.text) : null;
    if (first) {
      try {
        return JSON.parse(first.text);
      } catch {
        return null;
      }
    }
    return null;
  }

  function showError(msg) {
    loadingEl.classList.add("hidden");
    stageInner.classList.add("hidden");
    errorEl.textContent = msg;
    errorEl.classList.remove("hidden");
    reportSize();
  }

  function updateMeta() {
    const file = state.files[state.activeIndex];
    if (!file) {
      metaTextEl.textContent = state.model || "gogoai-media";
      metaSizeEl.textContent = "";
      return;
    }
    const dims = (file.width && file.height) ? (file.width + "×" + file.height) :
      (imgEl.naturalWidth && imgEl.naturalHeight ? (imgEl.naturalWidth + "×" + imgEl.naturalHeight) : "");
    const parts = [];
    if (state.model) parts.push(state.model);
    if (dims) parts.push(dims);
    parts.push(baseName(file.path));
    metaTextEl.textContent = parts.join(" · ");
    metaSizeEl.textContent = fmtBytes(file.size_bytes);
  }

  function renderSwitcher() {
    if (state.files.length <= 1) {
      switcherEl.classList.add("hidden");
      switcherEl.innerHTML = "";
      return;
    }
    switcherEl.classList.remove("hidden");
    switcherEl.innerHTML = "";
    state.files.forEach((_, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pill" + (idx === state.activeIndex ? " active" : "");
      btn.textContent = (idx + 1) + " / " + state.files.length;
      btn.onclick = () => {
        if (state.activeIndex === idx) return;
        state.activeIndex = idx;
        state.shapes = [];
        state.pins = [];
        renderSwitcher();
        renderPins();
        renderCommentList();
        redrawCanvas();
        loadActiveImage();
      };
      switcherEl.appendChild(btn);
    });
  }

  async function loadActiveImage() {
    const file = state.files[state.activeIndex];
    if (!file || !file.path) return;
    clearToast();
    errorEl.classList.add("hidden");
    loadingTextEl.textContent = "正在加载高清预览…";
    loadingEl.classList.remove("hidden");
    stageInner.classList.add("hidden");
    updateMeta();

    try {
      const res = await sendRequest("tools/call", {
        name: "read_media_data_url",
        arguments: { path: file.path },
      });
      if (res && res.isError) {
        const msg = (res.content && res.content[0] && res.content[0].text) || "读取本地图片失败";
        showError(msg);
        return;
      }
      const payload = extractResultPayload(res);
      const dataUrl = payload && payload.data_url;
      if (!dataUrl || typeof dataUrl !== "string") {
        showError("未获取到图片数据 (data_url)");
        return;
      }
      imgEl.onload = () => {
        loadingEl.classList.add("hidden");
        stageInner.classList.remove("hidden");
        syncCanvasSize();
        redrawCanvas();
        renderPins();
        updateMeta();
        reportSize();
      };
      imgEl.onerror = () => showError("图片渲染失败");
      imgEl.src = dataUrl;
    } catch (err) {
      showError("加载图片失败：" + (err && err.message ? err.message : String(err)));
    }
  }

  function handleToolResult(result) {
    const payload = extractResultPayload(result);
    if (!payload) return;
    const files = Array.isArray(payload.files) ? payload.files : [];
    if (files.length === 0) {
      showError("工具未返回图片文件");
      return;
    }
    state.model = payload.model || state.model || "";
    state.files = files;
    state.activeIndex = 0;
    state.shapes = [];
    state.pins = [];
    renderSwitcher();
    renderPins();
    renderCommentList();
    loadActiveImage();
  }

  function setMode(nextMode) {
    state.mode = state.mode === nextMode ? "view" : nextMode;
    card.classList.toggle("mode-annotate", state.mode === "annotate");
    card.classList.toggle("mode-comment", state.mode === "comment");
    $("btn-annotate").classList.toggle("active", state.mode === "annotate");
    $("btn-comment").classList.toggle("active", state.mode === "comment");
    annotatePanel.classList.toggle("open", state.mode === "annotate");
    commentPanel.classList.toggle("open", state.mode === "comment" || state.pins.length > 0 || state.shapes.length > 0);
    syncCanvasSize();
    reportSize();
  }

  function syncCanvasSize() {
    const rect = imgEl.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvasEl.width !== w * dpr || canvasEl.height !== h * dpr) {
      canvasEl.width = w * dpr;
      canvasEl.height = h * dpr;
    }
    const ctx = canvasEl.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redrawCanvas();
  }

  function redrawCanvas() {
    const rect = imgEl.getBoundingClientRect();
    const w = rect.width || 1;
    const h = rect.height || 1;
    const ctx = canvasEl.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const list = state.drawing ? state.shapes.concat([state.drawing]) : state.shapes;
    for (const s of list) {
      ctx.strokeStyle = s.color || "#ef4444";
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (s.type === "box") {
        const x = Math.min(s.x1, s.x2) * w;
        const y = Math.min(s.y1, s.y2) * h;
        const bw = Math.abs(s.x2 - s.x1) * w;
        const bh = Math.abs(s.y2 - s.y1) * h;
        ctx.fillStyle = "rgba(239, 68, 68, 0.10)";
        if (s.color === "#f59e0b") ctx.fillStyle = "rgba(245, 158, 11, 0.12)";
        ctx.fillRect(x, y, bw, bh);
        ctx.strokeRect(x, y, bw, bh);
      } else if (s.type === "brush" && Array.isArray(s.points) && s.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x * w, s.points[0].y * h);
        for (let i = 1; i < s.points.length; i++) {
          ctx.lineTo(s.points[i].x * w, s.points[i].y * h);
        }
        ctx.stroke();
      }
    }
  }

  function normPos(evt, el) {
    const r = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (evt.clientX - r.left) / Math.max(1, r.width)));
    const y = Math.max(0, Math.min(1, (evt.clientY - r.top) / Math.max(1, r.height)));
    return { x, y };
  }

  canvasEl.addEventListener("pointerdown", (e) => {
    if (state.mode !== "annotate") return;
    canvasEl.setPointerCapture(e.pointerId);
    const p = normPos(e, canvasEl);
    if (state.drawTool === "box") {
      state.drawing = { type: "box", color: state.drawColor, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
    } else {
      state.drawing = { type: "brush", color: state.drawColor, points: [p] };
    }
    redrawCanvas();
  });

  canvasEl.addEventListener("pointermove", (e) => {
    if (!state.drawing) return;
    const p = normPos(e, canvasEl);
    if (state.drawing.type === "box") {
      state.drawing.x2 = p.x;
      state.drawing.y2 = p.y;
    } else {
      state.drawing.points.push(p);
    }
    redrawCanvas();
  });

  canvasEl.addEventListener("pointerup", () => {
    if (!state.drawing) return;
    const d = state.drawing;
    state.drawing = null;
    if (d.type === "box") {
      if (Math.abs(d.x2 - d.x1) > 0.01 && Math.abs(d.y2 - d.y1) > 0.01) {
        state.shapes.push(d);
      }
    } else if (d.points && d.points.length > 2) {
      state.shapes.push(d);
    }
    redrawCanvas();
    if (state.shapes.length > 0) {
      commentPanel.classList.add("open");
      reportSize();
    }
  });

  imgEl.addEventListener("click", (e) => {
    if (state.mode === "comment") {
      const p = normPos(e, imgEl);
      state.pins.push({ x: p.x, y: p.y, text: "" });
      renderPins();
      renderCommentList();
      commentPanel.classList.add("open");
      reportSize();
      const inputs = commentList.querySelectorAll("input");
      if (inputs.length > 0) inputs[inputs.length - 1].focus();
      return;
    }
    if (state.mode === "view") {
      state.zoomed = !state.zoomed;
      card.classList.toggle("zoomed", state.zoomed);
      $("btn-zoom").textContent = state.zoomed ? "还原" : "放大";
      syncCanvasSize();
      reportSize();
    }
  });

  function renderPins() {
    pinsLayer.innerHTML = "";
    state.pins.forEach((pin, idx) => {
      const el = document.createElement("div");
      el.className = "pin";
      el.style.left = (pin.x * 100).toFixed(2) + "%";
      el.style.top = (pin.y * 100).toFixed(2) + "%";
      el.textContent = String(idx + 1);
      el.title = "点击移除标记 #" + (idx + 1);
      el.onclick = (ev) => {
        ev.stopPropagation();
        state.pins.splice(idx, 1);
        renderPins();
        renderCommentList();
        reportSize();
      };
      pinsLayer.appendChild(el);
    });
  }

  function renderCommentList() {
    commentList.innerHTML = "";
    state.pins.forEach((pin, idx) => {
      const row = document.createElement("div");
      row.className = "comment-item";
      const badge = document.createElement("span");
      badge.className = "comment-badge";
      badge.textContent = String(idx + 1);
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = "位置 (" + Math.round(pin.x * 100) + "%, " + Math.round(pin.y * 100) + "%) 的修改意见";
      input.value = pin.text || "";
      input.oninput = () => { pin.text = input.value; };
      const del = document.createElement("button");
      del.type = "button";
      del.className = "btn";
      del.textContent = "×";
      del.style.padding = "2px 6px";
      del.onclick = () => {
        state.pins.splice(idx, 1);
        renderPins();
        renderCommentList();
        reportSize();
      };
      row.appendChild(badge);
      row.appendChild(input);
      row.appendChild(del);
      commentList.appendChild(row);
    });
  }

  async function dispatchUserPrompt(text) {
    clearToast();
    try {
      const res = await sendRequest("ui/message", {
        role: "user",
        content: [{ type: "text", text }],
      });
      if (!res || !res.isError) {
        showToast("已发送到对话，正在处理修改…");
        return;
      }
    } catch {
      // fall through to compatibility fallbacks
    }
    if (window.openai && typeof window.openai.sendFollowUpMessage === "function") {
      try {
        await window.openai.sendFollowUpMessage({ prompt: text });
        showToast("已发送到对话，正在处理修改…");
        return;
      } catch {
        // fall through to clipboard fallback
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast("当前宿主不支持直接回发消息，已复制指令到剪贴板：\\n" + text);
        return;
      }
    } catch {
      // ignore clipboard errors
    }
    showToast("请复制并发送以下指令：\\n" + text);
  }

  function buildEditPrompt() {
    const file = state.files[state.activeIndex];
    const p = file ? toPosix(file.path) : "";
    const lines = [
      "请使用 gogoai-media 的 edit_image 修改这张图片（image_paths: [\\"" + p + "\\"]，output_format: \\"png\\"）：",
    ];
    state.shapes.forEach((s, idx) => {
      if (s.type === "box") {
        const x1 = Math.round(Math.min(s.x1, s.x2) * 100);
        const y1 = Math.round(Math.min(s.y1, s.y2) * 100);
        const x2 = Math.round(Math.max(s.x1, s.x2) * 100);
        const y2 = Math.round(Math.max(s.y1, s.y2) * 100);
        lines.push("- 框选区域 " + (idx + 1) + ": (" + x1 + "%, " + y1 + "%) - (" + x2 + "%, " + y2 + "%)");
      } else if (s.points && s.points.length) {
        let minX = 1, minY = 1, maxX = 0, maxY = 0;
        for (const pt of s.points) {
          if (pt.x < minX) minX = pt.x;
          if (pt.y < minY) minY = pt.y;
          if (pt.x > maxX) maxX = pt.x;
          if (pt.y > maxY) maxY = pt.y;
        }
        lines.push("- 画笔标注区域 " + (idx + 1) + ": 约 (" + Math.round(minX * 100) + "%, " + Math.round(minY * 100) + "%) - (" + Math.round(maxX * 100) + "%, " + Math.round(maxY * 100) + "%)");
      }
    });
    state.pins.forEach((pin, idx) => {
      const coord = "(" + Math.round(pin.x * 100) + "%, " + Math.round(pin.y * 100) + "%)";
      lines.push("- 评论 #" + (idx + 1) + " 位置 " + coord + ": " + (pin.text.trim() || "请优化该位置"));
    });
    const note = generalNote.value.trim();
    if (note) {
      lines.push("- 补充说明: " + note);
    }
    return lines.join("\\n");
  }

  $("btn-zoom").onclick = () => {
    state.zoomed = !state.zoomed;
    card.classList.toggle("zoomed", state.zoomed);
    $("btn-zoom").textContent = state.zoomed ? "还原" : "放大";
    syncCanvasSize();
    reportSize();
  };
  $("btn-annotate").onclick = () => setMode("annotate");
  $("btn-comment").onclick = () => setMode("comment");
  $("tool-box").onclick = () => {
    state.drawTool = "box";
    $("tool-box").classList.add("active");
    $("tool-brush").classList.remove("active");
  };
  $("tool-brush").onclick = () => {
    state.drawTool = "brush";
    $("tool-brush").classList.add("active");
    $("tool-box").classList.remove("active");
  };
  $("color-red").onclick = () => {
    state.drawColor = "#ef4444";
    $("color-red").classList.add("active");
    $("color-amber").classList.remove("active");
  };
  $("color-amber").onclick = () => {
    state.drawColor = "#f59e0b";
    $("color-amber").classList.add("active");
    $("color-red").classList.remove("active");
  };
  $("btn-undo").onclick = () => {
    state.shapes.pop();
    redrawCanvas();
  };
  $("btn-clear").onclick = () => {
    state.shapes = [];
    redrawCanvas();
  };
  $("btn-rmbg").onclick = () => {
    const file = state.files[state.activeIndex];
    if (!file || !file.path) return;
    const p = toPosix(file.path);
    const prompt = "请使用 gogoai-media 的 edit_image 将这张图移除背景并保存为透明背景 PNG（image_paths: [\\"" + p + "\\"], background: \\"transparent\\", output_format: \\"png\\"）：保持主体完整、边缘干净，仅去除背景。";
    dispatchUserPrompt(prompt);
  };
  $("btn-send").onclick = () => {
    const file = state.files[state.activeIndex];
    if (!file || !file.path) return;
    if (state.shapes.length === 0 && state.pins.length === 0 && !generalNote.value.trim()) {
      showToast("请先在图片上框选/画笔标注、打点评论或输入修改说明。");
      return;
    }
    dispatchUserPrompt(buildEditPrompt());
  };

  window.addEventListener("resize", () => syncCanvasSize());

  window.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return;

    if (Object.prototype.hasOwnProperty.call(msg, "id") && !msg.method) {
      const entry = pending.get(msg.id);
      if (entry) {
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message || "RPC error"));
        else entry.resolve(msg.result);
      }
      return;
    }

    if (msg.method === "ui/resource-teardown" && Object.prototype.hasOwnProperty.call(msg, "id")) {
      postRpc({ jsonrpc: "2.0", id: msg.id, result: {} });
      return;
    }

    if (msg.method === "ui/notifications/host-context-changed") {
      applyHostContext(msg.params);
      reportSize();
      return;
    }

    if (msg.method === "ui/notifications/tool-input" || msg.method === "ui/notifications/tool-input-partial") {
      const args = msg.params && msg.params.arguments;
      if (args && args.model) state.model = String(args.model);
      loadingTextEl.textContent = "正在生成图片" + (state.model ? "（" + state.model + "）" : "") + "…";
      loadingEl.classList.remove("hidden");
      errorEl.classList.add("hidden");
      stageInner.classList.add("hidden");
      updateMeta();
      reportSize();
      return;
    }

    if (msg.method === "ui/notifications/tool-result") {
      handleToolResult(msg.params);
    }
  });

  async function init() {
    for (const ver of PROTOCOLS) {
      try {
        const res = await sendRequest("ui/initialize", {
          protocolVersion: ver,
          appInfo: { name: "gogoai-media-viewer", version: "1.3.0" },
          appCapabilities: {},
        });
        hostCaps = (res && res.hostCapabilities) || {};
        if (res && res.hostContext) applyHostContext(res.hostContext);
        sendNotification("ui/notifications/initialized", {});
        initialized = true;
        break;
      } catch {
        // try fallback protocol version
      }
    }
    if (!initialized && window.openai && window.openai.toolOutput) {
      handleToolResult({ structuredContent: window.openai.toolOutput });
    } else if (window.openai && window.openai.toolOutput && state.files.length === 0) {
      handleToolResult({ structuredContent: window.openai.toolOutput });
    }
    reportSize();
  }

  init();
})();
</script>
</body>
</html>`;
}
