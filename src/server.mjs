import readline from "node:readline";
import { editImage, generateImage, generateVideo, getVideoStatus, listModels } from "./media.mjs";

const SERVER_NAME = "gogoai-media-mcp";
const SERVER_VERSION = "1.3.1";
const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const TOOLS = [
  {
    name: "generate_image",
    description:
      "Local-download image generation tool for OpenAI/sub2api-compatible gateways. Use only when the user explicitly asks for gogoai-media, requests a specific custom/third-party image model (e.g. gpt-image-2.6-flare, gpt-image-2.5-sunburst, Flux, Imagen, Gemini Image/Nano Banana, Seedream, Grok Imagine, Midjourney, Ideogram, Qwen-Image), or wants direct local download; otherwise let Codex's native built-in image generation handle ordinary requests. Auto-reuses API key and base_url from ~/.codex/config.toml or auth.json.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Detailed image generation prompt." },
        model: {
          type: "string",
          description:
            "Optional image model override (defaults to GOGOAI_IMAGE_MODEL or gpt-image-2.6-flare). Also supports gpt-image-2.6, gpt-image-2.6-exact, flux-*, gemini-*-image, nano-banana*, doubao-seedream-*, grok-imagine*, etc.",
        },
        api_mode: {
          type: "string",
          enum: ["auto", "images", "chat"],
          default: "auto",
          description: "Endpoint mode: auto (default; uses /chat/completions for gemini-image/nano-banana, /images/generations otherwise), images, or chat.",
        },
        size: { type: "string", description: "Image size such as 1024x1024, 1536x1024, 1024x1536, or auto.", default: "1024x1024" },
        aspect_ratio: { type: "string", description: "Optional aspect ratio for models that support it (e.g. 16:9, 9:16, 1:1)." },
        style: { type: "string", description: "Optional style preset for compatible models." },
        n: { type: "integer", minimum: 1, maximum: 4, description: "Number of images to generate (1-4).", default: 1 },
        quality: { type: "string", description: "Optional quality (e.g. auto, low, medium, high)." },
        background: { type: "string", description: "Optional background mode (e.g. transparent, opaque, auto)." },
        output_format: {
          type: "string",
          enum: ["png", "webp", "jpeg", "auto"],
          description: "Optional output format (defaults to GOGOAI_IMAGE_OUTPUT_FORMAT or png; also supports webp/jpeg, or auto to omit; auto-retries without it if upstream rejects).",
        },
        response_format: {
          type: "string",
          enum: ["url", "b64_json", "auto"],
          description: "Override upstream response_format. Defaults to url (recommended).",
        },
        extra_body: {
          type: "object",
          description: "Optional extra provider-specific JSON fields merged into the request body (e.g. seed, steps, negative_prompt, resolution).",
        },
        filename: { type: "string", description: "Optional output filename stem or name." },
        output_dir: { type: "string", description: "Optional directory to save downloaded image(s)." },
      },
      required: ["prompt"],
    },
  },
  {
    name: "edit_image",
    description:
      "Local-download image editing tool via /v1/images/edits. Use when the user explicitly asks for gogoai-media or a specific editing model (defaults to GOGOAI_EDIT_IMAGE_MODEL or gpt-image-2.5-sunburst); otherwise let Codex's native built-in image generation handle ordinary edits.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Editing instruction prompt." },
        image_paths: {
          type: "array",
          items: { type: "string" },
          minItems: 1,
          description: "One or more local file paths or http(s) URLs of source image(s).",
        },
        mask_path: { type: "string", description: "Optional local path or URL for mask image." },
        model: { type: "string", description: "Optional image editing model override (defaults to GOGOAI_EDIT_IMAGE_MODEL or gpt-image-2.5-sunburst)." },
        size: { type: "string", description: "Optional output image size (e.g. 1024x1024, auto)." },
        quality: { type: "string", description: "Optional quality (e.g. auto, low, medium, high)." },
        n: { type: "integer", minimum: 1, maximum: 4, default: 1 },
        background: { type: "string", description: "Optional background mode." },
        output_format: {
          type: "string",
          enum: ["png", "webp", "jpeg", "auto"],
          description: "Optional output format (defaults to GOGOAI_IMAGE_OUTPUT_FORMAT or png; also supports webp/jpeg, or auto to omit; auto-retries without it if upstream rejects).",
        },
        response_format: { type: "string", enum: ["url", "b64_json", "auto"] },
        filename: { type: "string", description: "Optional output filename stem or name." },
        output_dir: { type: "string", description: "Optional directory to save downloaded image(s)." },
      },
      required: ["prompt", "image_paths"],
    },
  },
  {
    name: "generate_video",
    description:
      "Submit a video generation job via an OpenAI/sub2api-compatible /v1/videos (or /v1/videos/generations) endpoint. Supports Sora, Veo, Kling, Wan, Seedance, Hailuo, Luma, Runway, Vidu, Grok Video, etc. Downloads immediately if a URL is returned, or polls when wait=true.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Video generation prompt." },
        model: { type: "string", description: "Video model name (defaults to GOGOAI_VIDEO_MODEL or sora-2)." },
        seconds: { type: "number", description: "Optional video duration in seconds." },
        duration: { type: "number", description: "Alias for seconds on some gateways." },
        size: { type: "string", description: "Optional resolution/size (e.g. 1280x720, 720p, 1080p)." },
        aspect_ratio: { type: "string", description: "Optional aspect ratio (e.g. 16:9, 9:16, 1:1)." },
        image_path: { type: "string", description: "Optional reference image (local path, http(s) URL, or data URL) for image-to-video." },
        extra_body: {
          type: "object",
          description: "Optional extra provider-specific JSON fields (e.g. fps, seed, negative_prompt, camera_control, generate_audio, end_image_url).",
        },
        wait: { type: "boolean", default: false, description: "If true, poll until completion and download the video." },
        poll_interval_seconds: { type: "integer", minimum: 2, maximum: 30, default: 5 },
        max_wait_seconds: { type: "integer", minimum: 10, maximum: 900, default: 300 },
        filename: { type: "string", description: "Optional output filename stem or name." },
        output_dir: { type: "string", description: "Optional directory to save downloaded video." },
      },
      required: ["prompt"],
    },
  },
  {
    name: "get_video_status",
    description:
      "Query the status of an async video generation job and automatically download the finished video file to local disk when ready.",
    inputSchema: {
      type: "object",
      properties: {
        video_id: { type: "string", description: "Video job ID returned by generate_video." },
        download: { type: "boolean", default: true, description: "Automatically download video when completed." },
        filename: { type: "string", description: "Optional output filename stem or name." },
        output_dir: { type: "string", description: "Optional directory to save downloaded video." },
      },
      required: ["video_id"],
    },
  },
  {
    name: "list_models",
    description: "List available models from the configured gateway grouped into image, video, and other categories.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["all", "image", "video", "other"],
          default: "all",
          description: "Filter returned model categories.",
        },
      },
    },
  },
];

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message, data = undefined) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  send({ jsonrpc: "2.0", id, error });
}

