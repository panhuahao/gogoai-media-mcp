# gogoai-media-mcp

零外部依赖的本地 **MCP（Model Context Protocol）** stdio 服务，适配 **Codex Desktop / Codex CLI / Claude Desktop / Cursor / Cherry Studio** 等桌面客户端，对接 `https://api.gogoai.asia/v1` 或任意 **OpenAI / sub2api 兼容网关**，统一支持 **生图、改图与视频生成**。

## v1.3.0 核心亮点

1. **内置配套 Codex Skill（`skills/gogoai-media/SKILL.md`）+ `--install-skill` 一键安装**：强制将生图/改图/视频路由到 `gogoai-media` MCP 默认生图使用 `gpt-image-2.6-flare`、修图/改图使用 `gpt-image-2.5-sunburst`（用户指定模型时优先使用指定模型）+ `png`，防止 Codex Desktop 误调内置 `imagegen`（强制走更慢的 `gpt-image-2` 并把 4MB+ 裸 PNG 塞满上下文拖慢后续对话）。
2. **免重复填写 API Key 与 Base URL**：自动读取 Codex 的 `config.toml`（`experimental_bearer_token` / `api_key` / `http_headers.Authorization` / `env_key` / `base_url`）和 `auth.json`（`OPENAI_API_KEY`），装进 Codex 时**不用再填一遍 Key**。
3. **分场景默认模型（生图 `gpt-image-2.6-flare` / 修图 `gpt-image-2.5-sunburst`），用户可随时指定其他模型**：
   - 图像模型：支持 `/v1/images/generations`（`gpt-image-*`、Flux、Imagen、Seedream、Grok Imagine、Ideogram、Recraft、Qwen-Image、CogView 等）与 `/v1/chat/completions` 自动识别（`gemini-*-image*`、`nano-banana*` 等），并支持 `extra_body` 透传厂商扩展参数。
   - 视频模型：内置 `generate_video` 与 `get_video_status`，原生兼容 `/v1/videos`（及 `/v1/videos/generations`）与 `/content` 下载（Sora、Veo、Kling、Wan、Seedance、Hailuo、Luma、Runway、Vidu、Grok Video 等）。
4. **解决 Codex Desktop 内置 `imagegen` 不下载纯 URL、以及 4MB base64 拖慢对话的问题**：默认固定传 `"response_format": "url"`（响应约 `0.5 KB`），本地自动下载落盘，只向模型返回 **本地文件路径 + URL + 文件大小**。
5. **清爽大图预览、无“下载高清图”干扰**：默认隐藏临时远程下载链接（`GOGOAI_INCLUDE_REMOTE_URL=false`），配套 Skill 强制独立段落渲染本地大图预览，不再输出冗余的“下载高清图”链接。
6. **内置零依赖 MCP Apps 交互大图卡片（`ui://gogoai-media/viewer.html`）**：在支持 MCP Apps 的客户端（如 Codex Desktop 开启 `[features] enable_mcp_apps = true`）中，直接在对话流内渲染类 `imagegen` 全宽大图卡片，自带 **放大查看 / 画笔与框选标注 / 坐标打点评论并发送修改 / 一键移除背景**，且图片数据通过 `read_media_data_url` 按需读取，**不进模型上下文、不撑大 `session.jsonl`**。
7. **零依赖、更稳的超时与体积控制**：纯 Node.js（`>=18`）标准库实现；默认超时 **`300s`**（避免大图改图超时），默认 `GOGOAI_IMAGE_OUTPUT_FORMAT = "png"`（也可设为 `"webp"` / `"jpeg"` / `"auto"`，上游不支持时自动去掉重试）。

---

## 一键让 Codex 自动安装（MCP + Skill，免填 API Key）

直接把下面这段话发给 **Codex Desktop**（只需替换本地图片保存目录）：

