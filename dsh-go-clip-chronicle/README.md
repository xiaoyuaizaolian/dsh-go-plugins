# 剪贴板编年（dsh-go-clip-chronicle）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：把复制过的文字**一键存进本机历史**——输入框上方胶囊「存剪贴板」，面板里回看，最多 20 条。

## 为什么做

复制过的链接、地址、单号，过一会就找不到了。这个插件给剪贴板做个小历史：**只在你点按时读一次**，不后台监听。

## 功能

- 输入框上方胶囊「存剪贴板」（点按时读剪贴板，`wants: ["clipboard"]`）
- 面板：历史列表（时间 + 前 44 字）、条数
- 「复制最新一条」/「清空」
- 长度限制：单条 500 字，保留最近 20 条

## 隐私

- **只在你点按时**读取剪贴板；不自动监听
- 只存本机 `$DSH_HOME/dsh-go/clip-chronicle.json`，不联网、不上传
- 可随时清空

## 安装

```sh
dsh plugin --profile web add dsh-go-clip-chronicle
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
