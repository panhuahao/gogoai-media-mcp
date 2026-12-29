import assert from "node:assert/strict";
import { spawn } from "node:child_process";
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
    const url = new URL(req.url, baseUrl);
    if (req.method === "GET" && url.pathname === "/v1/models") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          data: [
            { id: "gpt-6.3-astra" },
            { id: "gpt-image-2.6" },
            { id: "gpt-image-2.6-exact" },
            { id: "sora-2" },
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
      await readBody(req);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: "vid_123", status: "queued" }));
      return;
    }

    if (req.method === "GET" && url.pathname === "/v1/videos/vid_123") {
      videoPolls += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: "vid_123",
          status: videoPolls >= 1 ? "completed" : "in_progress",
          progress: 100,
        }),
      );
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
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  return { server, baseUrl };
}

class McpClient {
  constructor(env) {
    this.proc = spawn(process.execPath, [BIN], { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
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
const { server, baseUrl } = await startMockServer();
const client = new McpClient({
  OPENAI_API_KEY: "sk-test-mock-key",
  OPENAI_BASE_URL: `${baseUrl}/v1`,
  GOGOAI_OUTPUT_DIR: tmpDir,
});

try {
  // 1. initialize
  const initRes = await client.request("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "smoke-test", version: "1.0.0" },
  });
  assert.equal(initRes.result.serverInfo.name, "gogoai-media-mcp");
  client.notify("notifications/initialized");

  // 2. ping
  const pingRes = await client.request("ping");
  assert.deepEqual(pingRes.result, {});

  // 3. tools/list
  const listRes = await client.request("tools/list");
  const names = listRes.result.tools.map((t) => t.name).sort();
  assert.deepEqual(names, ["edit_image", "generate_image", "generate_video", "get_video_status", "list_models"]);

  // 4. list_models
  const modelsRes = await client.request("tools/call", { name: "list_models", arguments: { category: "all" } });
  const modelsData = JSON.parse(modelsRes.result.content[0].text);
  assert.deepEqual(modelsData.image_models, ["gpt-image-2.6", "gpt-image-2.6-exact"]);
  assert.deepEqual(modelsData.video_models, ["sora-2"]);

  // 5. generate_image (url mode -> local download)
  const imgUrlRes = await client.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "red lighthouse", model: "gpt-image-2.6", filename: "lighthouse" },
  });
  assert.equal(imgUrlRes.result.isError, false);
  const imgUrlData = JSON.parse(imgUrlRes.result.content[0].text);
  assert.equal(imgUrlData.files[0].source, "url");
  assert.equal(fs.readFileSync(imgUrlData.files[0].path).equals(TINY_PNG), true);

  // 6. generate_image (b64 fallback on HTTP 400 response_format error)
  const imgFbRes = await client.request("tools/call", {
    name: "generate_image",
    arguments: { prompt: "fallback test", model: "force-fallback", filename: "fallback" },
  });
  assert.equal(imgFbRes.result.isError, false);
  const imgFbData = JSON.parse(imgFbRes.result.content[0].text);
  assert.equal(imgFbData.files[0].source, "b64_json");
  assert.ok(!imgFbRes.result.content[0].text.includes(TINY_PNG.toString("base64")));
  assert.equal(fs.readFileSync(imgFbData.files[0].path).equals(TINY_PNG), true);

  // 7. edit_image (multipart upload using local file)
  const editRes = await client.request("tools/call", {
    name: "edit_image",
    arguments: {
      prompt: "make it night",
      image_paths: [imgUrlData.files[0].path],
      filename: "edited",
    },
  });
  assert.equal(editRes.result.isError, false);
  const editData = JSON.parse(editRes.result.content[0].text);
  assert.equal(fs.readFileSync(editData.files[0].path).equals(TINY_PNG), true);

  // 8. generate_video (queued) + get_video_status (auto-download /content)
  const vidRes = await client.request("tools/call", {
    name: "generate_video",
    arguments: { prompt: "waves at sunset", model: "sora-2", wait: false },
  });
  assert.equal(vidRes.result.isError, false);
  const vidData = JSON.parse(vidRes.result.content[0].text);
  assert.equal(vidData.video_id, "vid_123");

  const stRes = await client.request("tools/call", {
    name: "get_video_status",
    arguments: { video_id: "vid_123", filename: "sunset" },
  });
  assert.equal(stRes.result.isError, false);
  const stData = JSON.parse(stRes.result.content[0].text);
  assert.equal(stData.status, "completed");
  assert.equal(fs.readFileSync(stData.file.path).equals(TINY_MP4), true);

  console.log("ALL SMOKE TESTS PASSED");
} finally {
  client.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
