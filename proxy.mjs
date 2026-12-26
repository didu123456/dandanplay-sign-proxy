#!/usr/bin/env node
import { loadConfig, USAGE } from "./config.mjs";
import { checkCredentials } from "./check.mjs";
import { createProxyServer } from "./server.mjs";

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(`Configuration error: ${err.message}\n\n${USAGE}`);
  process.exit(1);
}

if (config.help) {
  console.log(USAGE);
  process.exit(0);
}

if (config.check) {
  try {
    const result = await checkCredentials({
      appId: config.appId,
      appSecret: config.appSecret,
      upstream: config.upstream,
    });
    if (result.ok) {
      console.log(`Credentials OK: ${config.upstream} answered (${result.resultCount} sample search results).`);
      process.exit(0);
    }
    const detail = result.errorMessage || `HTTP ${result.status}`;
    console.error(`Credentials check failed: ${detail}${result.errorCode ? ` (errorCode ${result.errorCode})` : ""}`);
    process.exit(1);
  } catch (err) {
    console.error(`Credentials check failed: ${err.message}`);
    process.exit(1);
  }
}

const server = createProxyServer({
  appId: config.appId,
  appSecret: config.appSecret,
  upstream: config.upstream,
});

server.on("error", (err) => {
  console.error(`Proxy server error: ${err.message}`);
  process.exit(1);
});

server.listen(config.port, config.host, () => {
  console.log(`dandanplay-sign-proxy listening on http://${config.host}:${config.port} -> ${config.upstream}`);
});
