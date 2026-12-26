# dandanplay-sign-proxy

一个跑在本机的极小 HTTP 代理：把 `/api/v2/*` 的请求转发给 **弹弹play 开放弹幕网络**（`https://api.dandanplay.net`），并用你自己的 `AppId` / `AppSecret` 按官方文档给每个请求补上签名头。

> 仅供个人开发、学习与接口调试使用。它不是弹幕服务器，不分发、不缓存、不镜像任何数据；所有弹幕都实时来自弹弹play 官方 API。

## 为什么需要它

弹弹play 开放弹幕网络的请求需要携带签名头：

| Header | 值 |
| --- | --- |
| `X-AppId` | 你的 AppId |
| `X-Timestamp` | 当前 Unix 时间戳（秒） |
| `X-Signature` | `base64(sha256(AppId + Timestamp + Path + AppSecret))` |

`Path` 是不带查询串的 API 路径，例如 `/api/v2/comment/123450001`。完整说明见官方文档：[弹弹play 开放弹幕网络 API 接入指南](https://doc.dandanplay.com/open/)。

有些客户端（例如 mpv 的弹幕 Lua 插件）只接受一个自定义 `api_server` 地址，不方便自己算签名；这个代理就夹在中间，替它们把签名补上。

## 快速开始

需要 Node.js 18 或更高版本，无任何第三方依赖。

1. 复制配置样例，填入自己的 AppId 和 AppSecret：

   ```powershell
   Copy-Item config.example.json config.json
   ```

   ```json
   {
     "appId": "你的AppId",
     "appSecret": "你的AppSecret",
     "host": "127.0.0.1",
     "port": 8787,
     "upstream": "https://api.dandanplay.net"
   }
   ```

   `config.json` 已写进 `.gitignore`，不要提交真实密钥。也可以不用配置文件，走下面的环境变量或命令行参数。

2. 先自检一次凭据：

   ```bash
   node proxy.mjs --check
   ```

   这会按配置向官方 API 发一条真实的 `GET /api/v2/search/anime` 签名测试请求（会消耗一点配额），打印凭据是否通过；失败时把上游的 `errorMessage` 和 `errorCode` 原样报出来（例如 429 配额上限、403 签名错误），退出码非 0。

3. 启动代理：

   ```bash
   node proxy.mjs
   # 或 npm start
   ```

   Windows 下也可以双击 `start-proxy.cmd`（等价于在脚本目录执行 `node proxy.mjs`，出错会暂停显示信息）。

默认监听 `http://127.0.0.1:8787`，全部 `GET/POST /api/v2/*` 都会转发到 `https://api.dandanplay.net`，查询串、请求体原样保留，响应原样返回。`GET /healthz` 用来检查代理是否活着。

然后把客户端的 `api_server` 指向 `http://127.0.0.1:8787`。例如 mpv 的 `uosc_danmaku` 插件（`portable_config/script-opts/uosc_danmaku.conf`）：

```ini
api_server=http://127.0.0.1:8787
```

### 配置方式

优先级：**命令行参数 > 环境变量 > 配置文件 > 默认值**。

| 命令行参数 | 环境变量 | 配置文件键 | 默认 | 说明 |
| --- | --- | --- | --- | --- |
| `--app-id` | `DANDANPLAY_APP_ID` | `appId` | —（必填） | 开发者中心分配的应用 ID |
| `--app-secret` | `DANDANPLAY_APP_SECRET` | `appSecret` | —（必填） | 应用密钥 |
| `--host` | `PROXY_HOST` | `host` | `127.0.0.1` | 监听地址，建议保持本机回环 |
| `--port` | `PROXY_PORT` | `port` | `8787` | 监听端口（整数 1–65535） |
| `--upstream` | `DANDANPLAY_UPSTREAM` | `upstream` | `https://api.dandanplay.net` | 上游 API 根地址（一般不用改） |
| `--config <file>` | `DANDANPLAY_PROXY_CONFIG` | — | `./config.json`（若存在） | 指定配置文件路径 |

另有 `--check`（自检凭据后退出）和 `--help` / `-h`。

配置文件是 JSON 对象。没有 `--config` 也没有设 `DANDANPLAY_PROXY_CONFIG` 时，如果当前目录下存在 `config.json` 会自动读取。

示例（命令行覆盖端口）：

```bash
# macOS / Linux
DANDANPLAY_APP_ID="你的AppId" DANDANPLAY_APP_SECRET="你的AppSecret" node proxy.mjs --port 8788
```

```powershell
# Windows PowerShell
$env:DANDANPLAY_APP_ID = "你的AppId"
$env:DANDANPLAY_APP_SECRET = "你的AppSecret"
node proxy.mjs --port 8788
```

### 它做了什么 / 没做什么

- 只转发 `/api/v2/*`，其余路径返回 404。
- 每次请求现算一次签名；调用方自己带的 `X-AppId` / `X-Signature` / `X-Timestamp` / `X-AppSecret` 会被丢弃，不会透传。
- 只监听本机回环地址，没有鉴权、没有缓存、不落盘，不记录任何密钥或弹幕内容。
- 不处理跨域、不重试、不修改响应。

## 开发

```bash
npm test          # 8 个内置测试：签名、GET/POST 转发、请求头剥离、配置优先级/校验、--check 凭据检查
npm run check     # 等价于 node proxy.mjs --check
```

测试用 Node 内置 `node:test` 和一个本地 mock 上游，不需要真实凭据也不访问网络。GitHub Actions 会在 Node 18 / 20 / 22 / 24 上运行同一套测试。版本记录见 [CHANGELOG.md](CHANGELOG.md)。

## 安全提醒

- `AppSecret` 只放在环境变量或未提交的 `config.json` 里，不要写进代码、贴进公开仓库或发到群里。
- 不要把代理暴露到公网：任何能访问它的人都能消耗你的应用配额。
- 请遵守弹弹play 开放弹幕网络的使用规范与接入政策，不要拿它做二次分发或镜像服务。

## License

MIT
