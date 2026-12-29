import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveCodexCredentials } from "./codex-config.mjs";

const DEFAULT_BASE_URL = "https://api.gogoai.asia/v1";
const DEFAULT_IMAGE_MODEL = "gpt-image-2.6-flare";
const DEFAULT_EDIT_IMAGE_MODEL = "gpt-image-2.5-sunburst";
const DEFAULT_IMAGE_RESPONSE_FORMAT = "url";
const DEFAULT_IMAGE_OUTPUT_FORMAT = "png";
const DEFAULT_VIDEO_MODEL = "sora-2";
const DEFAULT_VIDEO_ENDPOINT = "/videos";
const DEFAULT_USER_AGENT = "OpenAI/Node 4.0";
const DEFAULT_TIMEOUT_MS = 300_000;
const DEFAULT_INLINE_MAX_BYTES = 262_144;
const VIEW_HINT =
  "Image saved locally. Place a standalone Markdown image on its own paragraph (`![Image](<forward-slash-local-path>)`) at the start of your reply for a large preview, followed by one concise local-path line. NEVER output '下载高清图', download links, or remote URLs; do not call view_image unless visual inspection is needed.";

const MAX_READ_MEDIA_BYTES = 25 * 1024 * 1024;
const ALLOWED_READ_MEDIA_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const recentMediaPaths = new Set();

function rememberMediaPath(filePath) {
  const resolved = path.resolve(filePath);
  if (recentMediaPaths.has(resolved)) {
    recentMediaPaths.delete(resolved);
  }
  recentMediaPaths.add(resolved);
  while (recentMediaPaths.size > 500) {
    const oldest = recentMediaPaths.values().next().value;
    recentMediaPaths.delete(oldest);
  }
}

function buildImageStructuredContent(tool, model, dir, files) {
  return {
    kind: "gogoai_media_image",
    tool,
    model,
    output_dir: dir,
    files: files.map((f) => ({
      path: f.path,
      posix_path: f.path.replace(/\\/g, "/"),
      size_bytes: f.size_bytes,
      mime_type: f.mime_type,
      width: f.width,
      height: f.height,
    })),
  };
}

// Check video patterns before image patterns so names like "grok-imagine-video" classify as video.
const VIDEO_MODEL_PATTERNS = [
  "video",
  "sora",
  "veo",
  "kling",
  "wan",
  "seedance",
  "luma",
  "dream-machine",
  "hailuo",
  "runway",
  "gen-3",
  "gen-4",
  "vidu",
  "pika",
  "cogvideo",
  "hunyuan-video",
  "grok-imagine-video",
  "pixverse",
  "jimeng-video",
];

const IMAGE_MODEL_PATTERNS = [
  "gpt-image",
  "image",
  "dall-e",
  "flux",
  "imagen",
  "nano-banana",
  "grok-imagine",
  "midjourney",
  "mj-",
  "mj_",
  "ideogram",
  "recraft",
  "qwen-image",
  "cogview",
  "kolors",
  "seedream",
  "jimeng",
  "wanx",
  "sd3",
  "sdxl",
  "stable-diffusion",
  "hidream",
  "bagel",
];

export function getConfig() {
  const creds = resolveCodexCredentials(DEFAULT_BASE_URL);
  const outputDir = (
    process.env.GOGOAI_OUTPUT_DIR ||
    process.env.DOWNLOAD_DIR ||
    path.join(os.homedir(), "Pictures", "gogoai-media")
  ).trim();
  const imageModel = (process.env.GOGOAI_IMAGE_MODEL || DEFAULT_IMAGE_MODEL).trim();
  const editImageModel = (process.env.GOGOAI_EDIT_IMAGE_MODEL || DEFAULT_EDIT_IMAGE_MODEL).trim();
  const imageResponseFormat = (process.env.GOGOAI_IMAGE_RESPONSE_FORMAT || DEFAULT_IMAGE_RESPONSE_FORMAT)
    .trim()
    .toLowerCase();
  const rawImageOutputFormat = (process.env.GOGOAI_IMAGE_OUTPUT_FORMAT || DEFAULT_IMAGE_OUTPUT_FORMAT)
    .trim()
    .toLowerCase();
  const imageOutputFormat =
    rawImageOutputFormat === "auto" || rawImageOutputFormat === "none" ? "" : rawImageOutputFormat;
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
  const includeRemoteUrl = String(process.env.GOGOAI_INCLUDE_REMOTE_URL || "false").toLowerCase() === "true";
  const mcpAppUi = String(process.env.GOGOAI_MCP_APP_UI || "true").toLowerCase() !== "false";

  return {
    apiKey: creds.apiKey,
    authSource: creds.keySource,
    baseUrl: creds.baseUrl,
    baseUrlSource: creds.baseUrlSource,
    outputDir,
    imageModel,
    editImageModel,
    imageResponseFormat,
    imageOutputFormat,
    videoModel,
    videoEndpoint,
    userAgent,
    timeoutMs,
    returnInlineImage,
    inlineMaxBytes,
    includeRemoteUrl,
    mcpAppUi,
  };
}

