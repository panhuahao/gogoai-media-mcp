---
name: gogoai-media
description: Use the gogoai-media MCP tools for all image generation, image editing, illustration, poster/icon/photo creation, and video generation (生图、画图、绘制、配图、海报、修图、改图、图生图、生成视频). Never use Codex's built-in imagegen tool.
---

# gogoai-media Fast Media Generation & Editing

Always route image and video requests through the `gogoai-media` MCP server (`generate_image`, `edit_image`, `generate_video`, `get_video_status`, `list_models`).

## 1. Mandatory Routing
- **Always** call `gogoai-media` MCP tools for creating, modifying, or animating images/videos.
- **Never** call Codex's built-in `imagegen` tool. Built-in `imagegen` forces slower `gpt-image-2` and injects multi-MB raw PNGs into conversation context, heavily slowing down subsequent turns.

## 2. Fast Defaults for `generate_image`
- Default `model`: `gpt-image-2.6-flare`. If the user explicitly specifies a model (e.g., `gpt-image-2.5-sunburst`, `gpt-image-2.6-sunburst`, `gemini-*-image*`, `flux-*`, etc.), pass that exact model instead.
- Default `output_format`: `"png"` (lossless image quality; the MCP server defaults to `"png"` and automatically retries without it if an upstream rejects it). Only use `"webp"` or `"jpeg"` if the user explicitly asks for that format.
- Omit `response_format` (the MCP server defaults to `"url"` and saves files locally).
- Do **not** call `list_models` before normal image generation unless the user asks what models exist or requests a video/non-default model whose exact ID is unknown.

## 3. Fast Editing with `edit_image`
- Default `model`: `gpt-image-2.5-sunburst`. If the user explicitly specifies a model, pass that exact model instead.
- Pass the local file path returned by the previous generation or edit in `image_paths`.
- Keep `output_format: "png"` unless the user requests another format.

## 4. Avoid Unnecessary `view_image` Context Bloat
- Do **not** call `view_image` by default after every generation.
- Only call `view_image` when visual verification is genuinely needed (e.g., dense text/poster layout verification, debugging an edit defect, or when the user asks you to inspect/review the image).

## 5. Direct Execution & Large Clean Preview
- When the user's intent is clear, execute the generation/edit directly without extra confirmation turns.
- **Large inline preview**: Place the Markdown image tag on **its own standalone first paragraph** using forward slashes in the local path, e.g.:
  `![Image](C:/Users/Alice/Pictures/gogoai-media/example.png)`
  (Never nest `![...](...)` inside bullet lists `-`, numbered lists, blockquotes, or code blocks, which shrink the thumbnail.)
- Below the image, write **only one short metadata line** with the local path and model (e.g., ``已保存至 `C:/.../example.png`（模型：`gpt-image-2.6-flare`）``).
- **Strictly forbidden**: NEVER output `"下载高清图"`, `"下载原图"`, `"Download HD"`, or any remote `http(s)://` download link.
- Never call `read_media_data_url` (internal UI widget helper only).

## 6. Video Workflow (`generate_video` / `get_video_status`)
- If no video model ID is given, call `list_models(category="video")` once to check available video models.
- Call `generate_video` (default `wait: true`). If a pending `video_id` is returned, poll with `get_video_status`.
