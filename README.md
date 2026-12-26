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

## 使用

需要 Node.js 18 或更高版本，无任何第三方依赖。

```bash
# Windows PowerShell
$env:DANDANPLAY_APP_ID = "你的AppId"
$env:DANDANPLAY_APP_SECRET = "你的AppSecret"
node proxy.mjs
```

```bash
# macOS / Linux
DANDANPLAY_APP_ID="你的AppId" DANDANPLAY_APP_SECRET="你的AppSecret" node proxy.mjs
```

默认监听 `http://127.0.0.1:8787`，全部 `GET/POST /api/v2/*` 都会转发到 `https://api.dandanplay.net`，查询串、请求体原样保留，响应原样返回。`GET /healthz` 用来检查代理是否活着。

然后把客户端的 `api_server` 指向 `http://127.0.0.1:8787`。例如 mpv 的 `uosc_danmaku` 插件（`portable_config/script-opts/uosc_danmaku.conf`）：

```ini
api_server=http://127.0.0.1:8787
```

### 环境变量

| 变量 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- |
| `DANDANPLAY_APP_ID` | 是 | — | 开发者中心分配的应用 ID |
| `DANDANPLAY_APP_SECRET` | 是 | — | 应用密钥 |
| `PROXY_HOST` | 否 | `127.0.0.1` | 监听地址，建议保持本机回环 |
| `PROXY_PORT` | 否 | `8787` | 监听端口 |
| `DANDANPLAY_UPSTREAM` | 否 | `https://api.dandanplay.net` | 上游 API 根地址（一般不用改） |

### 它做了什么 / 没做什么

- 只转发 `/api/v2/*`，其余路径返回 404。
- 每次请求现算一次签名；调用方自己带的 `X-AppId` / `X-Signature` / `X-Timestamp` / `X-AppSecret` 会被丢弃，不会透传。
- 只监听本机回环地址，没有鉴权、没有缓存、不落盘，不记录任何密钥或弹幕内容。
- 不处理跨域、不重试、不修改响应。

## 开发

```bash
npm test
```

测试用 Node 内置 `node:test` 和一个本地 mock 上游，验证了签名算法、GET/POST 转发、查询串与请求体保留、伪造请求头被剥离。

## 安全提醒

- `AppSecret` 只放在环境变量里，不要写进代码、贴进公开仓库或发到群里。
- 不要把代理暴露到公网：任何能访问它的人都能消耗你的应用配额。
- 请遵守弹弹play 开放弹幕网络的使用规范与接入政策，不要拿它做二次分发或镜像服务。

## License

MIT
