# Changelog

## 1.1.0 - 2026-12-26

- Add JSON config file support (`config.json` / `--config`) and command-line flags; precedence: CLI > env > config file > defaults.
- Add `--check` (`npm run check`): send one signed search request to verify AppId/AppSecret and report quota or signature errors.
- Add `start-proxy.cmd` Windows launcher and `config.example.json`.
- Add tests for config precedence/validation and credential checking; run tests on Node 18/20/22/24 in GitHub Actions.

## 1.0.0 - 2026-12-26

- Initial release: local HTTP proxy forwarding `/api/v2/*` to the Dandanplay open API with per-request `X-AppId` / `X-Timestamp` / `X-Signature` headers.
