#!/usr/bin/env node
import { createProxyServer } from "./server.mjs";

const appId = process.env.DANDANPLAY_APP_ID;
const appSecret = process.env.DANDANPLAY_APP_SECRET;

if (!appId || !appSecret) {
  console.error("Missing credentials. Set DANDANPLAY_APP_ID and DANDANPLAY_APP_SECRET first.");
  process.exit(1);
}

const host = process.env.PROXY_HOST || "127.0.0.1";
const port = Number(process.env.PROXY_PORT || 8787);
const upstream = process.env.DANDANPLAY_UPSTREAM || "https://api.dandanplay.net";

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error("PROXY_PORT must be a valid TCP port.");
  process.exit(1);
}

const server = createProxyServer({ appId, appSecret, upstream });
server.on("error", (err) => {
  console.error(`Proxy server error: ${err.message}`);
  process.exit(1);
});
server.listen(port, host, () => {
  console.log(`dandanplay-sign-proxy listening on http://${host}:${port} -> ${upstream}`);
});
