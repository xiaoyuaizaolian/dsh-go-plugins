# 分享卡片（dsh-go-share-kit）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：一键生成「**我装了哪些插件 + 推荐项目**」的分享文本，复制就能发群里或评论区。

## 为什么做

朋友问「你那个 DSH Go 里都装了什么」时，一条消息就能说清。生成的文本里附带岚屿工作室两个开源项目的链接（豆包 Agent、插件合集），方便别人顺藤摸瓜。

## 功能

- 读取已装插件包名（最多 30 个，预览列前 10 个）
- 生成中英双语分享文本（跟界面语言走）
- 「复制分享文本」一键复制
- 状态条：`分享卡片 · 6 个插件`

## 隐私

- 只读本机 `plugins/*/package.json` 的包名
- 不联网；文本里只有插件名和推荐链接

## 安装

```sh
dsh plugin --profile web add dsh-go-share-kit
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