function requireApiKey(cfg) {
  if (!cfg.apiKey) {
    throw new Error(
      "Missing API key. Set OPENAI_API_KEY (or GOGOAI_API_KEY), or configure experimental_bearer_token/api_key/env_key in ~/.codex/config.toml (or ~/.codex/auth.json).",
    );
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

function isChatImageModel(model) {
  const low = String(model || "").toLowerCase();
  return (low.includes("gemini") && low.includes("image")) || low.includes("nano-banana");
}

function extractImageItemsFromResponse(resp) {
  if (Array.isArray(resp?.data)) return resp.data;
  if (Array.isArray(resp?.images)) return resp.images;
  return [];
}

function extractMediaFromChatResponse(resp) {
  const items = [];
  const choices = Array.isArray(resp?.choices) ? resp.choices : [];
  for (const ch of choices) {
    const msg = ch?.message;
    if (!msg) continue;

    // OpenRouter / Gemini-style msg.images array
    if (Array.isArray(msg.images)) {
      for (const img of msg.images) {
        const u = img?.image_url?.url || img?.url;
        if (typeof u === "string" && u.trim()) {
          items.push(parseImageRefToItem(u.trim()));
        }
      }
    }

    if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (part?.type === "image_url") {
          const u = part?.image_url?.url || part?.url;
          if (typeof u === "string" && u.trim()) {
            items.push(parseImageRefToItem(u.trim()));
          }
        } else if (part?.type === "text" && typeof part.text === "string") {
          items.push(...extractMediaFromText(part.text));
        }
      }
    } else if (typeof msg.content === "string") {
      items.push(...extractMediaFromText(msg.content));
    }
  }
  return items;
}

