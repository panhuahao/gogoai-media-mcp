import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_BASE_URL = "https://api.gogoai.asia/v1";
const DEFAULT_IMAGE_MODEL = "gpt-image-2.6";
const DEFAULT_IMAGE_RESPONSE_FORMAT = "url";
const DEFAULT_VIDEO_MODEL = "sora-2";
const DEFAULT_VIDEO_ENDPOINT = "/videos";
const DEFAULT_USER_AGENT = "OpenAI/Node 4.0";
const DEFAULT_TIMEOUT_MS = 180_000;
const DEFAULT_INLINE_MAX_BYTES = 262_144;

const IMAGE_MODEL_PATTERNS = ["image", "dall-e", "flux", "imagen", "midjourney", "cogview", "ideogram"];
const VIDEO_MODEL_PATTERNS = ["video", "sora", "veo", "kling", "wan", "seedance", "luma", "hailuo", "runway", "cogvideo", "vidu", "hunyuan-video"];

export function getConfig() {
  const apiKey = (process.env.OPENAI_API_KEY || process.env.GOGOAI_API_KEY || "").trim();
  const baseUrl = (process.env.OPENAI_BASE_URL || process.env.GOGOAI_BASE_URL || DEFAULT_BASE_URL)
    .trim()
    .replace(/\/+$/, "");
  const outputDir = (
    process.env.GOGOAI_OUTPUT_DIR ||
    process.env.DOWNLOAD_DIR ||
    path.join(os.homedir(), "Pictures", "gogoai-media")
  ).trim();
  const imageModel = (process.env.GOGOAI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL).trim();
  const imageResponseFormat = (process.env.GOGOAI_IMAGE_RESPONSE_FORMAT || DEFAULT_IMAGE_RESPONSE_FORMAT)
    .trim()
    .toLowerCase();
  const videoModel = (process.env.GOGOAI_VIDEO_MODEL || DEFAULT_VIDEO_MODEL).trim();
  let videoEndpoint = (process.env.GOGOAI_VIDEO_ENDPOINT || DEFAULT_VIDEO_ENDPOINT).trim();
  if (!videoEndpoint.startsWith("/")) {
    videoEndpoint = `/${videoEndpoint}`;
  }
  const userAgent = (process.env.GOGOAI_USER_AGENT || DEFAULT_USER_AGENT).trim();
  const timeoutRaw = Number(process.env.GOGOAI_TIMEOUT_MS || DEFAULT_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(timeoutRaw) && timeoutRaw >= 1000 ? Math.floor(timeoutRaw) : DEFAULT_TIMEOUT_MS;
  const returnInlineImage = String(process.env.GOGOAI_RETURN_INLINE_IMAGE || "false").toLowerCase() === "true";
  const inlineMaxRaw = Number(process.env.GOGOAI_INLINE_MAX_BYTES || DEFAULT_INLINE_MAX_BYTES);
  const inlineMaxBytes = Number.isFinite(inlineMaxRaw) && inlineMaxRaw > 0 ? Math.floor(inlineMaxRaw) : DEFAULT_INLINE_MAX_BYTES;

  return {
    apiKey,
    baseUrl,
    outputDir,
    imageModel,
    imageResponseFormat,
    videoModel,
    videoEndpoint,
    userAgent,
    timeoutMs,
    returnInlineImage,
    inlineMaxBytes,
  };
}

function requireApiKey(cfg) {
  if (!cfg.apiKey) {
    throw new Error("Missing API key. Set OPENAI_API_KEY (or GOGOAI_API_KEY) in MCP server env.");
  }
}

export function expandHome(p) {
  if (!p) return p;
  if (p === "~") return os.homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}

export function resolveOutputDir(customDir, fallbackDir) {
  const dir = path.resolve(expandHome(customDir || fallbackDir));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function sanitizeSlug(text, fallback = "media") {
  const cleaned = String(text || "")
    .normalize("NFKD")
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || fallback;
}

function formatTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
    `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  );
}

export function detectImageExt(buf, contentType = "") {
  if (buf && buf.length >= 12) {
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return "gif";
    if (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
      return "webp";
    }
  }
  const ct = String(contentType || "").toLowerCase();
  if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg";
  if (ct.includes("webp")) return "webp";
  if (ct.includes("gif")) return "gif";
  if (ct.includes("png")) return "png";
  return "png";
}

export function extToMime(ext) {
  switch (String(ext).toLowerCase()) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    case "mp4":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "mov":
      return "video/quicktime";
    default:
      return "image/png";
  }
}

export function detectVideoExt(buf, contentType = "") {
  if (buf && buf.length >= 12) {
    if (buf.subarray(4, 8).toString("ascii") === "ftyp") return "mp4";
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "webm";
  }
  const ct = String(contentType || "").toLowerCase();
  if (ct.includes("webm")) return "webm";
  if (ct.includes("quicktime") || ct.includes("mov")) return "mov";
  return "mp4";
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function parseErrorBody(resp) {
  const text = await resp.text().catch(() => "");
  if (!text) return `HTTP ${resp.status} ${resp.statusText || ""}`.trim();
  try {
    const parsed = JSON.parse(text);
    const msg = parsed?.error?.message || parsed?.message || parsed?.detail;
    if (msg) return `HTTP ${resp.status}: ${msg}`;
  } catch {
    // ignore JSON parse failure
  }
  return `HTTP ${resp.status}: ${text.slice(0, 400)}`;
}

async function apiJsonRequest(cfg, method, endpointPath, body = undefined, extraHeaders = {}) {
  requireApiKey(cfg);
  const url = `${cfg.baseUrl}${endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`}`;
  const headers = {
    Authorization: `Bearer ${cfg.apiKey}`,
    Accept: "application/json",
    "User-Agent": cfg.userAgent,
    ...extraHeaders,
  };
  const init = { method, headers };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const resp = await fetchWithTimeout(url, init, cfg.timeoutMs);
  if (!resp.ok) {
    const errMsg = await parseErrorBody(resp);
    const err = new Error(errMsg);
    err.status = resp.status;
    throw err;
  }
  const raw = await resp.text();
  return raw.trim() ? JSON.parse(raw) : {};
}

export async function downloadToBuffer(url, headers = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const resp = await fetchWithTimeout(url, { method: "GET", headers }, timeoutMs);
  if (!resp.ok) {
    const errMsg = await parseErrorBody(resp);
    throw new Error(`Failed to download media (${errMsg})`);
  }
  const contentType = resp.headers.get("content-type") || "";
  const arr = await resp.arrayBuffer();
  return { buffer: Buffer.from(arr), contentType };
}

function buildTargetPath(outputDir, filename, fallbackSlug, index, total, ext) {
  if (filename) {
    const rawName = path.basename(filename);
    const parsed = path.parse(rawName);
    const safeStem = sanitizeSlug(parsed.name || fallbackSlug, fallbackSlug);
    const finalExt = (parsed.ext ? parsed.ext.slice(1) : ext).toLowerCase() || ext;
    const name = total > 1 ? `${safeStem}-${index + 1}.${finalExt}` : `${safeStem}.${finalExt}`;
    return path.join(outputDir, name);
  }
  const suffix = total > 1 ? `-${index + 1}` : "";
  const rand = Math.random().toString(36).slice(2, 6);
  return path.join(outputDir, `${formatTimestamp()}-${sanitizeSlug(fallbackSlug)}-${rand}${suffix}.${ext}`);
}

function classifyModel(id) {
  const low = String(id || "").toLowerCase();
  if (VIDEO_MODEL_PATTERNS.some((p) => low.includes(p))) return "video";
  if (IMAGE_MODEL_PATTERNS.some((p) => low.includes(p))) return "image";
  return "other";
}

async function saveImageItems(items, cfg, { outputDir, filename, slug }) {
  const dir = resolveOutputDir(outputDir, cfg.outputDir);
  const files = [];
  const inlineBlocks = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i] || {};
    let buffer = null;
    let contentType = "";
    const remoteUrl = typeof item.url === "string" && item.url.trim() ? item.url.trim() : null;
    const b64 = typeof item.b64_json === "string" && item.b64_json.trim() ? item.b64_json.trim() : null;

    if (remoteUrl) {
      const dl = await downloadToBuffer(
        remoteUrl,
        { "User-Agent": cfg.userAgent },
        cfg.timeoutMs,
      );
      buffer = dl.buffer;
      contentType = dl.contentType;
    } else if (b64) {
      buffer = Buffer.from(b64, "base64");
      contentType = item.mime_type || "";
    } else {
      throw new Error(`Image result item #${i + 1} contains neither url nor b64_json.`);
    }

    const ext = detectImageExt(buffer, contentType || item.output_format || "");
    const mimeType = extToMime(ext);
    const outPath = buildTargetPath(dir, filename, slug, i, items.length, ext);
    fs.writeFileSync(outPath, buffer);

    files.push({
      path: outPath,
      size_bytes: buffer.length,
      mime_type: mimeType,
      url: remoteUrl,
      revised_prompt: item.revised_prompt || null,
      width: item.width || null,
      height: item.height || null,
      source: remoteUrl ? "url" : "b64_json",
    });

    if (cfg.returnInlineImage && buffer.length <= cfg.inlineMaxBytes) {
      inlineBlocks.push({
        type: "image",
        data: buffer.toString("base64"),
        mimeType,
      });
    }
  }

  return { dir, files, inlineBlocks };
}

