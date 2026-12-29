# gogoai-media-mcp

零外部依赖的本地 **MCP（Model Context Protocol）** stdio 服务，适配 **Codex Desktop / Codex CLI / Claude Desktop / Cursor / Cherry Studio** 等桌面客户端，对接 `https://api.gogoai.asia/v1` 或任意 **OpenAI / sub2api 兼容网关**，统一支持 **生图、改图与视频生成**。

## 为什么需要它？

1. **解决 Codex Desktop 内置 `imagegen` 不下载纯 URL 的问题**：官方内置 `imagegen` 强制要求 `b64_json`，遇到只返回 `url` 的高性价比上游会直接报错。本 MCP 由本地自动把 `url`（或 `b64_json`）下载保存到你的硬盘目录。
2. **彻底避免 4MB base64 拖慢后续多轮对话**：调用时默认固定传 `"response_format": "url"`（响应体约 `0.5 KB`），只向模型返回 **本地文件路径 + 图片 URL + 文件大小**，不再把几 MB 的原始 PNG base64 塞进对话上下文。
3. **预留视频生成接口**：内置 `generate_video` 与 `get_video_status`，原生兼容 OpenAI / `sub2api` 的 `/v1/videos`（及 `/v1/videos/generations`）接口与 `/content` 下载；以后网关接入视频模型后无需更换 MCP。
4. **零依赖、即开即用**：纯 Node.js（`>=18`）标准库实现，无任何第三方 npm 包，支持 `npx -y github:panhuahao/gogoai-media-mcp` 直接启动。

---

## 一键让 Codex 自动安装

直接把下面这段话发给 **Codex Desktop**（替换 API Key 与保存路径即可）：

```text
请帮我在本地安装并配置 MCP 服务 github:panhuahao/gogoai-media-mcp：
1. 在我的 Codex 配置文件（Windows 为 %USERPROFILE%\.codex\config.toml，macOS/Linux 为 ~/.codex/config.toml）中添加 [mcp_servers.gogoai-media]；
2. command 使用 "npx"，args 使用 ["-y", "github:panhuahao/gogoai-media-mcp"]；
3. env 配置：
   OPENAI_API_KEY = "sk-你的密钥"
   OPENAI_BASE_URL = "https://api.gogoai.asia/v1"
   GOGOAI_OUTPUT_DIR = "你的本地图片保存目录绝对路径"
   GOGOAI_IMAGE_MODEL = "gpt-image-2.6"
   GOGOAI_IMAGE_RESPONSE_FORMAT = "url"
4. 保留我原有的其他配置不要覆盖，完成后执行 codex mcp list 验证已加载。
```

---

## 手动安装与配置

### 环境要求
- **Node.js `>= 18.0.0`**（Windows / macOS / Linux 均可）

### 方式一：Codex Desktop / Codex CLI（推荐 `npx`）

打开配置文件：
- **Windows**：`%USERPROFILE%\.codex\config.toml`（通常为 `C:\Users\<你的用户名>\.codex\config.toml`）
- **macOS / Linux**：`~/.codex/config.toml`

追加以下配置：

```toml
[mcp_servers.gogoai-media]
command = "npx"
args = ["-y", "github:panhuahao/gogoai-media-mcp"]

[mcp_servers.gogoai-media.env]
OPENAI_API_KEY = "sk-你的密钥"
OPENAI_BASE_URL = "https://api.gogoai.asia/v1"
GOGOAI_OUTPUT_DIR = "C:/Users/你的用户名/Pictures/gogoai-media"
GOGOAI_IMAGE_MODEL = "gpt-image-2.6"
GOGOAI_IMAGE_RESPONSE_FORMAT = "url"
```

> 也可以直接用 CLI 一条命令添加：
> ```bash
> codex mcp add gogoai-media \
>   --env OPENAI_API_KEY="sk-你的密钥" \
>   --env OPENAI_BASE_URL="https://api.gogoai.asia/v1" \
>   --env GOGOAI_IMAGE_MODEL="gpt-image-2.6" \
>   -- npx -y github:panhuahao/gogoai-media-mcp
> ```

保存后，**从系统托盘完全退出并重启 Codex Desktop**。可在终端执行 `codex mcp list` 或在会话中输入 `/mcp` 确认已连接。

### 方式二：本地克隆或全局安装（离线 / 固定版本）

```bash
git clone https://github.com/panhuahao/gogoai-media-mcp.git
# 或 npm install -g github:panhuahao/gogoai-media-mcp
```

克隆后将 `config.toml` 改为：

```toml
[mcp_servers.gogoai-media]
command = "node"
args = ["/绝对路径/gogoai-media-mcp/bin/gogoai-media-mcp.mjs"]
```

### Claude Desktop / Cursor / Cherry Studio 配置示例

