# gogoai-media-mcp

零外部依赖的本地 **MCP（Model Context Protocol）** stdio 服务，适配 **Codex Desktop / Codex CLI / Claude Desktop / Cursor / Cherry Studio** 等桌面客户端，对接 `https://api.gogoai.asia/v1` 或任意 **OpenAI / sub2api 兼容网关**，统一支持 **生图、改图与视频生成**。

## v1.2.0 核心亮点

1. **免重复填写 API Key 与 Base URL**：自动读取 Codex 的 `config.toml`（`experimental_bearer_token` / `api_key` / `http_headers.Authorization` / `env_key` / `base_url`）和 `auth.json`（`OPENAI_API_KEY`），装进 Codex 时**不用再填一遍 Key**。
2. **默认模型 `gpt-image-2.5-sunburst`，并兼容更广泛的图像/视频模型**：
   - 图像模型：支持 `/v1/images/generations`（`gpt-image-*`、Flux、Imagen、Seedream、Grok Imagine、Ideogram、Recraft、Qwen-Image、CogView 等）与 `/v1/chat/completions` 自动识别（`gemini-*-image*`、`nano-banana*` 等），并支持 `extra_body` 透传厂商扩展参数。
   - 视频模型：内置 `generate_video` 与 `get_video_status`，原生兼容 `/v1/videos`（及 `/v1/videos/generations`）与 `/content` 下载（Sora、Veo、Kling、Wan、Seedance、Hailuo、Luma、Runway、Vidu、Grok Video 等）。
3. **解决 Codex Desktop 内置 `imagegen` 不下载纯 URL、以及 4MB base64 拖慢对话的问题**：默认固定传 `"response_format": "url"`（响应约 `0.5 KB`），本地自动下载落盘，只向模型返回 **本地文件路径 + URL + 文件大小**。
4. **零依赖、更稳的超时与体积控制**：纯 Node.js（`>=18`）标准库实现；默认超时提升至 **`300s`**（避免大图改图超时），支持可选 `GOGOAI_IMAGE_OUTPUT_FORMAT = "webp"` / `"jpeg"`（上游不支持时自动去掉重试），返回结果自带 `view_hint` 减少无谓读入 4MB 原图。

---

## 一键让 Codex 自动安装（无需再填 API Key）

直接把下面这段话发给 **Codex Desktop**（只需替换本地图片保存目录）：

```text
请帮我在本地安装并配置 MCP 服务 github:panhuahao/gogoai-media-mcp：
1. 在我的 Codex 配置文件（Windows 为 %USERPROFILE%\.codex\config.toml，macOS/Linux 为 ~/.codex/config.toml）中添加 [mcp_servers.gogoai-media]；
2. command 使用 "npx"，args 使用 ["-y", "github:panhuahao/gogoai-media-mcp"]；
3. env 只需要配置 GOGOAI_OUTPUT_DIR = "C:/Users/你的用户名/Pictures/gogoai-media"（API Key 和 base_url 会自动复用我 config.toml / auth.json 里已有的配置，默认生图模型已为 gpt-image-2.5-sunburst）；
4. 保留我原有的其他配置不要覆盖，完成后执行 codex mcp list 验证已加载。
```

---

## 手动安装与配置

### 环境要求
- **Node.js `>= 18.0.0`**（Windows / macOS / Linux 均可）

### Codex Desktop / Codex CLI（推荐 `npx`，免填 Key）

打开配置文件：
- **Windows**：`%USERPROFILE%\.codex\config.toml`（通常为 `C:\Users\<你的用户名>\.codex\config.toml`）
- **macOS / Linux**：`~/.codex/config.toml`

追加以下配置即可（会自动读取你现有的 `model_provider` 与 Key）：

```toml
[mcp_servers.gogoai-media]
command = "npx"
args = ["-y", "github:panhuahao/gogoai-media-mcp"]

[mcp_servers.gogoai-media.env]
GOGOAI_OUTPUT_DIR = "C:/Users/你的用户名/Pictures/gogoai-media"
```

> 凭证读取优先级（从高到低）：
> 1. 环境变量 `OPENAI_API_KEY` / `GOGOAI_API_KEY`（与 `OPENAI_BASE_URL` / `GOGOAI_BASE_URL`）
> 2. `~/.codex/config.toml` 当前 `model_provider` 下的 `experimental_bearer_token` / `api_key` / `openai_api_key` / `token` / `http_headers.Authorization` / `env_key` 与 `base_url`（若当前 provider 未配置 Key，会继续检查其他 provider）
> 3. `~/.codex/auth.json` 中的 `OPENAI_API_KEY` / `api_key` / `GOGOAI_API_KEY`

保存后，**从系统托盘完全退出并重启 Codex Desktop**。可在终端执行 `codex mcp list` 或在会话中输入 `/mcp` 确认已连接。

### Claude Desktop / Cursor / Cherry Studio 配置示例

非 Codex 客户端没有 `~/.codex/config.toml`，需要显式传入 `OPENAI_API_KEY` 与 `OPENAI_BASE_URL`：

```json
{
  "mcpServers": {
    "gogoai-media": {
      "command": "npx",
      "args": ["-y", "github:panhuahao/gogoai-media-mcp"],
      "env": {
        "OPENAI_API_KEY": "sk-你的密钥",
        "OPENAI_BASE_URL": "https://api.gogoai.asia/v1",
        "GOGOAI_OUTPUT_DIR": "/path/to/save/media"
      }
    }
  }
}
```

---

## 多模型兼容说明