export async function listModels(args = {}) {
  const cfg = getConfig();
  const category = String(args.category || "all").toLowerCase();
  const data = await apiJsonRequest(cfg, "GET", "/models");
  const rawList = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];

  const image = [];
  const video = [];
  const other = [];
  for (const m of rawList) {
    const id = typeof m === "string" ? m : m?.id;
    if (!id) continue;
    const cat = classifyModel(id);
    if (cat === "image") image.push(id);
    else if (cat === "video") video.push(id);
    else other.push(id);
  }
  image.sort();
  video.sort();
  other.sort();

  const result = { base_url: cfg.baseUrl };
  if (category === "image") {
    result.image_models = image;
  } else if (category === "video") {
    result.video_models = video;
  } else if (category === "other") {
    result.other_models = other;
  } else {
    result.image_models = image;
    result.video_models = video;
    result.other_models = other;
  }
  return {
    data: result,
    inlineBlocks: [],
  };
}

export async function generateImage(args = {}) {
  const cfg = getConfig();
  const prompt = String(args.prompt || "").trim();
  if (!prompt) throw new Error("prompt is required.");

  const model = String(args.model || cfg.imageModel).trim();
  const n = Math.max(1, Math.min(4, Number(args.n || 1)));
  const size = args.size ? String(args.size).trim() : "1024x1024";
  const requestedFormat = String(args.response_format || cfg.imageResponseFormat || "url")
    .trim()
    .toLowerCase();

  const payload = { model, prompt, n, size };
  if (args.quality) payload.quality = String(args.quality).trim();
  if (args.background) payload.background = String(args.background).trim();
  if (args.output_format) payload.output_format = String(args.output_format).trim();
  if (requestedFormat && requestedFormat !== "auto") {
    payload.response_format = requestedFormat;
  }

  const t0 = Date.now();
  let resp;
  try {
    resp = await apiJsonRequest(cfg, "POST", "/images/generations", payload);
  } catch (err) {
    // Graceful retry once if upstream rejects response_format parameter
    if (
      err.status === 400 &&
      payload.response_format === "url" &&
      /response_format/i.test(String(err.message || ""))
    ) {
      delete payload.response_format;
      resp = await apiJsonRequest(cfg, "POST", "/images/generations", payload);
    } else {
      throw err;
    }
  }

  const items = Array.isArray(resp?.data) ? resp.data : [];
  if (items.length === 0) {
    throw new Error("Gateway returned an empty image list (data[]).");
  }

  const { dir, files, inlineBlocks } = await saveImageItems(items, cfg, {
    outputDir: args.output_dir,
    filename: args.filename,
    slug: prompt,
  });

  return {
    data: {
      model,
      size,
      response_format_sent: payload.response_format || "omitted",
      elapsed_ms: Date.now() - t0,
      output_dir: dir,
      files,
    },
    inlineBlocks,
  };
}

