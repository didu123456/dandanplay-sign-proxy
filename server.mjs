import http from "node:http";
import https from "node:https";
import { signRequest } from "./sign.mjs";

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

// Headers supplied by the caller must never reach upstream or override our credentials.
const STRIPPED = new Set([
  "host",
  "content-length",
  "accept-encoding",
  "x-appid",
  "x-signature",
  "x-timestamp",
  "x-appsecret",
]);

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * Create a local HTTP server that forwards /api/v2/* requests to the configured
 * Dandanplay-compatible upstream, adding a fresh signature to every request.
 */
export function createProxyServer({
  appId,
  appSecret,
  upstream = "https://api.dandanplay.net",
  now = () => Math.floor(Date.now() / 1000),
}) {
  if (!appId || !appSecret) throw new Error("appId and appSecret are required");
  const upstreamUrl = new URL(upstream);
  const transport = upstreamUrl.protocol === "https:" ? https : http;

  return http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url, "http://127.0.0.1");
    } catch {
      sendJson(res, 400, { errorCode: 400, success: false, errorMessage: "bad request url" });
      return;
    }

    if (req.method === "GET" && url.pathname === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      res.end("ok\n");
      return;
    }

    if (!url.pathname.startsWith("/api/v2/")) {
      sendJson(res, 404, { errorCode: 404, success: false, errorMessage: "only /api/v2/* is proxied" });
      return;
    }

    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("error", () => {
      if (!res.headersSent) sendJson(res, 400, { errorCode: 400, success: false, errorMessage: "failed to read request body" });
    });
    req.on("end", () => {
      const body = Buffer.concat(chunks);

      const headers = {};
      for (const [key, value] of Object.entries(req.headers)) {
        const lower = key.toLowerCase();
        if (value === undefined) continue;
        if (HOP_BY_HOP.has(lower) || STRIPPED.has(lower) || lower.startsWith("proxy-")) continue;
        headers[lower] = value;
      }

      const timestamp = now();
      headers["x-appid"] = appId;
      headers["x-timestamp"] = String(timestamp);
      headers["x-signature"] = signRequest({ appId, appSecret, path: url.pathname, timestamp });
      if (body.length > 0 || !["GET", "HEAD"].includes(req.method)) {
        headers["content-length"] = String(body.length);
      }

      const basePath = upstreamUrl.pathname.replace(/\/$/, "");
      const options = {
        protocol: upstreamUrl.protocol,
        hostname: upstreamUrl.hostname,
        port: upstreamUrl.port || undefined,
        method: req.method,
        path: `${basePath}${url.pathname}${url.search}`,
        headers,
      };

      const upstreamReq = transport.request(options, (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
        upstreamRes.pipe(res);
        upstreamRes.on("error", () => res.destroy());
      });

      upstreamReq.setTimeout(30_000, () => {
        upstreamReq.destroy(new Error("upstream timeout"));
      });
      upstreamReq.on("error", (err) => {
        if (!res.headersSent) {
          sendJson(res, 502, {
            errorCode: 502,
            success: false,
            errorMessage: `proxy upstream error: ${err.message}`,
          });
        } else {
          res.destroy();
        }
      });

      if (body.length > 0) upstreamReq.write(body);
      upstreamReq.end();
    });
  });
}
