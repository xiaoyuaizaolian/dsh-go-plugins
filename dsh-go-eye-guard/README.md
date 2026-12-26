# 护眼提醒（dsh-go-eye-guard）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：**20-20-20 护眼法则**——连续使用每满 20 分钟，状态条提醒你看远处 20 秒。

## 为什么做

番茄钟管专注和休息，但时间点固定 25 分钟；护眼需要的是「连续用眼累计」提醒。这个插件专做护眼：到 20 分钟亮 ⚠，点一下「已休息」重新计时。

## 功能

- 状态条：`护眼 · 已用 12 分钟`，临近（≥15 分钟）或超时变黄色；到 20 分钟显示 `👀 护眼：该看远处 20 秒`
- 面板：已连续使用分钟数、状态、按钮「已休息，重新计时」
- 计时跨重启保留（`eye-guard.json`）

## 说明

- 只做提醒，不打断对话、不发系统通知、不联网
- 20 分钟阈值写死在 `lib/index.js` 的 `LIMIT_MIN`

## 安装

```sh
dsh plugin --profile web add dsh-go-eye-guard
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
