import fs from "node:fs";
import path from "node:path";

export const DEFAULTS = Object.freeze({
  host: "127.0.0.1",
  port: 8787,
  upstream: "https://api.dandanplay.net",
});

export const USAGE = `dandanplay-sign-proxy - local signing proxy for the Dandanplay open API

Usage:
  node proxy.mjs [options]

Options:
  --config <file>      JSON config file (default: ./config.json if it exists)
  --app-id <id>        Dandanplay AppId        (env: DANDANPLAY_APP_ID)
  --app-secret <key>   Dandanplay AppSecret    (env: DANDANPLAY_APP_SECRET)
  --host <host>        Listen address          (default: 127.0.0.1)
  --port <port>        Listen port             (default: 8787)
  --upstream <url>     Upstream API base URL   (default: https://api.dandanplay.net)
  --check              Send one signed test request, print the result, and exit
  --help               Show this help

Precedence: command-line options > environment variables > config file > defaults.`;

const CLI_TO_FIELD = {
  "--app-id": "appId",
  "--app-secret": "appSecret",
  "--host": "host",
  "--port": "port",
  "--upstream": "upstream",
};

function readConfigFile(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (err) {
    throw new Error(`cannot read config file ${filePath}: ${err.message}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`config file ${filePath} is not valid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`config file ${filePath} must contain a JSON object`);
  }
  return parsed;
}

function parseArgv(argv) {
  const cli = {};
  let configPath = null;
  let check = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    if (raw === "--check") {
      check = true;
      continue;
    }
    if (raw === "--help" || raw === "-h") {
      help = true;
      continue;
    }
    if (!raw.startsWith("--")) throw new Error(`unexpected argument: ${raw}`);

    const eq = raw.indexOf("=");
    const key = eq === -1 ? raw : raw.slice(0, eq);
    let value;
    if (eq !== -1) {
      value = raw.slice(eq + 1);
    } else {
      value = argv[++i];
    }
    if (value === undefined || value === "") throw new Error(`missing value for ${key}`);

    if (key === "--config") {
      configPath = value;
      continue;
    }
    const field = CLI_TO_FIELD[key];
    if (!field) throw new Error(`unknown option: ${key}`);
    cli[field] = value;
  }

  return { cli, configPath, check, help };
}

function envConfig(env) {
  const out = {};
  if (env.DANDANPLAY_APP_ID) out.appId = env.DANDANPLAY_APP_ID;
  if (env.DANDANPLAY_APP_SECRET) out.appSecret = env.DANDANPLAY_APP_SECRET;
  if (env.PROXY_HOST) out.host = env.PROXY_HOST;
  if (env.PROXY_PORT) out.port = env.PROXY_PORT;
  if (env.DANDANPLAY_UPSTREAM) out.upstream = env.DANDANPLAY_UPSTREAM;
  return out;
}

export function loadConfig({ argv = process.argv.slice(2), env = process.env, cwd = process.cwd() } = {}) {
  const { cli, configPath, check, help } = parseArgv(argv);
  if (help) return { help: true };

  let fileConfig = {};
  const explicit = configPath || env.DANDANPLAY_PROXY_CONFIG || null;
  if (explicit) {
    fileConfig = readConfigFile(path.resolve(cwd, explicit));
  } else {
    const implicit = path.join(cwd, "config.json");
    if (fs.existsSync(implicit)) fileConfig = readConfigFile(implicit);
  }

  const config = { ...DEFAULTS, ...fileConfig, ...envConfig(env), ...cli };

  const rawPort = config.port;
  const port = typeof rawPort === "string" && /^\d+$/.test(rawPort.trim()) ? Number(rawPort.trim()) : rawPort;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("port must be an integer between 1 and 65535");
  }

  const appId = config.appId === undefined || config.appId === null ? "" : String(config.appId);
  const appSecret = config.appSecret === undefined || config.appSecret === null ? "" : String(config.appSecret);
  if (!appId) throw new Error("missing appId (use --app-id, DANDANPLAY_APP_ID, or config.json)");
  if (!appSecret) throw new Error("missing appSecret (use --app-secret, DANDANPLAY_APP_SECRET, or config.json)");

  if (typeof config.host !== "string" || config.host.trim() === "") throw new Error("host must be a non-empty string");

  let upstreamUrl;
  try {
    upstreamUrl = new URL(config.upstream);
  } catch {
    throw new Error("upstream must be a valid http(s) URL");
  }
  if (upstreamUrl.protocol !== "http:" && upstreamUrl.protocol !== "https:") {
    throw new Error("upstream must be a valid http(s) URL");
  }

  return {
    appId,
    appSecret,
    host: config.host,
    port,
    upstream: upstreamUrl.toString().replace(/\/$/, ""),
    check,
    help: false,
  };
}