- **默认模型**：`gpt-image-2.5-sunburst`
- **图像模型（`/v1/images/generations`）**：`gpt-image-2.5-sunburst`、`gpt-image-2.5`、`gpt-image-2.5-flare`、`gpt-image-2.6`、`gpt-image-2.6-exact`、`gpt-image-2.6-flare`、`gpt-image-2.6-sunburst`、`gpt-image-2`、`flux-*`、`imagen-*`、`doubao-seedream-*`、`grok-imagine*`、`midjourney`、`ideogram`、`recraft`、`qwen-image`、`cogview` 等。
- **Chat 封装图像模型（`api_mode="auto"` 自动走 `/v1/chat/completions`）**：`gemini-*-image*`、`nano-banana*`（自动解析 Markdown URL 或 `data:image/...;base64,...` 并下载到本地）。其他走 chat 协议的模型可显式传 `api_mode: "chat"`。
- **视频模型（`/v1/videos` 或 `/v1/videos/generations`）**：`sora-*`、`veo-*`、`kling-*`、`wan-*`、`seedance-*`、`hailuo-*`、`luma-*`、`runway-*`、`vidu-*`、`grok-imagine-video*` 等。
- **扩展参数**：`generate_image` 和 `generate_video` 均支持 `extra_body` 透传厂商专属字段（如 `seed`、`steps`、`negative_prompt`、`fps`、`camera_control`、`generate_audio`、`end_image_url` 等）。

---

## 提供的 MCP 工具

| 工具名 | 说明 | 关键参数 |
| --- | --- | --- |
| `generate_image` | 文生图，默认 `gpt-image-2.5-sunburst` + `response_format=url`，自动下载到本地 | `prompt`（必填）, `model`, `api_mode`, `size`, `aspect_ratio`, `style`, `n`, `quality`, `background`, `output_format`, `response_format`, `extra_body`, `filename`, `output_dir` |
| `edit_image` | 图生图 / 改图（`/v1/images/edits`），支持本地文件或远程 URL | `prompt`（必填）, `image_paths`（必填数组）, `mask_path`, `model`, `size`, `quality`, `n`, `filename`, `output_dir` |
| `generate_video` | 提交视频生成任务（`/v1/videos` 或 `/v1/videos/generations`），支持同步 URL 直下或异步轮询 | `prompt`（必填）, `model`, `seconds`/`duration`, `size`, `aspect_ratio`, `image_path`, `extra_body`, `wait`, `poll_interval_seconds`, `max_wait_seconds` |
| `get_video_status` | 查询异步视频任务状态，完成后自动下载 `.mp4`（含 `/v1/videos/{id}/content`） | `video_id`（必填）, `download`, `filename`, `output_dir` |
| `list_models` | 查询当前网关可用模型，并自动分类为 `image` / `video` / `other` | `category`（`all` / `image` / `video` / `other`） |

---

## 环境变量说明（全部可选）

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `OPENAI_API_KEY`（兼容 `GOGOAI_API_KEY`） | 自动从 Codex 读取 | 覆盖 API Key |
| `OPENAI_BASE_URL`（兼容 `GOGOAI_BASE_URL`） | 自动读取，兜底 `https://api.gogoai.asia/v1` | 覆盖网关地址 |
| `CODEX_HOME` | `~/.codex` | 自定义 Codex 配置目录 |
| `GOGOAI_CODEX_CONFIG_PATH` | `<CODEX_HOME>/config.toml` | 显式指定 `config.toml` 路径 |
| `GOGOAI_OUTPUT_DIR`（兼容 `DOWNLOAD_DIR`） | `~/Pictures/gogoai-media` | 图片与视频默认下载目录 |
| `GOGOAI_IMAGE_MODEL` | `gpt-image-2.5-sunburst` | 默认生图/改图模型 |
| `GOGOAI_IMAGE_RESPONSE_FORMAT` | `url` | `url`（推荐）/ `b64_json` / `auto`；上游 400 拒绝时自动去掉重试 |
| `GOGOAI_IMAGE_OUTPUT_FORMAT` | 空 | 可选 `png` / `webp` / `jpeg`（`webp`/`jpeg` 可显著减小文件体积；上游不支持时自动回退） |
| `GOGOAI_VIDEO_MODEL` | `sora-2` | 默认视频模型 |
| `GOGOAI_VIDEO_ENDPOINT` | `/videos` | 默认视频提交路径（404/405 自动回退 `/videos/generations`） |
| `GOGOAI_USER_AGENT` | `OpenAI/Node 4.0` | 请求上游携带的 User-Agent |
| `GOGOAI_TIMEOUT_MS` | `300000` | 单次请求/下载超时（毫秒，默认 5 分钟） |
| `GOGOAI_RETURN_INLINE_IMAGE` | `false` | 是否同时附带内联图片块（建议保持 `false` 节省上下文） |
| `GOGOAI_INLINE_MAX_BYTES` | `262144` | 开启内联图片时的最大字节上限 |

---

## 常见问题

- **在 Codex 里怎么避免仍调用内置 `imagegen`？**
  在对话里明确说「用 `gogoai-media` 生图」，或在 `~/.codex/AGENTS.md` 加一句：`需要生图、改图或生成视频时，优先调用 MCP 工具 gogoai-media。`
- **以后怎么启用视频生成？**
  网关新增视频模型后，先调用 `list_models(category="video")` 确认模型名，再传给 `generate_video` 即可，无需重装 MCP。
- **Windows 下路径怎么写？**
  TOML 中建议使用正斜杠（如 `"C:/Users/Alice/Pictures/gogoai-media"`），避免反斜杠转义问题。

## 本地测试

```bash
npm test
```

## License

MIT
