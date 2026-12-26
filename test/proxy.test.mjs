import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { signRequest } from "../sign.mjs";
import { createProxyServer } from "../server.mjs";

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

function request(port, method, path, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, method, path, headers: body ? { "content-type": "application/json" } : {} }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

test("signRequest matches the documented algorithm", () => {
  const signature = signRequest({
    appId: "test-app",
    appSecret: "test-secret",
    path: "/api/v2/comment/123",
    timestamp: 1700000000,
  });
  assert.equal(signature, "wGPnkNHaPYwCHPZ6DkNzg5hmMNIGyE+o5jT2ZefQiJg=");
});

test("proxy signs GET and POST requests and forwards query/body", async () => {
  const seen = [];
  const mock = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString("utf8") });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  const mockPort = await listen(mock);
  const proxy = createProxyServer({
    appId: "my-app",
    appSecret: "my-secret",
    upstream: `http://127.0.0.1:${mockPort}`,
    now: () => 1700000000,
  });
  const proxyPort = await listen(proxy);

  try {
    const search = await request(proxyPort, "GET", "/api/v2/search/anime?keyword=test");
    assert.equal(search.status, 200);
    assert.equal(JSON.parse(search.body).ok, true);
    const first = seen[0];
    assert.equal(first.method, "GET");
    assert.equal(first.url, "/api/v2/search/anime?keyword=test");
    assert.equal(first.headers["x-appid"], "my-app");
    assert.equal(first.headers["x-timestamp"], "1700000000");
    assert.equal(first.headers["x-signature"], signRequest({ appId: "my-app", appSecret: "my-secret", path: "/api/v2/search/anime", timestamp: 1700000000 }));
    assert.equal(first.headers["x-appsecret"], undefined);

    const payload = JSON.stringify({ fileName: "a.mkv", fileSize: 1 });
    const match = await request(proxyPort, "POST", "/api/v2/match", payload);
    assert.equal(match.status, 200);
    const second = seen[1];
    assert.equal(second.method, "POST");
    assert.equal(second.url, "/api/v2/match");
    assert.equal(second.body, payload);
    assert.equal(second.headers["x-signature"], signRequest({ appId: "my-app", appSecret: "my-secret", path: "/api/v2/match", timestamp: 1700000000 }));
  } finally {
    await close(proxy);
    await close(mock);
  }
});

test("proxy strips caller-supplied credentials and rejects non-api paths", async () => {
  let captured;
  const mock = http.createServer((req, res) => {
    captured = req.headers;
    res.writeHead(200, { "content-type": "application/json" });
    res.end("{}");
  });
  const mockPort = await listen(mock);
  const proxy = createProxyServer({ appId: "real-app", appSecret: "real-secret", upstream: `http://127.0.0.1:${mockPort}` });
  const proxyPort = await listen(proxy);
  try {
    const res = await new Promise((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port: proxyPort, path: "/api/v2/bangumi/1", headers: { "x-appid": "spoofed", "x-signature": "spoofed", "x-appsecret": "leak" } }, (r) => { r.resume(); r.on("end", () => resolve(r.statusCode)); });
      req.on("error", reject);
      req.end();
    });
    assert.equal(res, 200);
    assert.equal(captured["x-appid"], "real-app");
    assert.notEqual(captured["x-signature"], "spoofed");
    assert.equal(captured["x-appsecret"], undefined);

    const missing = await request(proxyPort, "GET", "/whatever");
    assert.equal(missing.status, 404);
    const health = await request(proxyPort, "GET", "/healthz");
    assert.equal(health.status, 200);
  } finally {
    await close(proxy);
    await close(mock);
  }
});
