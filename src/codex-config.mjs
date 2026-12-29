import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function stripInlineComment(line) {
  let inDouble = false;
  let inSingle = false;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inDouble && ch === "\\") {
      escaped = true;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === "#" && !inDouble && !inSingle) {
      return line.slice(0, i);
    }
  }
  return line;
}

function unquoteTomlString(raw) {
  const s = raw.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    const inner = s.slice(1, -1);
    return inner.replace(/\\(["\\/bfnrt])/g, (_, ch) => {
      switch (ch) {
        case "n": return "\n";
        case "r": return "\r";
        case "t": return "\t";
        case "b": return "\b";
        case "f": return "\f";
        default: return ch;
      }
    });
  }
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
    return s.slice(1, -1);
  }
  return s;
}

function parseSectionPath(rawHeader) {
  const parts = [];
  let cur = "";
  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < rawHeader.length; i++) {
    const ch = rawHeader[i];
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      continue;
    }
    if (ch === "." && !inDouble && !inSingle) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function parseInlineTable(raw) {
  const inner = raw.trim().slice(1, -1).trim();
  const obj = {};
  if (!inner) return obj;
  let entry = "";
  let inDouble = false;
  let inSingle = false;
  let escaped = false;
  const entries = [];
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) {
      entry += ch;
      escaped = false;
      continue;
    }
    if (inDouble && ch === "\\") {
      entry += ch;
      escaped = true;
      continue;
    }
    if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === "," && !inDouble && !inSingle) {
      if (entry.trim()) entries.push(entry.trim());
      entry = "";
      continue;
    }
    entry += ch;
  }
  if (entry.trim()) entries.push(entry.trim());

  for (const item of entries) {
    const eq = item.indexOf("=");
    if (eq <= 0) continue;
    const k = unquoteTomlString(item.slice(0, eq));
    const v = unquoteTomlString(item.slice(eq + 1));
    obj[k] = v;
  }
  return obj;
}

function findEqualsOutsideQuotes(line) {
  let inDouble = false;
  let inSingle = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === "=" && !inDouble && !inSingle) return i;
  }
  return -1;
}

/**
 * Lightweight zero-dependency TOML parser covering Codex config.toml patterns:
 * top-level keys, [section.sub] / ["quoted"] tables, quoted strings, inline tables, # comments.
 */
export function parseSimpleToml(text) {
  const root = { _root: {}, model_providers: {} };
  let currentPath = ["_root"];

  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of lines) {
    const line = stripInlineComment(rawLine).trim();
    if (!line) continue;

    if (line.startsWith("[") && line.endsWith("]") && !line.startsWith("[[")) {
      const header = line.slice(1, -1).trim();
      const parts = parseSectionPath(header);
      if (parts.length > 0) {
        currentPath = parts;
      }
      continue;
    }

    const eqIdx = findEqualsOutsideQuotes(line);
    if (eqIdx <= 0) continue;

    const key = unquoteTomlString(line.slice(0, eqIdx));
    const rawVal = line.slice(eqIdx + 1).trim();
    let val;
    if (rawVal.startsWith("{") && rawVal.endsWith("}")) {
      val = parseInlineTable(rawVal);
    } else if (rawVal === "true") {
      val = true;
    } else if (rawVal === "false") {
      val = false;
    } else {
      val = unquoteTomlString(rawVal);
    }

    // Place value at currentPath
    let target = root;
    for (const seg of currentPath) {
      if (!target[seg] || typeof target[seg] !== "object") {
        target[seg] = {};
      }
      target = target[seg];
    }
    target[key] = val;
  }
  return root;
}

function stripBearer(val) {
  if (!val || typeof val !== "string") return "";
  const trimmed = val.trim();
  const match = /^Bearer\s+(.+)$/i.exec(trimmed);
  return (match ? match[1] : trimmed).trim();
}

function extractHeaderAuth(headersObj) {
  if (!headersObj || typeof headersObj !== "object") return "";
  for (const [k, v] of Object.entries(headersObj)) {
    if (String(k).toLowerCase() === "authorization" && typeof v === "string") {
      const token = stripBearer(v);
      if (token) return token;
    }
  }
  return "";
}

function extractKeyFromProvider(providerObj, authJson) {
  if (!providerObj || typeof providerObj !== "object") return { key: "", source: "" };

  for (const field of ["experimental_bearer_token", "api_key", "openai_api_key", "token"]) {
    const val = providerObj[field];
    if (typeof val === "string" && val.trim()) {
      return { key: stripBearer(val), source: "codex:config.toml" };
    }
  }

  const hdrAuth = extractHeaderAuth(providerObj.http_headers);
  if (hdrAuth) {
    return { key: hdrAuth, source: "codex:config.toml" };
  }

  if (typeof providerObj.env_key === "string" && providerObj.env_key.trim()) {
    const envName = providerObj.env_key.trim();
    const envVal = process.env[envName];
    if (typeof envVal === "string" && envVal.trim()) {
      return { key: envVal.trim(), source: `env:${envName}` };
    }
    if (authJson && typeof authJson[envName] === "string" && authJson[envName].trim()) {
      return { key: authJson[envName].trim(), source: "codex:auth.json" };
    }
  }

  return { key: "", source: "" };
}

function readJsonIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function readTextIfExists(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
}

function getCodexHome() {
  const custom = (process.env.CODEX_HOME || "").trim();
  if (custom) return path.resolve(custom);
  return path.join(os.homedir(), ".codex");
}

/**
 * Resolves API key and base URL without ever logging secrets.
 * Priority:
 *   API key: env(OPENAI_API_KEY/GOGOAI_API_KEY) -> Codex config.toml active provider -> other provider -> auth.json
 *   Base URL: env(OPENAI_BASE_URL/GOGOAI_BASE_URL) -> Codex config.toml active provider -> defaultBaseUrl
 */
export function resolveCodexCredentials(defaultBaseUrl = "https://api.gogoai.asia/v1") {
  const codexHome = getCodexHome();
  const configPath = (process.env.GOGOAI_CODEX_CONFIG_PATH || "").trim()
    ? path.resolve(process.env.GOGOAI_CODEX_CONFIG_PATH.trim())
    : path.join(codexHome, "config.toml");
  const authPath = path.join(codexHome, "auth.json");

  let apiKey = "";
  let keySource = "";
  let baseUrl = "";
  let baseUrlSource = "";

  // 1. Explicit env overrides
  if ((process.env.OPENAI_API_KEY || "").trim()) {
    apiKey = process.env.OPENAI_API_KEY.trim();
    keySource = "env:OPENAI_API_KEY";
  } else if ((process.env.GOGOAI_API_KEY || "").trim()) {
    apiKey = process.env.GOGOAI_API_KEY.trim();
    keySource = "env:GOGOAI_API_KEY";
  }

  if ((process.env.OPENAI_BASE_URL || "").trim()) {
    baseUrl = process.env.OPENAI_BASE_URL.trim();
    baseUrlSource = "env:OPENAI_BASE_URL";
  } else if ((process.env.GOGOAI_BASE_URL || "").trim()) {
    baseUrl = process.env.GOGOAI_BASE_URL.trim();
    baseUrlSource = "env:GOGOAI_BASE_URL";
  }

  // 2. Read Codex config.toml & auth.json only if something is missing
  if (!apiKey || !baseUrl) {
    const authJson = !apiKey ? readJsonIfExists(authPath) : null;
    const tomlText = readTextIfExists(configPath);
    if (tomlText) {
      const parsed = parseSimpleToml(tomlText);
      const activeName = typeof parsed._root?.model_provider === "string"
        ? parsed._root.model_provider.trim()
        : "";
      const providers = parsed.model_providers && typeof parsed.model_providers === "object"
        ? parsed.model_providers
        : {};
      const activeProvider = activeName ? providers[activeName] : null;

      if (!baseUrl && activeProvider && typeof activeProvider.base_url === "string" && activeProvider.base_url.trim()) {
        baseUrl = activeProvider.base_url.trim();
        baseUrlSource = "codex:config.toml";
      }

      if (!apiKey && activeProvider) {
        const found = extractKeyFromProvider(activeProvider, authJson);
        if (found.key) {
          apiKey = found.key;
          keySource = found.source;
        }
      }

      // Fallback: check any other configured provider with a token/base_url
      if (!apiKey || !baseUrl) {
        for (const [pName, pObj] of Object.entries(providers)) {
          if (pName === activeName || !pObj || typeof pObj !== "object") continue;
          if (!apiKey) {
            const found = extractKeyFromProvider(pObj, authJson);
            if (found.key) {
              apiKey = found.key;
              keySource = found.source;
              if (!baseUrl && typeof pObj.base_url === "string" && pObj.base_url.trim()) {
                baseUrl = pObj.base_url.trim();
                baseUrlSource = "codex:config.toml";
              }
            }
          }
          if (apiKey && baseUrl) break;
        }
      }

      // Top-level fallback key (rare custom setups)
      if (!apiKey) {
        for (const field of ["api_key", "openai_api_key", "experimental_bearer_token"]) {
          const val = parsed._root?.[field];
          if (typeof val === "string" && val.trim()) {
            apiKey = stripBearer(val);
            keySource = "codex:config.toml";
            break;
          }
        }
      }
    }

    // 3. auth.json fallback
    if (!apiKey && authJson) {
      for (const field of ["OPENAI_API_KEY", "api_key", "GOGOAI_API_KEY"]) {
        const val = authJson[field];
        if (typeof val === "string" && val.trim()) {
          apiKey = val.trim();
          keySource = "codex:auth.json";
          break;
        }
      }
    }
  }

  if (!baseUrl) {
    baseUrl = defaultBaseUrl;
    baseUrlSource = "default";
  }

  return {
    apiKey,
    baseUrl: baseUrl.replace(/\/+$/, ""),
    keySource: keySource || "missing",
    baseUrlSource,
    codexConfigPath: configPath,
  };
}