async function loadInputImageAsBlob(ref, cfg) {
  const s = String(ref || "").trim();
  if (!s) throw new Error("Empty image path or URL.");
  if (/^https?:\/\//i.test(s)) {
    const { buffer, contentType } = await downloadToBuffer(s, { "User-Agent": cfg.userAgent }, cfg.timeoutMs);
    const ext = detectImageExt(buffer, contentType);
    const mime = extToMime(ext);
    return { blob: new Blob([buffer], { type: mime }), filename: `input.${ext}` };
  }
  const absPath = path.resolve(expandHome(s));
  if (!fs.existsSync(absPath)) {
    throw new Error(`Input image not found: ${absPath}`);
  }
  const buffer = fs.readFileSync(absPath);
  const ext = detectImageExt(buffer, path.extname(absPath).slice(1));
  const mime = extToMime(ext);
  return { blob: new Blob([buffer], { type: mime }), filename: path.basename(absPath) || `input.${ext}` };
}

export async function editImage(args = {}) {
  const cfg = getConfig();
  requireApiKey(cfg);

  const prompt = String(args.prompt || "").trim();
  if (!prompt) throw new Error("prompt is required.");
  const imagePaths = Array.isArray(args.image_paths)
    ? args.image_paths
    : args.image_path
      ? [args.image_path]
      : [];
  if (imagePaths.length === 0) {
    throw new Error("image_paths (array of local file paths or URLs) is required.");
  }

  const model = String(args.model || cfg.imageModel).trim();
  const n = Math.max(1, Math.min(4, Number(args.n || 1)));
  const requestedFormat = String(args.response_format || cfg.imageResponseFormat || "url")
    .trim()
    .toLowerCase();

  const buildForm = async (includeFormat) => {
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", prompt);
    form.append("n", String(n));
    if (args.size) form.append("size", String(args.size).trim());
    if (args.quality) form.append("quality", String(args.quality).trim());
    if (args.background) form.append("background", String(args.background).trim());
    if (includeFormat && requestedFormat && requestedFormat !== "auto") {
      form.append("response_format", requestedFormat);
    }

    const fieldName = imagePaths.length > 1 ? "image[]" : "image";
    for (const ref of imagePaths) {
      const { blob, filename } = await loadInputImageAsBlob(ref, cfg);
      form.append(fieldName, blob, filename);
    }
    if (args.mask_path) {
      const { blob, filename } = await loadInputImageAsBlob(args.mask_path, cfg);
      form.append("mask", blob, filename);
    }
    return form;
  };

  const t0 = Date.now();
  const doPost = async (form) => {
    const resp = await fetchWithTimeout(
      `${cfg.baseUrl}/images/edits`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          Accept: "application/json",
          "User-Agent": cfg.userAgent,
        },
        body: form,
      },
      cfg.timeoutMs,
    );
    if (!resp.ok) {
      const msg = await parseErrorBody(resp);
      const err = new Error(msg);
      err.status = resp.status;
      throw err;
    }
    return resp.json();
  };

  let resp;
  try {
    resp = await doPost(await buildForm(true));
  } catch (err) {
    if (
      err.status === 400 &&
      requestedFormat === "url" &&
      /response_format/i.test(String(err.message || ""))
    ) {
      resp = await doPost(await buildForm(false));
    } else {
      throw err;
    }
  }

  const items = Array.isArray(resp?.data) ? resp.data : [];
  if (items.length === 0) {
    throw new Error("Gateway returned an empty edited image list (data[]).");
  }

  const { dir, files, inlineBlocks } = await saveImageItems(items, cfg, {
    outputDir: args.output_dir,
    filename: args.filename,
    slug: `edit-${prompt}`,
  });

  return {
    data: {
      model,
      elapsed_ms: Date.now() - t0,
      output_dir: dir,
      files,
    },
    inlineBlocks,
  };
}

