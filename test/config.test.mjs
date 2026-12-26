import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadConfig } from "../config.mjs";

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "dandanplay-proxy-"));
}

test("config precedence: CLI > env > config file > defaults", () => {
  const dir = tempDir();
  try {
    const file = path.join(dir, "my.json");
    fs.writeFileSync(file, JSON.stringify({ appId: "file-id", appSecret: "file-secret", host: "0.0.0.0", port: 9001 }));
    const config = loadConfig({
      cwd: dir,
      env: { DANDANPLAY_APP_ID: "env-id", DANDANPLAY_APP_SECRET: "env-secret", PROXY_PORT: "9002" },
      argv: ["--config", file, "--port", "9003", "--app-id", "cli-id"],
    });
    assert.equal(config.appId, "cli-id");
    assert.equal(config.appSecret, "env-secret");
    assert.equal(config.host, "0.0.0.0");
    assert.equal(config.port, 9003);
    assert.equal(config.upstream, "https://api.dandanplay.net");
    assert.equal(config.check, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("implicit ./config.json is used when present", () => {
  const dir = tempDir();
  try {
    fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ appId: "id", appSecret: "secret", port: "8788" }));
    const config = loadConfig({ cwd: dir, env: {}, argv: ["--check"] });
    assert.equal(config.appId, "id");
    assert.equal(config.port, 8788);
    assert.equal(config.check, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("invalid options and missing credentials are rejected", () => {
  const dir = tempDir();
  try {
    const env = { DANDANPLAY_APP_ID: "id", DANDANPLAY_APP_SECRET: "secret" };
    assert.throws(() => loadConfig({ cwd: dir, env: { ...env, PROXY_PORT: "70000" }, argv: [] }), /port/);
    assert.throws(() => loadConfig({ cwd: dir, env, argv: ["--nope", "x"] }), /unknown option/);
    assert.throws(() => loadConfig({ cwd: dir, env: { DANDANPLAY_APP_ID: "id" }, argv: [] }), /appSecret/);
    assert.throws(() => loadConfig({ cwd: dir, env: { ...env, DANDANPLAY_UPSTREAM: "ftp://x" }, argv: [] }), /upstream/);
    assert.deepEqual(loadConfig({ cwd: dir, env, argv: ["--help"] }), { help: true });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