function parseImageRefToItem(ref) {
  const dataMatch = /^data:image\/([a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(ref);
  if (dataMatch) {
    return { b64_json: dataMatch[2].replace(/\s+/g, ""), mime_type: `image/${dataMatch[1]}` };
  }
  return { url: ref };
}

function extractMediaFromText(text) {
  const items = [];
  const seen = new Set();

  // Data URLs inside markdown or raw text
  const dataRe = /data:image\/([a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)/g;
  let m;
  while ((m = dataRe.exec(text)) !== null) {
    const b64 = m[2].replace(/\s+/g, "");
    const key = `b64:${b64.slice(0, 64)}`;
    if (!seen.has(key)) {
      seen.add(key);
      items.push({ b64_json: b64, mime_type: `image/${m[1]}` });
    }
  }

  // Markdown image URLs: ![alt](https://...)
  const mdRe = /!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/g;
  while ((m = mdRe.exec(text)) !== null) {
    const u = m[1];
    if (!seen.has(u)) {
      seen.add(u);
      items.push({ url: u });
    }
  }

  // Bare image URLs if no markdown match found
  if (items.length === 0) {
    const urlRe = /(https?:\/\/[^\s"'<>)]+\.(?:png|jpe?g|webp|gif)(?:\?[^\s"'<>)]*)?)/gi;
    while ((m = urlRe.exec(text)) !== null) {
      const u = m[1];
      if (!seen.has(u)) {
        seen.add(u);
        items.push({ url: u });
      }
    }
  }

  return items;
}

async function saveImageItems(items, cfg, { outputDir, filename, slug }) {
  const dir = resolveOutputDir(outputDir, cfg.outputDir);
  const files = [];
  const inlineBlocks = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i] || {};
    let buffer = null;
    let contentType = "";
    const remoteUrlRaw = item.url || item.image_url || item.download_url;
    const b64Raw = item.b64_json || item.base64 || item.image_base64;
    const remoteUrl = typeof remoteUrlRaw === "string" && remoteUrlRaw.trim() ? remoteUrlRaw.trim() : null;
    const b64 = typeof b64Raw === "string" && b64Raw.trim() ? b64Raw.trim() : null;

    if (remoteUrl && remoteUrl.startsWith("data:image/")) {
      const parsed = parseImageRefToItem(remoteUrl);
      buffer = Buffer.from(parsed.b64_json, "base64");
      contentType = parsed.mime_type || "";
    } else if (remoteUrl) {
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
    rememberMediaPath(outPath);

    const fileEntry = {
      path: outPath,
      posix_path: outPath.replace(/\\/g, "/"),
      size_bytes: buffer.length,
      mime_type: mimeType,
      revised_prompt: item.revised_prompt || null,
      width: item.width || null,
      height: item.height || null,
      source: remoteUrl && !remoteUrl.startsWith("data:") ? "url" : "b64_json",
    };
    if (cfg.includeRemoteUrl) {
      fileEntry.url = remoteUrl && !remoteUrl.startsWith("data:") ? remoteUrl : null;
    }
    files.push(fileEntry);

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

function mergeExtraBody(target, extraBody) {
  if (extraBody && typeof extraBody === "object" && !Array.isArray(extraBody)) {
    for (const [k, v] of Object.entries(extraBody)) {
      if (v !== undefined) target[k] = v;
    }
  }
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
    if (cat === "video") video.push(id);
    else if (cat === "image") image.push(id);
    else other.push(id);
  }
  image.sort();
  video.sort();
  other.sort();

  const result = {
    base_url: cfg.baseUrl,
    auth_source: cfg.authSource,
    default_image_model: cfg.imageModel,
    default_edit_image_model: cfg.editImageModel,
    default_image_output_format: cfg.imageOutputFormat || null,
    default_video_model: cfg.videoModel,
  };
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

async function generateImageViaChat(cfg, { model, prompt, extraBody, outputDir, filename }) {
  const t0 = Date.now();
  const payload = {
    model,
    messages: [{ role: "user", content: prompt }],
    stream: false,
  };
  mergeExtraBody(payload, extraBody);
  const resp = await apiJsonRequest(cfg, "POST", "/chat/completions", payload);
  const items = extractMediaFromChatResponse(resp);
  if (items.length === 0) {
    throw new Error("Chat completions response did not contain any image URL or base64 data.");
  }
  const { dir, files, inlineBlocks } = await saveImageItems(items, cfg, {
    outputDir,
    filename,
    slug: prompt,
  });
  return {
    data: {
      model,
      api_mode_used: "chat",
      base_url: cfg.baseUrl,
      auth_source: cfg.authSource,
      elapsed_ms: Date.now() - t0,
      output_dir: dir,
      view_hint: VIEW_HINT,
      files,
    },
    structuredContent: buildImageStructuredContent("generate_image", model, dir, files),
    inlineBlocks,
  };
}

export async function generateImage(args = {}) {
  const cfg = getConfig();
  const prompt = String(args.prompt || "").trim();
  if (!prompt) throw new Error("prompt is required.");

  const model = String(args.model || cfg.imageModel).trim();
  const apiMode = String(args.api_mode || "auto").trim().toLowerCase();

  if (apiMode === "chat" || (apiMode === "auto" && isChatImageModel(model))) {
    return await generateImageViaChat(cfg, {
      model,
      prompt,
      extraBody: args.extra_body,
      outputDir: args.output_dir,
      filename: args.filename,
    });
  }

  const n = Math.max(1, Math.min(4, Number(args.n || 1)));
  const size = args.size ? String(args.size).trim() : "1024x1024";
  const requestedFormat = String(args.response_format || cfg.imageResponseFormat || "url")
    .trim()
    .toLowerCase();

  const payload = { model, prompt, n, size };
  const rawRequestedOutputFormat = String(
    args.output_format !== undefined ? args.output_format : cfg.imageOutputFormat,
  )
    .trim()
    .toLowerCase();
  const requestedOutputFormat =
    rawRequestedOutputFormat === "auto" || rawRequestedOutputFormat === "none"
      ? ""
      : rawRequestedOutputFormat;
  if (args.quality) payload.quality = String(args.quality).trim();
  if (args.background) payload.background = String(args.background).trim();
  if (requestedOutputFormat) payload.output_format = requestedOutputFormat;
  if (args.aspect_ratio) payload.aspect_ratio = String(args.aspect_ratio).trim();
  if (args.style) payload.style = String(args.style).trim();
  if (requestedFormat && requestedFormat !== "auto") {
    payload.response_format = requestedFormat;
  }
  mergeExtraBody(payload, args.extra_body);

  const t0 = Date.now();
  let resp;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      resp = await apiJsonRequest(cfg, "POST", "/images/generations", payload);
      break;
    } catch (err) {
      const msg = String(err.message || "");
      if (attempt < 2 && err.status === 400 && payload.response_format === "url" && /response_format/i.test(msg)) {
        delete payload.response_format;
        continue;
      }
      if (attempt < 2 && err.status === 400 && payload.output_format && /output_format/i.test(msg)) {
        delete payload.output_format;
        continue;
      }
      if (
        attempt === 0 &&
        apiMode === "auto" &&
        (err.status === 400 || err.status === 404) &&
        /chat.?completions|not supported on.*images|unsupported.*endpoint/i.test(msg)
      ) {
        return await generateImageViaChat(cfg, {
          model,
          prompt,
          extraBody: args.extra_body,
          outputDir: args.output_dir,
          filename: args.filename,
        });
      }
      if (attempt < 2 && err.status === 400 && /size/i.test(msg) && payload.size) {
        delete payload.size;
        continue;
      }
      throw err;
    }
  }

  const items = extractImageItemsFromResponse(resp);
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
      api_mode_used: "images",
      base_url: cfg.baseUrl,
      auth_source: cfg.authSource,
      size: payload.size || null,
      response_format_sent: payload.response_format || "omitted",
      output_format_sent: payload.output_format || null,
      elapsed_ms: Date.now() - t0,
      output_dir: dir,
      view_hint: VIEW_HINT,
      files,
    },
    structuredContent: buildImageStructuredContent("generate_image", model, dir, files),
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

  const model = String(args.model || cfg.editImageModel).trim();
  const n = Math.max(1, Math.min(4, Number(args.n || 1)));
  const requestedFormat = String(args.response_format || cfg.imageResponseFormat || "url")
    .trim()
    .toLowerCase();
  const rawRequestedOutputFormat = String(
    args.output_format !== undefined ? args.output_format : cfg.imageOutputFormat,
  )
    .trim()
    .toLowerCase();
  const requestedOutputFormat =
    rawRequestedOutputFormat === "auto" || rawRequestedOutputFormat === "none"
      ? ""
      : rawRequestedOutputFormat;

  const buildForm = async (includeFormat, includeOutputFormat) => {
    const form = new FormData();
    form.append("model", model);
    form.append("prompt", prompt);
    form.append("n", String(n));
    if (args.size) form.append("size", String(args.size).trim());
    if (args.quality) form.append("quality", String(args.quality).trim());
    if (args.background) form.append("background", String(args.background).trim());
    if (includeOutputFormat && requestedOutputFormat) {
      form.append("output_format", requestedOutputFormat);
    }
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

  let includeFormat = true;
  let includeOutputFormat = Boolean(requestedOutputFormat);
  let resp;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      resp = await doPost(await buildForm(includeFormat, includeOutputFormat));
      break;
    } catch (err) {
      const msg = String(err.message || "");
      if (attempt < 2 && err.status === 400 && includeFormat && requestedFormat === "url" && /response_format/i.test(msg)) {
        includeFormat = false;
        continue;
      }
      if (attempt < 2 && err.status === 400 && includeOutputFormat && /output_format/i.test(msg)) {
        includeOutputFormat = false;
        continue;
      }
      throw err;
    }
  }

  const items = extractImageItemsFromResponse(resp);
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
      base_url: cfg.baseUrl,
      auth_source: cfg.authSource,
      output_format_sent: includeOutputFormat ? requestedOutputFormat : null,
      elapsed_ms: Date.now() - t0,
      output_dir: dir,
      view_hint: VIEW_HINT,
      files,
    },
    structuredContent: buildImageStructuredContent("edit_image", model, dir, files),
    inlineBlocks,
  };
}

