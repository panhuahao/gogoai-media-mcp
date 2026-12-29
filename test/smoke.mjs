import assert from "node:assert/strict";
import vm from "node:vm";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.resolve(__dirname, "../bin/gogoai-media-mcp.mjs");

// Minimal valid 1x1 PNG
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);
// Minimal ftyp mp4 header bytes
const TINY_MP4 = Buffer.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
  0x00, 0x00, 0x02, 0x00, 0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31,
]);

let videoPolls = 0;
let lastImageBody = null;
let lastVideoBody = null;
let lastAuthHeader = null;

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

async function startMockServer() {
  let baseUrl = "";
  const server = http.createServer(async (req, res) => {
    lastAuthHeader = req.headers.authorization || null;
    const url = new URL(req.url, baseUrl);
    if (req.method === "GET" && url.pathname === "/v1/models") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          data: [
            { id: "gpt-6.3-astra" },
            { id: "gpt-image-2.5-sunburst" },
            { id: "gpt-image-2.6" },
            { id: "flux-pro" },
            { id: "gemini-2.5-flash-image" },
            { id: "doubao-seedream-3" },
            { id: "sora-2" },
            { id: "kling-v2" },
            { id: "veo-3" },
            { id: "wan-2.1" },
            { id: "grok-imagine-video" },
          ],
        }),
      );
      return;
    }

    if (req.method === "GET" && url.pathname === "/assets/test.png") {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(TINY_PNG);
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/images/generations") {
      const body = JSON.parse((await readBody(req)).toString("utf8"));
      lastImageBody = body;
      if (body.model === "force-output-fallback" && body.output_format) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Unknown parameter: output_format" } }));
        return;
      }
      if (body.model === "force-fallback" && body.response_format === "url") {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Unknown parameter: response_format" } }));
        return;
      }
      if (body.response_format === "b64_json" || body.model === "force-fallback") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            data: [{ b64_json: TINY_PNG.toString("base64"), revised_prompt: "mock b64" }],
          }),
        );
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          data: [{ url: `${baseUrl}/assets/test.png`, revised_prompt: "mock url" }],
        }),
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
      const body = JSON.parse((await readBody(req)).toString("utf8"));
      const useDataUrl = String(body.model || "").includes("nano-banana");
      const content = useDataUrl
        ? `Here is your image:\n![img](data:image/png;base64,${TINY_PNG.toString("base64")})`
        : `Done!\n![img](${baseUrl}/assets/test.png)`;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }));
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/images/edits") {
      await readBody(req);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          data: [{ url: `${baseUrl}/assets/test.png`, revised_prompt: "mock edit" }],
        }),
      );
      return;
    }

    if (req.method === "POST" && url.pathname === "/v1/videos") {
      lastVideoBody = JSON.parse((await readBody(req)).toString("utf8"));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "vid_123", status: "queued" }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/v1/videos/vid_123") {
      videoPolls += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "vid_123", status: videoPolls >= 1 ? "completed" : "in_progress", progress: 100 }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/v1/videos/vid_123/content") {
      res.writeHead(200, { "Content-Type": "video/mp4" });
      res.end(TINY_MP4);
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: `Unhandled ${req.method} ${url.pathname}` } }));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { server, baseUrl };
}

class McpClient {
  constructor(env) {
    const cleanEnv = { ...process.env };
    delete cleanEnv.OPENAI_API_KEY;
    delete cleanEnv.GOGOAI_API_KEY;
    delete cleanEnv.OPENAI_BASE_URL;
    delete cleanEnv.GOGOAI_BASE_URL;
    this.proc = spawn(process.execPath, [BIN], { env: { ...cleanEnv, ...env }, stdio: ["pipe", "pipe", "pipe"] });
    this.pending = new Map();
    this.nextId = 1;
    const rl = readline.createInterface({ input: this.proc.stdout, crlfDelay: Infinity });
    rl.on("line", (line) => {
      const msg = JSON.parse(line);
      const p = this.pending.get(msg.id);
      if (p) {
        this.pending.delete(msg.id);
        p.resolve(msg);
      }
    });
    this.proc.stderr.on("data", (d) => process.stderr.write(`[mcp-stderr] ${d}`));
  }