function extractVideoUrl(obj) {
  if (!obj || typeof obj !== "object") return null;
  const candidates = [
    obj.url,
    obj.video_url,
    obj.download_url,
    obj.output?.url,
    obj.output?.video_url,
    obj.video?.url,
    Array.isArray(obj.data) ? obj.data[0]?.url : null,
    Array.isArray(obj.outputs) ? obj.outputs[0]?.url : null,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && /^https?:\/\//i.test(c.trim())) {
      return c.trim();
    }
  }
  return null;
}

function extractVideoStatus(obj) {
  return String(obj?.status || obj?.state || obj?.data?.status || "").trim().toLowerCase();
}

function isTerminalSuccess(status) {
  return ["completed", "succeeded", "success", "done", "ready"].includes(status);
}

function isTerminalFailure(status) {
  return ["failed", "error", "cancelled", "canceled", "expired"].includes(status);
}

async function saveVideoBuffer(buffer, contentType, cfg, { outputDir, filename, slug }) {
  const dir = resolveOutputDir(outputDir, cfg.outputDir);
  const ext = detectVideoExt(buffer, contentType);
  const outPath = buildTargetPath(dir, filename, slug, 0, 1, ext);
  fs.writeFileSync(outPath, buffer);
  return {
    path: outPath,
    size_bytes: buffer.length,
    mime_type: extToMime(ext),
    output_dir: dir,
  };
}

