# 密钥体检（dsh-go-secret-guard）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：扫描本机 `$DSH_HOME/dsh-go` 的数据文件，看有没有**误存 API Key / 令牌 / Cookie**，只报文件名和类型，**绝不回显内容**。

## 为什么要做

用户经常把 Key、Cookie 误粘贴进便签、聊天记录或导出的文本里。这个插件做一次轻量自检：发现疑似样式就提醒清理，避免秘密被同步/截图外泄。

## 检测样式

- `sk-…` API Key
- `Bearer …` 令牌
- `sessionid=…` Cookie
- `"api_key"/"token"/"secret": "…"` 字段

## 使用

- 状态条：`密钥体检 · 干净 ✓` / `密钥体检 · 2 处可疑`
- 面板：可疑文件名 + 类型（**值永远隐藏**）
- 「重新扫描」按钮

## 隐私与安全

- 只扫 `$DSH_HOME/dsh-go` 顶层文件（< 512 KB）
- 不联网、不上传、不显示值
- 只提示，不自动删除；请自己打开文件处理

## 安装

```sh
dsh plugin --profile web add dsh-go-secret-guard
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