  request(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout waiting for ${method}`));
      }, 10_000);
      this.pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
      });
      this.proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  notify(method, params = {}) {
    this.proc.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`);
  }

  close() {
    this.proc.stdin.end();
    this.proc.kill();
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gogoai-mcp-smoke-"));
const codexHome1 = fs.mkdtempSync(path.join(os.tmpdir(), "gogoai-codex-toml-"));
const codexHome2 = fs.mkdtempSync(path.join(os.tmpdir(), "gogoai-codex-auth-"));
const { server, baseUrl } = await startMockServer();

// Test 1: Zero env API key — read experimental_bearer_token & base_url from config.toml
fs.writeFileSync(
  path.join(codexHome1, "config.toml"),
  [
    'model_provider = "gogoai" # active provider',
    "",
    "[model_providers.gogoai]",
    'name = "GogoAI"',
    `base_url = "${baseUrl}/v1"`,
    'experimental_bearer_token = "sk-from-config-toml"',
    'wire_api = "responses"',
    "",
  ].join("\n"),
);

const client1 = new McpClient({
  CODEX_HOME: codexHome1,
  GOGOAI_OUTPUT_DIR: tmpDir,
});

// Test 2: Fallback to auth.json when config.toml has no inline token
fs.writeFileSync(
  path.join(codexHome2, "config.toml"),
  ['model_provider = "gogoai"', "", "[model_providers.gogoai]", `base_url = "${baseUrl}/v1"`].join("\n"),
);
fs.writeFileSync(
  path.join(codexHome2, "auth.json"),
  JSON.stringify({ OPENAI_API_KEY: "sk-from-auth-json" }),
);

const client2 = new McpClient({
  CODEX_HOME: codexHome2,
  GOGOAI_OUTPUT_DIR: tmpDir,
});

try {
  // Handshake
  const initRes = await client1.request("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "smoke-test", version: "1.3.0" },
  });
  assert.equal(initRes.result.serverInfo.name, "gogoai-media-mcp");
  assert.equal(initRes.result.serverInfo.version, "1.3.0");
  assert.equal(typeof initRes.result.capabilities.resources, "object");
  client1.notify("notifications/initialized");

  // MCP Apps tools/list metadata & app-only read_media_data_url tool
  const toolsListRes = await client1.request("tools/list", {});
  const genTool = toolsListRes.result.tools.find((t) => t.name === "generate_image");
  const editTool = toolsListRes.result.tools.find((t) => t.name === "edit_image");
  const readTool = toolsListRes.result.tools.find((t) => t.name === "read_media_data_url");
  assert.equal(genTool._meta.ui.resourceUri, "ui://gogoai-media/viewer.html");
  assert.equal(editTool._meta.ui.resourceUri, "ui://gogoai-media/viewer.html");
  assert.deepEqual(readTool._meta.ui.visibility, ["app"]);

  // MCP Apps resources/list & resources/read
  const resList = await client1.request("resources/list", {});
  assert.equal(resList.result.resources[0].uri, "ui://gogoai-media/viewer.html");
  assert.equal(resList.result.resources[0].mimeType, "text/html;profile=mcp-app");
  const resRead = await client1.request("resources/read", { uri: "ui://gogoai-media/viewer.html" });
  const viewerItem = resRead.result.contents[0];
  assert.equal(viewerItem.mimeType, "text/html;profile=mcp-app");
  assert.ok(viewerItem.text.includes("ui/initialize"));
  assert.ok(viewerItem.text.includes("read_media_data_url"));
  assert.ok(viewerItem.text.includes("ui/message"));
  assert.ok(viewerItem.text.includes("移除背景"));
  assert.ok(viewerItem.text.includes("标注"));
  assert.ok(viewerItem.text.includes("添加评论"));
  assert.ok(!viewerItem.text.includes("下载高清图"));
  const scriptMatch = viewerItem.text.match(/<script>([\s\S]*)<\/script>/);
  assert.ok(scriptMatch, "viewer HTML must contain an inline <script> tag");
  new vm.Script(scriptMatch[1], { filename: "viewer-inline.js" });

  // Default list_models expanded classification
  const modelsRes = await client1.request("tools/call", { name: "list_models", arguments: { category: "all" } });
  const modelsData = JSON.parse(modelsRes.result.content[0].text);
  assert.equal(modelsData.auth_source, "codex:config.toml");
  assert.equal(modelsData.default_image_model, "gpt-image-2.6-flare");
  assert.equal(modelsData.default_edit_image_model, "gpt-image-2.5-sunburst");
  assert.equal(modelsData.default_image_output_format, "png");
  assert.equal(lastAuthHeader, "Bearer sk-from-config-toml");
  assert.deepEqual(modelsData.image_models, [
    "doubao-seedream-3",
    "flux-pro",
    "gemini-2.5-flash-image",
    "gpt-image-2.5-sunburst",
    "gpt-image-2.6",
  ]);
  assert.deepEqual(modelsData.video_models, [
    "grok-imagine-video",
    "kling-v2",
    "sora-2",
    "veo-3",
    "wan-2.1",
  ]);

  // Default image model + extra_body forwarding
  const imgUrlRes = await client1.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "red lighthouse", filename: "sunburst", extra_body: { seed: 42 } },
  });
  assert.equal(imgUrlRes.result.isError, false);
  const imgUrlData = JSON.parse(imgUrlRes.result.content[0].text);
  assert.equal(imgUrlData.model, "gpt-image-2.6-flare");
  assert.equal(imgUrlData.output_format_sent, "png");
  assert.equal(lastImageBody.output_format, "png");
  assert.equal(imgUrlData.auth_source, "codex:config.toml");
  assert.equal(imgUrlData.files[0].source, "url");
  assert.equal("url" in imgUrlData.files[0], false);
  assert.equal(imgUrlRes.result.structuredContent.files[0].path, imgUrlData.files[0].path);
  assert.ok(imgUrlData.view_hint);
  assert.equal(lastImageBody.seed, 42);
  assert.equal(fs.readFileSync(imgUrlData.files[0].path).equals(TINY_PNG), true);

  // App-only read_media_data_url succeeds for generated file & rejects outside path
  const readOkRes = await client1.request("tools/call", {
    name: "read_media_data_url",
    arguments: { path: imgUrlData.files[0].path },
  });
  assert.equal(readOkRes.result.isError, false);
  assert.equal(
    readOkRes.result.structuredContent.data_url,
    `data:image/png;base64,${TINY_PNG.toString("base64")}`,
  );
  const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), "gogoai-outside-"));
  const outsidePng = path.join(outsideDir, "secret.png");
  fs.writeFileSync(outsidePng, TINY_PNG);
  try {
    const readDenyRes = await client1.request("tools/call", {
      name: "read_media_data_url",
      arguments: { path: outsidePng },
    });
    assert.equal(readDenyRes.result.isError, true);
    assert.ok(readDenyRes.result.content[0].text.includes("Access denied"));
  } finally {
    fs.rmSync(outsideDir, { recursive: true, force: true });
  }

  // output_format pass-through & HTTP 400 output_format fallback retry
  const imgFmtRes = await client1.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "fmt test", model: "gpt-image-2.5-sunburst", output_format: "webp", filename: "fmt-ok" },
  });
  assert.equal(imgFmtRes.result.isError, false);
  const imgFmtData = JSON.parse(imgFmtRes.result.content[0].text);
  assert.equal(imgFmtData.output_format_sent, "webp");
  assert.equal(lastImageBody.output_format, "webp");

  const imgFmtFbRes = await client1.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "fmt fb", model: "force-output-fallback", output_format: "webp", filename: "fmt-fb" },
  });
  assert.equal(imgFmtFbRes.result.isError, false);
  const imgFmtFbData = JSON.parse(imgFmtFbRes.result.content[0].text);
  assert.equal(imgFmtFbData.output_format_sent, null);

  // b64 fallback on HTTP 400 response_format error
  const imgFbRes = await client1.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "fallback test", model: "force-fallback", filename: "fallback" },
  });
  assert.equal(imgFbRes.result.isError, false);
  const imgFbData = JSON.parse(imgFbRes.result.content[0].text);
  assert.equal(imgFbData.files[0].source, "b64_json");
  assert.ok(!imgFbRes.result.content[0].text.includes(TINY_PNG.toString("base64")));

  // Auto chat mode for gemini-2.5-flash-image (markdown URL)
  const geminiRes = await client1.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "cyberpunk cat", model: "gemini-2.5-flash-image", filename: "gemini" },
  });
  assert.equal(geminiRes.result.isError, false);
  const geminiData = JSON.parse(geminiRes.result.content[0].text);
  assert.equal(geminiData.api_mode_used, "chat");
  assert.equal(geminiData.files[0].source, "url");
  assert.equal(fs.readFileSync(geminiData.files[0].path).equals(TINY_PNG), true);

  // Auto chat mode for nano-banana (data URI base64)
  const bananaRes = await client1.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "banana icon", model: "nano-banana-pro", filename: "banana" },
  });
  assert.equal(bananaRes.result.isError, false);
  const bananaData = JSON.parse(bananaRes.result.content[0].text);
  assert.equal(bananaData.api_mode_used, "chat");
  assert.equal(bananaData.files[0].source, "b64_json");
  assert.equal(fs.readFileSync(bananaData.files[0].path).equals(TINY_PNG), true);

  // edit_image
  const editRes = await client1.request("tools/call", {
    name: "edit_image",
    arguments: { prompt: "make it night", image_paths: [imgUrlData.files[0].path], filename: "edited" },
  });
  assert.equal(editRes.result.isError, false);
  const editData = JSON.parse(editRes.result.content[0].text);
  assert.equal(editData.model, "gpt-image-2.5-sunburst");
  assert.equal(editData.output_format_sent, "png");
  assert.equal("url" in editData.files[0], false);
  assert.equal(editRes.result.structuredContent.files[0].path, editData.files[0].path);
  assert.ok(editData.view_hint);
  assert.equal(fs.readFileSync(editData.files[0].path).equals(TINY_PNG), true);

  // generate_video with extra_body + get_video_status
  const vidRes = await client1.request("tools/call", {
    name: "generate_video",
    arguments: { prompt: "waves at sunset", model: "kling-v2", wait: false, extra_body: { fps: 24 } },
  });
  assert.equal(vidRes.result.isError, false);
  const vidData = JSON.parse(vidRes.result.content[0].text);
  assert.equal(vidData.video_id, "vid_123");
  assert.equal(lastVideoBody.fps, 24);

  const stRes = await client1.request("tools/call", {
    name: "get_video_status",
    arguments: { video_id: "vid_123", filename: "sunset" },
  });
  assert.equal(stRes.result.isError, false);
  const stData = JSON.parse(stRes.result.content[0].text);
  assert.equal(stData.status, "completed");
  assert.equal(fs.readFileSync(stData.file.path).equals(TINY_MP4), true);

  // Test 2: auth.json fallback
  await client2.request("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "smoke-test-auth", version: "1.1.0" },
  });
  client2.notify("notifications/initialized");
  const authRes = await client2.request("tools/call", { name: "list_models", arguments: { category: "image" } });
  const authData = JSON.parse(authRes.result.content[0].text);
  assert.equal(authData.auth_source, "codex:auth.json");
  assert.equal(lastAuthHeader, "Bearer sk-from-auth-json");

  // Test 3: --install-skill CLI installs bundled SKILL.md into CODEX_HOME
  const skillHome = fs.mkdtempSync(path.join(os.tmpdir(), "gogoai-skill-"));
  try {
    const installRes = spawnSync(
      process.execPath,
      [path.resolve("bin/gogoai-media-mcp.mjs"), "--install-skill"],
      { env: { ...process.env, CODEX_HOME: skillHome }, encoding: "utf8" },
    );
    assert.equal(installRes.status, 0, installRes.stderr);
    const installedSkillPath = path.join(skillHome, "skills", "gogoai-media", "SKILL.md");
    assert.equal(fs.existsSync(installedSkillPath), true);
    const skillText = fs.readFileSync(installedSkillPath, "utf8");
    assert.ok(skillText.includes("name: gogoai-media"));
    assert.ok(skillText.includes("generate_image"));
    assert.ok(skillText.includes("gpt-image-2.6-flare"));
    assert.ok(skillText.includes("gpt-image-2.5-sunburst"));
    assert.ok(skillText.includes('Default `output_format`: `"png"`'));
    assert.ok(skillText.includes('Keep `output_format: "png"`'));
    assert.ok(!skillText.includes('Default `output_format`: `"webp"`'));
    assert.ok(!skillText.includes('Keep `output_format: "webp"`'));
    assert.ok(skillText.includes("![Image]("));
    assert.ok(skillText.includes("下载高清图"));
    assert.ok(skillText.includes("Strictly forbidden"));
  } finally {
    fs.rmSync(skillHome, { recursive: true, force: true });
  }

  console.log("ALL V1.3.0 SMOKE TESTS PASSED");
} finally {
  client1.close();
  client2.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.rmSync(codexHome1, { recursive: true, force: true });
  fs.rmSync(codexHome2, { recursive: true, force: true });
}