export async function getVideoStatus(args = {}) {
  const cfg = getConfig();
  const videoId = String(args.video_id || args.task_id || "").trim();
  if (!videoId) throw new Error("video_id is required.");
  const shouldDownload = args.download !== false;

  const baseEndpoint = cfg.videoEndpoint === "/videos/generations" ? "/videos/generations" : "/videos";
  let data;
  try {
    data = await apiJsonRequest(cfg, "GET", `${baseEndpoint}/${encodeURIComponent(videoId)}`);
  } catch (err) {
    if (err.status === 404) {
      const alt = baseEndpoint === "/videos" ? "/videos/generations" : "/videos";
      data = await apiJsonRequest(cfg, "GET", `${alt}/${encodeURIComponent(videoId)}`);
    } else {
      throw err;
    }
  }

  const status = extractVideoStatus(data);
  const videoUrl = extractVideoUrl(data);
  const result = {
    video_id: videoId,
    status: status || "unknown",
    progress: data?.progress ?? null,
    model: data?.model ?? null,
    video_url: videoUrl,
    error: data?.error || null,
  };

  if (shouldDownload && (isTerminalSuccess(status) || videoUrl)) {
    let dl;
    if (videoUrl) {
      dl = await downloadToBuffer(videoUrl, { "User-Agent": cfg.userAgent }, cfg.timeoutMs);
    } else {
      // OpenAI / sub2api Videos API content endpoint
      const contentUrl = `${cfg.baseUrl}/videos/${encodeURIComponent(videoId)}/content`;
      dl = await downloadToBuffer(
        contentUrl,
        {
          Authorization: `Bearer ${cfg.apiKey}`,
          "User-Agent": cfg.userAgent,
        },
        cfg.timeoutMs,
      );
    }
    const saved = await saveVideoBuffer(dl.buffer, dl.contentType, cfg, {
      outputDir: args.output_dir,
      filename: args.filename,
      slug: `video-${videoId}`,
    });
    result.file = saved;
  }

  return { data: result, inlineBlocks: [] };
}

