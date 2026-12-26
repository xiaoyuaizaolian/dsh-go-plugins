# 报错词典（dsh-go-error-glossary）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：把**常见错误码**翻译成一句人话 + 一句「怎么办」——401、403、429、5xx、timeout、豆包风控码都在里面。

## 收录（中文）
| 码 | 含义 | 怎么办 |
|---|---|---|
| 401 | 未授权：Key 失效/没填 | 检查 API Key 或重新登录 |
| 403 | 权限不足或风控 | 换网络、稍后再试 |
| 429 | 被限流 | 等 Retry-After，降低频率 |
| 500/502/503/504 | 上游/网关故障 | 稍后重试或换模型 |
| timeout | 请求超时 | 查网络、缩短输入 |
| 710022002 / 710022004 | 豆包风控 | 等一会，自动换号翻篇 |
| network | 断网/DNS | 切换网络后重试 |

## 使用

- 状态条：`报错词典 · 11 条`
- 面板：常见报错列表 + 「复制全部」排查文本

## 隐私

- 纯静态词典，不联网、不读任何数据

## 安装

```sh
dsh plugin --profile web add dsh-go-error-glossary
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