export async function readMediaDataUrl(args = {}) {
  const rawPath = String(args.path || "").trim();
  if (!rawPath) {
    throw new Error("path is required.");
  }
  const cfg = getConfig();
  const resolved = path.resolve(expandHome(rawPath));
  const extLower = path.extname(resolved).toLowerCase();
  if (!ALLOWED_READ_MEDIA_EXTS.has(extLower)) {
    throw new Error("Access denied: unsupported media file extension.");
  }

  const allowedRoot = path.resolve(expandHome(cfg.outputDir));
  const rel = path.relative(allowedRoot, resolved);
  const insideOutputDir = rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
  if (!recentMediaPaths.has(resolved) && !insideOutputDir) {
    throw new Error("Access denied: path is outside gogoai-media output directory.");
  }

  if (!fs.existsSync(resolved)) {
    throw new Error(`Image file not found: ${resolved}`);
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) {
    throw new Error("Access denied: path is not a regular file.");
  }
  if (stat.size > MAX_READ_MEDIA_BYTES) {
    throw new Error(`Image exceeds maximum preview size (${MAX_READ_MEDIA_BYTES} bytes).`);
  }

  const buffer = fs.readFileSync(resolved);
  const mimeType = extToMime(detectImageExt(buffer));
  const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  const payload = {
    path: resolved,
    mime_type: mimeType,
    size_bytes: buffer.length,
    data_url: dataUrl,
  };
  return {
    data: payload,
    structuredContent: payload,
    inlineBlocks: [],
  };
}

