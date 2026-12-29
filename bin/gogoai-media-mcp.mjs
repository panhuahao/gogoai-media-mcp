#!/usr/bin/env node
import { startStdioServer } from "../src/server.mjs";

const args = process.argv.slice(2);
if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write("1.0.0\n");
  process.exit(0);
}
if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(
    [
      "gogoai-media-mcp v1.0.0",
      "Zero-dependency local MCP stdio server for OpenAI-compatible image & video generation.",
      "",
      "Environment variables:",
      "  OPENAI_API_KEY / GOGOAI_API_KEY   API key (required when calling tools)",
      "  OPENAI_BASE_URL / GOGOAI_BASE_URL Gateway base URL (default: https://api.gogoai.asia/v1)",
      "  GOGOAI_OUTPUT_DIR / DOWNLOAD_DIR  Local save directory (default: ~/Pictures/gogoai-media)",
      "  GOGOAI_IMAGE_MODEL                Default image model (default: gpt-image-2.6)",
      "  GOGOAI_IMAGE_RESPONSE_FORMAT      url | b64_json | auto (default: url)",
      "  GOGOAI_VIDEO_MODEL                Default video model (default: sora-2)",
      "  GOGOAI_VIDEO_ENDPOINT             Default video path (default: /videos)",
      "  GOGOAI_RETURN_INLINE_IMAGE        true | false (default: false)",
      "",
      "Usage:",
      "  gogoai-media-mcp                  Start MCP stdio server",
      "  gogoai-media-mcp --version        Print version",
      "  gogoai-media-mcp --help           Print help",
      "",
    ].join("\n"),
  );
  process.exit(0);
}

startStdioServer();
