---
name: gogoai-media
description: Optional media generation and editing via gogoai-media MCP when the user explicitly asks for gogoai-media, a custom/third-party image model (such as gpt-image-2.6-flare, gpt-image-2.5-sunburst, Flux, Gemini Image, Seedream), or video generation (生成视频). Keep Codex's native built-in image generation as the default for ordinary image requests.
---

# gogoai-media Optional Media Generation & Editing

## 1. When to Use `gogoai-media` vs Native Image Generation
- **Default to Codex's native built-in image generation (`imagegen` / `image_gen`)** for ordinary image generation and image editing requests. Do **not** override or disable native image generation.
- Use `gogoai-media` MCP tools (`generate_image`, `edit_image`, `generate_video`, `get_video_status`, `list_models`) **only when**:
  - The user explicitly mentions `gogoai`, `gogoai-media`, or MCP image generation;
  - The user asks for a specific custom or third-party model (e.g., `gpt-image-2.6-flare`, `gpt-image-2.5-sunburst`, `flux-*`, `gemini-*-image*`, `nano-banana*`, `doubao-seedream-*`, etc.);
  - The user asks for video generation (`generate_video` / `get_video_status`) or listing gateway models (`list_models`).

## 2. Defaults for `generate_image`
- Default `model`: `gpt-image-2.6-flare`. If the user explicitly specifies a model, pass that exact model instead.
- Default `output_format`: `"png"` (lossless image quality; the MCP server defaults to `"png"` and automatically retries without it if an upstream rejects it). Only use `"webp"` or `"jpeg"` if the user explicitly asks for that format.
- Omit `response_format` (the MCP server defaults to `"url"` and saves files locally).
- Do **not** call `list_models` before normal image generation unless the user asks what models exist or requests a video/non-default model whose exact ID is unknown.

## 3. Defaults for `edit_image`
- Default `model`: `gpt-image-2.5-sunburst`. If the user explicitly specifies a model, pass that exact model instead.
- Pass the local file path returned by the previous generation or edit in `image_paths`.
- Keep `output_format: "png"` unless the user requests another format.

## 4. Avoid Unnecessary `view_image` Context Bloat
- Do **not** call `view_image` by default after every generation.
- Only call `view_image` when visual verification is genuinely needed (e.g., dense text/poster layout verification, debugging an edit defect, or when the user asks you to inspect/review the image).

## 5. Large Clean Preview Output — No Download Links
- When the user's intent is clear, execute the generation/edit directly without extra confirmation turns.
- **Large inline preview**: Place the Markdown image tag on **its own standalone first paragraph** using the forward-slash `posix_path` (with nothing else on that line, and never nested in bullet lists `-`, numbered lists, tables, blockquotes, or code blocks) so the preview renders as large as possible:
  `![Image](C:/Users/Alice/Pictures/gogoai-media/example.png)`
- Below the image, include only one brief saved path + model line (e.g., ``已保存至 `C:/.../example.png`（模型：`gpt-image-2.6-flare`）``).
- **Strictly forbidden**: NEVER output `"下载高清图"`, `"下载原图"`, `"Download HD"`, or any remote `http(s)://` download link.

## 6. Video Workflow (`generate_video` / `get_video_status`)
- If no video model ID is given, call `list_models(category="video")` once to check available video models.
- Call `generate_video` (default `wait: true`). If a pending `video_id` is returned, poll with `get_video_status`.