```text
请帮我在本地安装/升级并配置 github:panhuahao/gogoai-media-mcp（MCP 服务 + 配套 Skill）：
1. 全局安装最新版本：执行 npm i -g github:panhuahao/gogoai-media-mcp（这样启动更快，无需每次 npx 冷启动/命中旧缓存）；
2. 安装配套 Codex Skill：执行 gogoai-media-mcp --install-skill；
3. 在我的 Codex 配置文件（Windows 为 %USERPROFILE%\.codex\config.toml，macOS/Linux 为 ~/.codex/config.toml）中添加或更新 [mcp_servers.gogoai-media]：
   - command = "gogoai-media-mcp"（如果全局命令不在 PATH，可退回 command = "npx", args = ["-y", "github:panhuahao/gogoai-media-mcp"]）
   - [mcp_servers.gogoai-media.env] 配置：
     GOGOAI_OUTPUT_DIR = "C:/Users/你的用户名/Pictures/gogoai-media"
     GOGOAI_IMAGE_OUTPUT_FORMAT = "png"
   （API Key 和 base_url 会自动复用我 config.toml / auth.json 里已有的配置，默认生图为 gpt-image-2.6-flare，默认修图/改图为 gpt-image-2.5-sunburst，默认输出格式为 png，用户也可按需指定模型或格式）；
4. 保留我原有的其他配置不要覆盖，完成后执行 codex mcp list 与 gogoai-media-mcp --version 验证。
```

---

## 安装配套 Codex Skill（强烈推荐，防止误调内置 `imagegen`）

如果你已经装好了 MCP，只需要一条命令就能安装配套 Skill：

```bash
# 全局安装后（推荐）
gogoai-media-mcp --install-skill

# 或直接通过 npx 一键安装
npx -y github:panhuahao/gogoai-media-mcp --install-skill
```

该命令会自动将内置的 `skills/gogoai-media/SKILL.md` 复制到：
- **Windows**：`%USERPROFILE%\.codex\skills\gogoai-media\SKILL.md`
- **macOS / Linux**：`~/.codex/skills/gogoai-media/SKILL.md`（若设置了 `CODEX_HOME`，则安装到 `$CODEX_HOME/skills/gogoai-media/SKILL.md`）

Skill 生效内容：
- 所有生图 / 改图 / 视频请求强制走 `gogoai-media` MCP，**禁止**调用内置 `imagegen`
- 生图默认 `gpt-image-2.6-flare`、修图/改图默认 `gpt-image-2.5-sunburst`（用户指定时按指定模型调用）+ 默认 `output_format: "png"`（也可按需指定 `webp` / `jpeg`）
- 正常生图不再多跑一轮 `list_models`，也不默认无谓调用 `view_image` 塞入大图
- 独立段落输出本地大图预览（不嵌套列表以免缩略图变小），严禁输出“下载高清图”及远程下载链接

安装完成后，**从系统托盘完全退出并重启 Codex Desktop**（或重启 Codex CLI）即可加载。

---

## 手动安装与配置

### 环境要求
- **Node.js `>= 18.0.0`**（Windows / macOS / Linux 均可）

### Codex Desktop / Codex CLI（推荐全局安装，免填 Key）

```bash
npm i -g github:panhuahao/gogoai-media-mcp
gogoai-media-mcp --install-skill
```

打开配置文件：
- **Windows**：`%USERPROFILE%\.codex\config.toml`（通常为 `C:\Users\<你的用户名>\.codex\config.toml`）
- **macOS / Linux**：`~/.codex/config.toml`

追加以下配置即可（会自动读取你现有的 `model_provider` 与 Key）：

```toml
[features]
enable_mcp_apps = true

[mcp_servers.gogoai-media]
command = "gogoai-media-mcp"

[mcp_servers.gogoai-media.env]
GOGOAI_OUTPUT_DIR = "C:/Users/你的用户名/Pictures/gogoai-media"
GOGOAI_IMAGE_OUTPUT_FORMAT = "png"
```

> 提示：`[features] enable_mcp_apps = true` 用于在 Codex Desktop 中启用内置 MCP Apps 交互大图卡片（放大、框选/画笔标注、打点评论、一键移除背景）。

