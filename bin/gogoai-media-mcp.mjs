#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startStdioServer } from "../src/server.mjs";

const VERSION = "1.3.0";
const args = process.argv.slice(2);

if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}

if (args.includes("--install-skill")) {
  const srcPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../skills/gogoai-media/SKILL.md",
  );
  if (!fs.existsSync(srcPath)) {
    process.stderr.write(`Bundled skill file not found: ${srcPath}\n`);
    process.exit(1);
  }
  const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const destDir = path.join(codexHome, "skills", "gogoai-media");
  const destPath = path.join(destDir, "SKILL.md");
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(srcPath, destPath);
  process.stdout.write(
    `Installed Codex skill to: ${destPath}\nRestart Codex Desktop / Codex CLI to load the skill.\n`,
  );
  process.exit(0);
}

if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(
    [
      `gogoai-media-mcp v${VERSION}`,
      "Zero-dependency local MCP stdio server for OpenAI-compatible image & video generation.",
      "Automatically reuses API key & base_url from ~/.codex/config.toml (or ~/.codex/auth.json).",
      "",
      "Environment variables (all optional if configured in Codex config.toml / auth.json):",
      "  OPENAI_API_KEY / GOGOAI_API_KEY   Override API key",
      "  OPENAI_BASE_URL / GOGOAI_BASE_URL Override gateway base URL (default: https://api.gogoai.asia/v1)",
      "  CODEX_HOME                        Override Codex home dir (default: ~/.codex)",
      "  GOGOAI_CODEX_CONFIG_PATH          Override path to config.toml",
      "  GOGOAI_OUTPUT_DIR / DOWNLOAD_DIR  Local save directory (default: ~/Pictures/gogoai-media)",
      "  GOGOAI_IMAGE_MODEL                Default generate_image model (default: gpt-image-2.6-flare)",
      "  GOGOAI_EDIT_IMAGE_MODEL           Default edit_image model (default: gpt-image-2.5-sunburst)",
      "  GOGOAI_IMAGE_RESPONSE_FORMAT      url | b64_json | auto (default: url)",
      "  GOGOAI_IMAGE_OUTPUT_FORMAT        Default output format: png | webp | jpeg | auto (default: png)",
      "  GOGOAI_TIMEOUT_MS                 Request/download timeout in ms (default: 300000)",
      "  GOGOAI_VIDEO_MODEL                Default video model (default: sora-2)",
      "  GOGOAI_VIDEO_ENDPOINT             Default video path (default: /videos)",
      "  GOGOAI_RETURN_INLINE_IMAGE        true | false (default: false)",
      "  GOGOAI_INCLUDE_REMOTE_URL         true | false (default: false)",
      "  GOGOAI_MCP_APP_UI                 true | false (default: true)",
      "",
      "Usage:",
      "  gogoai-media-mcp                  Start MCP stdio server",
      "  gogoai-media-mcp --install-skill  Install bundled Codex skill into $CODEX_HOME/skills/gogoai-media/SKILL.md",
      "  gogoai-media-mcp --version        Print version",
      "  gogoai-media-mcp --help           Print help",
      "",
    ].join("\n"),
  );
  process.exit(0);
}

startStdioServer();
