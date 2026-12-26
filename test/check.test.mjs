import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { checkCredentials } from "../check.mjs";
import { signRequest } from "../sign.mjs";

function listen(server) {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

test("checkCredentials sends a signed search request and reports success", async () => {
  let captured;
  const mock = http.createServer((req, res) => {
    captured = { url: req.url, headers: req.headers };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ animes: [{ animeTitle: "test" }], success: true }));
  });
  const port = await listen(mock);
  try {
    const result = await checkCredentials({ appId: "my-app", appSecret: "my-secret", upstream: `http://127.0.0.1:${port}`, keyword: "药屋少女" });
    assert.equal(result.ok, true);
    assert.equal(result.resultCount, 1);
    assert.equal(captured.url, `/api/v2/search/anime?keyword=${encodeURIComponent("药屋少女")}`);
    assert.equal(captured.headers["x-appid"], "my-app");
    const timestamp = Number(captured.headers["x-timestamp"]);
    assert.equal(captured.headers["x-signature"], signRequest({ appId: "my-app", appSecret: "my-secret", path: "/api/v2/search/anime", timestamp }));
  } finally {
    await close(mock);
  }
});

test("checkCredentials surfaces quota/signature errors from the API", async () => {
  const mock = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ success: false, errorCode: 429, errorMessage: "已达到接口调用配额上限" }));
  });
  const port = await listen(mock);
  try {
    const result = await checkCredentials({ appId: "id", appSecret: "secret", upstream: `http://127.0.0.1:${port}` });
    assert.equal(result.ok, false);
    assert.equal(result.errorCode, 429);
    assert.equal(result.errorMessage, "已达到接口调用配额上限");
  } finally {
    await close(mock);
  }
});