> 备选快速方式（免全局安装）：将上面的 `command = "gogoai-media-mcp"` 改为：
> ```toml
> command = "npx"
> args = ["-y", "github:panhuahao/gogoai-media-mcp"]
> ```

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
        "GOGOAI_OUTPUT_DIR": "/path/to/save/media",
        "GOGOAI_IMAGE_OUTPUT_FORMAT": "png"
      }
    }
  }
}
```

---

## 多模型兼容说明

- **默认模型**：生图（`generate_image`）默认 `gpt-image-2.6-flare`，修图/改图（`edit_image`）默认 `gpt-image-2.5-sunburst`；用户指定 `model` 时优先使用指定模型
- **图像模型（`/v1/images/generations`）**：`gpt-image-2.5-sunburst`、`gpt-image-2.5`、`gpt-image-2.5-flare`、`gpt-image-2.6`、`gpt-image-2.6-exact`、`gpt-image-2.6-flare`、`gpt-image-2.6-sunburst`、`gpt-image-2`、`flux-*`、`imagen-*`、`doubao-seedream-*`、`grok-imagine*`、`midjourney`、`ideogram`、`recraft`、`qwen-image`、`cogview` 等。
- **Chat 封装图像模型（`api_mode="auto"` 自动走 `/v1/chat/completions`）**：`gemini-*-image*`、`nano-banana*`（自动解析 Markdown URL 或 `data:image/...;base64,...` 并下载到本地）。其他走 chat 协议的模型可显式传 `api_mode: "chat"`。
- **视频模型（`/v1/videos` 或 `/v1/videos/generations`）**：`sora-*`、`veo-*`、`kling-*`、`wan-*`、`seedance-*`、`hailuo-*`、`luma-*`、`runway-*`、`vidu-*`、`grok-imagine-video*` 等。
- **扩展参数**：`generate_image` 和 `generate_video` 均支持 `extra_body` 透传厂商专属字段（如 `seed`、`steps`、`negative_prompt`、`fps`、`camera_control`、`generate_audio`、`end_image_url` 等）。

---

## 提供的 MCP 工具

| 工具名 | 说明 | 关键参数 |
| --- | --- | --- |
| `generate_image` | 文生图，默认 `gpt-image-2.6-flare`（可指定）+ `response_format=url`，自动下载到本地 | `prompt`（必填）, `model`, `api_mode`, `size`, `aspect_ratio`, `style`, `n`, `quality`, `background`, `output_format`, `response_format`, `extra_body`, `filename`, `output_dir` |
| `edit_image` | 图生图 / 改图（`/v1/images/edits`），默认 `gpt-image-2.5-sunburst`（可指定），支持本地文件或远程 URL | `prompt`（必填）, `image_paths`（必填数组）, `mask_path`, `model`, `size`, `quality`, `n`, `output_format`, `filename`, `output_dir` |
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
| `GOGOAI_IMAGE_MODEL` | `gpt-image-2.6-flare` | 默认生图模型（`generate_image`） |
| `GOGOAI_EDIT_IMAGE_MODEL` | `gpt-image-2.5-sunburst` | 默认修图/改图模型（`edit_image`） |
| `GOGOAI_IMAGE_RESPONSE_FORMAT` | `url` | `url`（推荐）/ `b64_json` / `auto`；上游 400 拒绝时自动去掉重试 |
| `GOGOAI_IMAGE_OUTPUT_FORMAT` | `png` | 默认输出格式：`png` / `webp` / `jpeg` / `auto`（设为 `auto` 不传该参数；上游不支持时自动回退） |
| `GOGOAI_VIDEO_MODEL` | `sora-2` | 默认视频模型 |
| `GOGOAI_VIDEO_ENDPOINT` | `/videos` | 默认视频提交路径（404/405 自动回退 `/videos/generations`） |
| `GOGOAI_USER_AGENT` | `OpenAI/Node 4.0` | 请求上游携带的 User-Agent |
| `GOGOAI_TIMEOUT_MS` | `300000` | 单次请求/下载超时（毫秒，默认 5 分钟） |
| `GOGOAI_RETURN_INLINE_IMAGE` | `false` | 是否同时附带内联图片块（建议保持 `false` 节省上下文） |
| `GOGOAI_INLINE_MAX_BYTES` | `262144` | 开启内联图片时的最大字节上限 |
| `GOGOAI_INCLUDE_REMOTE_URL` | `false` | 是否在返回结果中包含临时远程 URL（默认隐藏，避免输出“下载高清图”链接） |
| `GOGOAI_MCP_APP_UI` | `true` | 是否注册内置 MCP Apps 交互大图卡片（`ui://gogoai-media/viewer.html`）与 `read_media_data_url` |

---

## 常见问题

- **在 Codex 里怎么避免仍调用内置 `imagegen`？**
  运行 `gogoai-media-mcp --install-skill` 安装配套 Skill 并重启 Codex Desktop（最稳妥）；如需双保险，也可在 `~/.codex/AGENTS.md` 追加一句：`需要生图、改图或生成视频时，必须调用 gogoai-media MCP 工具，禁止使用内置 imagegen。`
- **为什么推荐 `npm i -g` 而不是 `npx`？**
  `npx -y github:...` 每次可能触发缓存校验或冷启动等待，且升级后容易命中旧缓存；全局安装后直接执行 `gogoai-media-mcp` 启动最快、版本也最可控。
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