async function handleToolCall(name, args) {
  switch (name) {
    case "generate_image":
      return await generateImage(args);
    case "edit_image":
      return await editImage(args);
    case "generate_video":
      return await generateVideo(args);
    case "get_video_status":
      return await getVideoStatus(args);
    case "list_models":
      return await listModels(args);
    default: {
      const err = new Error(`Unknown tool: ${name}`);
      err.rpcCode = -32601;
      throw err;
    }
  }
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
    return;
  }
  const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined && msg.id !== null;
  const method = msg.method;

  if (!hasId) {
    return;
  }

  try {
    if (method === "initialize") {
      const requested = msg.params?.protocolVersion;
      const protocolVersion = SUPPORTED_PROTOCOLS.includes(requested)
        ? requested
        : SUPPORTED_PROTOCOLS[1];
      sendResult(msg.id, {
        protocolVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: SERVER_NAME,
          version: SERVER_VERSION,
        },
      });
      return;
    }

    if (method === "ping") {
      sendResult(msg.id, {});
      return;
    }

    if (method === "tools/list") {
      sendResult(msg.id, { tools: TOOLS });
      return;
    }

    if (method === "tools/call") {
      const toolName = msg.params?.name;
      const toolArgs = msg.params?.arguments || {};
      if (!toolName || typeof toolName !== "string") {
        sendError(msg.id, -32602, "Invalid params: tool name is required");
        return;
      }
      try {
        const res = await handleToolCall(toolName, toolArgs);
        const content = [
          { type: "text", text: JSON.stringify(res.data, null, 2) },
          ...(res.inlineBlocks || []),
        ];
        sendResult(msg.id, { content, isError: false });
      } catch (toolErr) {
        if (toolErr?.rpcCode === -32601) {
          sendError(msg.id, -32601, toolErr.message);
          return;
        }
        sendResult(msg.id, {
          content: [{ type: "text", text: `Error: ${toolErr?.message || String(toolErr)}` }],
          isError: true,
        });
      }
      return;
    }

    sendError(msg.id, -32601, `Method not found: ${method}`);
  } catch (err) {
    sendError(msg.id, -32603, err?.message || "Internal error");
  }
}

export function startStdioServer() {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      sendError(null, -32700, "Parse error");
      return;
    }
    handleMessage(msg).catch((err) => {
      process.stderr.write(`[${SERVER_NAME}] unhandled error: ${err?.stack || err}\n`);
    });
  });

  rl.on("close", () => {
    process.exit(0);
  });

  process.on("SIGINT", () => process.exit(0));
  process.on("SIGTERM", () => process.exit(0));
}
