import { signRequest } from "./sign.mjs";

/**
 * Send one signed search request and report whether the credentials work.
 * Used by `node proxy.mjs --check` so users can verify their AppId/AppSecret
 * before pointing their player at the proxy.
 */
export async function checkCredentials({
  appId,
  appSecret,
  upstream = "https://api.dandanplay.net",
  keyword = "test",
  timeoutMs = 15_000,
  fetchImpl = globalThis.fetch,
}) {
  if (typeof fetchImpl !== "function") {
    throw new Error("fetch is not available; Node.js 18 or newer is required");
  }

  const base = upstream.replace(/\/$/, "");
  const apiPath = "/api/v2/search/anime";
  const timestamp = Math.floor(Date.now() / 1000);
  const url = `${base}${apiPath}?keyword=${encodeURIComponent(keyword)}`;

  const response = await fetchImpl(url, {
    headers: {
      accept: "application/json",
      "user-agent": "dandanplay-sign-proxy/1.1",
      "X-AppId": appId,
      "X-Timestamp": String(timestamp),
      "X-Signature": signRequest({ appId, appSecret, path: apiPath, timestamp }),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // Non-JSON response: leave data as null and report the HTTP status.
  }

  return {
    ok: response.status === 200 && !!data && data.success !== false && Array.isArray(data.animes),
    status: response.status,
    errorCode: data && typeof data.errorCode === "number" ? data.errorCode : undefined,
    errorMessage: data && typeof data.errorMessage === "string" ? data.errorMessage : undefined,
    resultCount: data && Array.isArray(data.animes) ? data.animes.length : null,
  };
}