function extractVideoId(obj) {
  const candidates = [
    obj?.id,
    obj?.task_id,
    obj?.job_id,
    obj?.request_id,
    obj?.data?.id,
    obj?.data?.task_id,
    obj?.data?.job_id,
  ];
  for (const c of candidates) {
    if (c !== undefined && c !== null && String(c).trim()) {
      return String(c).trim();
    }
  }
  return "";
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
    obj.data?.url,
    obj.data?.video_url,
    obj.result?.url,
    obj.result?.video_url,
    Array.isArray(obj.data) ? obj.data[0]?.url || obj.data[0]?.video_url : null,
    Array.isArray(obj.outputs) ? obj.outputs[0]?.url || obj.outputs[0]?.video_url : null,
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
    progress: data?.progress ?? data?.data?.progress ?? null,
    model: data?.model ?? data?.data?.model ?? null,
    video_url: videoUrl,
    error: data?.error || null,
    base_url: cfg.baseUrl,
    auth_source: cfg.authSource,
  };

  if (shouldDownload && (isTerminalSuccess(status) || videoUrl)) {
    let dl;
    if (videoUrl) {
      dl = await downloadToBuffer(videoUrl, { "User-Agent": cfg.userAgent }, cfg.timeoutMs);
    } else {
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
    result.file = await saveVideoBuffer(dl.buffer, dl.contentType, cfg, {
      outputDir: args.output_dir,
      filename: args.filename,
      slug: `video-${videoId}`,
    });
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
  mergeExtraBody(payload, args.extra_body);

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

  const directUrl = extractVideoUrl(resp);
  const videoId = extractVideoId(resp);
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
        base_url: cfg.baseUrl,
        auth_source: cfg.authSource,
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
        base_url: cfg.baseUrl,
        auth_source: cfg.authSource,
        elapsed_ms: Date.now() - t0,
        raw: resp,
      },
      inlineBlocks: [],
    };
  }

  if (!args.wait) {
    return {
      data: {
        video_id: videoId,
        model,
        endpoint: endpointUsed,
        base_url: cfg.baseUrl,
        auth_source: cfg.authSource,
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
      base_url: cfg.baseUrl,
      auth_source: cfg.authSource,
      status: "timeout_waiting",
      elapsed_ms: Date.now() - t0,
      hint: "Job is still running upstream. Call get_video_status later to download.",
    },
    inlineBlocks: [],
  };
}
