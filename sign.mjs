import { createHash } from "node:crypto";

/**
 * Build the X-Signature value required by the Dandanplay open API.
 * Algorithm (from the official docs): base64(sha256(AppId + Timestamp + Path + AppSecret)).
 * `path` is the API path starting with "/" and must not include the query string.
 */
export function signRequest({ appId, appSecret, path, timestamp }) {
  if (!appId || !appSecret) throw new Error("appId and appSecret are required");
  if (!path || !path.startsWith("/")) throw new Error("path must start with /");
  if (!Number.isInteger(timestamp)) throw new Error("timestamp must be an integer (Unix seconds)");
  const data = `${appId}${timestamp}${path}${appSecret}`;
  return createHash("sha256").update(data).digest("base64");
}

export function buildAuthHeaders({ appId, appSecret, path, timestamp }) {
  return {
    "X-AppId": appId,
    "X-Timestamp": String(timestamp),
    "X-Signature": signRequest({ appId, appSecret, path, timestamp }),
  };
}
