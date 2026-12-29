import readline from "node:readline";
import { editImage, generateImage, generateVideo, getConfig, getVideoStatus, listModels, readMediaDataUrl } from "./media.mjs";
import { VIEWER_MIME_TYPE, VIEWER_RESOURCE_URI, getViewerHtml } from "./viewer-html.mjs";

const SERVER_NAME = "gogoai-media-mcp";
const SERVER_VERSION = "1.3.0";
const SUPPORTED_PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

const TOOLS = [
  {
    name: "generate_image",
    description:
      "PREFERRED local-download image generation tool (use this instead of built-in imagegen to avoid multi-MB base64 context bloat). Auto-reuses API key and base_url from ~/.codex/config.toml or auth.json. Defaults to gpt-image-2.6-flare (unless user specifies another model) with response_format='url', downloads locally, and supports gpt-image-*, Flux, Imagen, Gemini Image/Nano Banana, Seedream, Grok Imagine, Midjourney, Ideogram, Qwen-Image, etc.",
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
      "PREFERRED local-download image editing tool (use this instead of built-in imagegen to avoid multi-MB base64 context bloat). Edits or combines local/remote image(s) via /v1/images/edits, auto-downloads result(s) to disk, and returns concise local path metadata.",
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

const READ_MEDIA_TOOL = {
  name: "read_media_data_url",
  description: "Internal MCP App UI helper to load a generated local image as a data URL. Do not call from the model.",
  annotations: { readOnlyHint: true },
  _meta: {
    ui: {
      visibility: ["app"],
    },
  },
  inputSchema: {
    type: "object",
    properties: {
      path: { type: "string", description: "Local path returned by generate_image or edit_image." },
    },
    required: ["path"],
  },
};

function getToolsList() {
  const { mcpAppUi } = getConfig();
  if (!mcpAppUi) {
    return TOOLS;
  }
  const uiMeta = {
    ui: {
      resourceUri: VIEWER_RESOURCE_URI,
      visibility: ["model", "app"],
    },
    "ui/resourceUri": VIEWER_RESOURCE_URI,
    "openai/outputTemplate": VIEWER_RESOURCE_URI,
  };
  const enhanced = TOOLS.map((tool) => {
    if (tool.name === "generate_image" || tool.name === "edit_image") {
      return { ...tool, _meta: uiMeta };
    }
    return tool;
  });
  enhanced.push(READ_MEDIA_TOOL);
  return enhanced;
}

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
    case "read_media_data_url":
      return await readMediaDataUrl(args);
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
          resources: {},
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
      sendResult(msg.id, { tools: getToolsList() });
      return;
    }

    if (method === "resources/list") {
      sendResult(msg.id, {
        resources: [
          {
            uri: VIEWER_RESOURCE_URI,
            name: "GoGoAI Media Viewer",
            description: "Large inline image preview with zoom, annotation, comments, and background removal.",
            mimeType: VIEWER_MIME_TYPE,
            _meta: { ui: { prefersBorder: false } },
          },
        ],
      });
      return;
    }

    if (method === "resources/templates/list") {
      sendResult(msg.id, { resourceTemplates: [] });
      return;
    }

    if (method === "resources/read") {
      const uri = msg.params?.uri;
      if (uri !== VIEWER_RESOURCE_URI) {
        sendError(msg.id, -32602, "Unknown resource URI");
        return;
      }
      sendResult(msg.id, {
        contents: [
          {
            uri: VIEWER_RESOURCE_URI,
            mimeType: VIEWER_MIME_TYPE,
            text: getViewerHtml(),
            _meta: { ui: { prefersBorder: false } },
          },
        ],
      });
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
        const callResult = { content, isError: false };
        if (res.structuredContent !== undefined) {
          callResult.structuredContent = res.structuredContent;
        }
        sendResult(msg.id, callResult);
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