```json
{
  "mcpServers": {
    "gogoai-media": {
      "command": "npx",
      "args": ["-y", "github:panhuahao/gogoai-media-mcp"],
      "env": {
        "OPENAI_API_KEY": "sk-你的密钥",
        "OPENAI_BASE_URL": "https://api.gogoai.asia/v1",
        "GOGOAI_OUTPUT_DIR": "/path/to/save/media",
        "GOGOAI_IMAGE_MODEL": "gpt-image-2.6",
        "GOGOAI_IMAGE_RESPONSE_FORMAT": "url"
      }
    }
  }
}
```

---

## 提供的 MCP 工具

| 工具名 | 说明 | 关键参数 |
| --- | --- | --- |
| `generate_image` | 文生图，默认传 `response_format=url`，自动下载到本地 | `prompt`（必填）, `model`, `size`, `n`, `quality`, `background`, `output_format`, `response_format`, `filename`, `output_dir` |
| `edit_image` | 图生图 / 改图（`/v1/images/edits`），支持本地文件或远程 URL | `prompt`（必填）, `image_paths`（必填数组）, `mask_path`, `model`, `size`, `quality`, `n`, `filename`, `output_dir` |
| `generate_video` | 提交视频生成任务（`/v1/videos` 或 `/v1/videos/generations`），支持同步 URL 直下或异步轮询 | `prompt`（必填）, `model`, `seconds`/`duration`, `size`, `aspect_ratio`, `image_path`, `wait`, `poll_interval_seconds`, `max_wait_seconds` |
| `get_video_status` | 查询异步视频任务状态，完成后自动下载 `.mp4`（支持 `/v1/videos/{id}/content`） | `video_id`（必填）, `download`, `filename`, `output_dir` |
| `list_models` | 查询当前网关可用模型，并自动分类为 `image` / `video` / `other` | `category`（`all` / `image` / `video` / `other`） |

---

## 环境变量说明

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `OPENAI_API_KEY`（兼容 `GOGOAI_API_KEY`） | 无（调用工具时必填） | 网关 API Key |
| `OPENAI_BASE_URL`（兼容 `GOGOAI_BASE_URL`） | `https://api.gogoai.asia/v1` | OpenAI / `sub2api` 兼容网关地址 |
| `GOGOAI_OUTPUT_DIR`（兼容 `DOWNLOAD_DIR`） | `~/Pictures/gogoai-media` | 图片与视频默认下载目录（自动创建） |
| `GOGOAI_IMAGE_MODEL` | `gpt-image-2.6` | 默认生图/改图模型 |
| `GOGOAI_IMAGE_RESPONSE_FORMAT` | `url` | `url`（推荐）/ `b64_json` / `auto`；若上游 400 拒绝 `response_format` 会自动去掉重试 |
| `GOGOAI_VIDEO_MODEL` | `sora-2` | 默认视频模型 |
| `GOGOAI_VIDEO_ENDPOINT` | `/videos` | 默认视频提交路径（404/405 时自动回退 `/videos/generations`） |
| `GOGOAI_USER_AGENT` | `OpenAI/Node 4.0` | 请求上游携带的 User-Agent |
| `GOGOAI_TIMEOUT_MS` | `180000` | 单次请求/下载超时（毫秒） |
| `GOGOAI_RETURN_INLINE_IMAGE` | `false` | 是否同时向客户端附带内联图片块（建议保持 `false` 以节省上下文） |
| `GOGOAI_INLINE_MAX_BYTES` | `262144` | 开启内联图片时的最大字节上限（默认 256 KB） |

---

## 常见问题

- **为什么提示调用了内置 `imagegen` 而不是本 MCP？**
  对话中明确说「用 `gogoai-media` 工具生成图片」即可，或在你的 Codex `AGENTS.md` 中加一句：`需要生图或生成视频时优先调用 MCP 工具 gogoai-media 的 generate_image / edit_image / generate_video`。
- **`gpt-image-2.6` 和 `gpt-image-2.6-exact` 怎么选？**
  两者均支持 `response_format: "url"` 纯 URL 返回（响应约 `0.5 KB`）。在 `api.gogoai.asia` 上默认模型设为 `gpt-image-2.6` 即可，需要按指定尺寸/固定价上游时可传 `model: "gpt-image-2.6-exact"`。
- **Windows 下路径怎么写？**
  TOML 中建议用正斜杠（如 `"C:/Users/Alice/Pictures/gogoai-media"`）或单引号字面量，避免反斜杠被转义。
- **以后怎么启用视频生成？**
  网关新增视频模型后，只需在对话中调用 `list_models(category="video")` 确认模型名，再传给 `generate_video`（或修改 `GOGOAI_VIDEO_MODEL`）即可，无需重新安装 MCP。

---

## 本地测试

```bash
npm test
```

使用内置 mock HTTP 服务验证全部 MCP stdio 协议流程（`initialize`、`ping`、`tools/list`、`list_models`、`generate_image` URL 与 base64 回退、`edit_image` multipart 上传、`generate_video` 与 `get_video_status` 自动下载）。

## License

MIT