export async function generateVideo(args = {}) {
  const cfg = getConfig();
  const prompt = String(args.prompt || "").trim();
  if (!prompt) throw new Error("prompt is required.");

  const model = String(args.model || cfg.videoModel).trim();
  const payload = { model, prompt };
  if (args.seconds !== undefined && args.seconds !== null) payload.seconds = Number(args.seconds);
  if (args.duration !== undefined && args.duration !== null && payload.seconds === undefined) {
    payload.duration = Number(args.duration);
  }
  if (args.size) payload.size = String(args.size).trim();
  if (args.aspect_ratio) payload.aspect_ratio = String(args.aspect_ratio).trim();

  if (args.image_path) {
    const s = String(args.image_path).trim();
    if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s)) {
      payload.image_url = s;
    } else {
      const absPath = path.resolve(expandHome(s));
      if (!fs.existsSync(absPath)) {
        throw new Error(`Reference image not found: ${absPath}`);
      }
      const buf = fs.readFileSync(absPath);
      const ext = detectImageExt(buf, path.extname(absPath).slice(1));
      payload.image_url = `data:${extToMime(ext)};base64,${buf.toString("base64")}`;
    }
  }

  const t0 = Date.now();
  let endpointUsed = cfg.videoEndpoint;
  let resp;
  try {
    resp = await apiJsonRequest(cfg, "POST", endpointUsed, payload);
  } catch (err) {
    if (err.status === 404 || err.status === 405) {
      endpointUsed = endpointUsed === "/videos" ? "/videos/generations" : "/videos";
      resp = await apiJsonRequest(cfg, "POST", endpointUsed, payload);
    } else {
      throw err;
    }
  }

  // Immediate URL returned (synchronous video gateway)
  const directUrl = extractVideoUrl(resp);
  const videoId = String(resp?.id || resp?.task_id || resp?.request_id || resp?.data?.id || "").trim();
  const status = extractVideoStatus(resp);

  if (directUrl) {
    const dl = await downloadToBuffer(directUrl, { "User-Agent": cfg.userAgent }, cfg.timeoutMs);
    const saved = await saveVideoBuffer(dl.buffer, dl.contentType, cfg, {
      outputDir: args.output_dir,
      filename: args.filename,
      slug: prompt,
    });
    return {
      data: {
        video_id: videoId || null,
        model,
        endpoint: endpointUsed,
        status: status || "completed",
        elapsed_ms: Date.now() - t0,
        video_url: directUrl,
        file: saved,
      },
      inlineBlocks: [],
    };
  }

  if (!videoId) {
    return {
      data: {
        model,
        endpoint: endpointUsed,
        elapsed_ms: Date.now() - t0,
        raw: resp,
      },
      inlineBlocks: [],
    };
  }

  const wait = Boolean(args.wait);
  if (!wait) {
    return {
      data: {
        video_id: videoId,
        model,
        endpoint: endpointUsed,
        status: status || "queued",
        elapsed_ms: Date.now() - t0,
        hint: "Use get_video_status with this video_id to poll and auto-download when completed.",
      },
      inlineBlocks: [],
    };
  }

  const pollIntervalSec = Math.max(2, Math.min(30, Number(args.poll_interval_seconds || 5)));
  const maxWaitSec = Math.max(10, Math.min(900, Number(args.max_wait_seconds || 300)));
  const deadline = Date.now() + maxWaitSec * 1000;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollIntervalSec * 1000));
    const st = await getVideoStatus({
      video_id: videoId,
      output_dir: args.output_dir,
      filename: args.filename,
      download: true,
    });
    if (isTerminalSuccess(st.data.status) || st.data.file) {
      return {
        data: { ...st.data, model, endpoint: endpointUsed, elapsed_ms: Date.now() - t0 },
        inlineBlocks: [],
      };
    }
    if (isTerminalFailure(st.data.status)) {
      throw new Error(`Video job ${videoId} ended with status=${st.data.status}: ${JSON.stringify(st.data.error || {})}`);
    }
  }

  return {
    data: {
      video_id: videoId,
      model,
      endpoint: endpointUsed,
      status: "timeout_waiting",
      elapsed_ms: Date.now() - t0,
      hint: "Job is still running upstream. Call get_video_status later to download.",
    },
    inlineBlocks: [],
  };
}
