# 会话计时（dsh-go-session-timer）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：一个**纯计时器**——开始 / 暂停 / 重置，状态条上一直显示已用时。

## 为什么做

市场上的番茄钟是固定 25 分钟专注循环；有时候你只想知道「这次对话 / 这个任务到底花了多久」。这个插件就干一件事：计时。

## 功能

- 状态条：`会话计时 12:34`（每 5 秒刷新）
- 面板：已用时、状态（未开始 / 计时中 ● / 已暂停）、三个按钮
- 计时状态存本机（`session-timer.json`），重启保留

## 说明

- 不打断对话、不发通知、不联网
- 与番茄钟/护眼提醒互补，不是替代

## 安装

```sh
dsh plugin --profile web add dsh-go-session-timer
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
