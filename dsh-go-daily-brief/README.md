# 一句话日报（dsh-go-daily-brief）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：把今天用 AI 的情况汇总成**一段可复制的日报**——预检多少次、峰值多少 token、未结承诺几张、座位体检多少分。

## 为什么做

数据散在几个插件里（cost-light、promise-cards、seat-doctor、power-mode），每天翻起来麻烦。这个插件把它们汇成一段话，可复制发给自己、家人或群里（晒一下也行）。

## 汇总内容

| 来源 | 内容 |
|---|---|
| `cost-light.json` | 今日预检次数、峰值 token 估算 |
| `promise-cards.json` | 未结承诺/决定张数 |
| `seat-doctor-cache.json` | 座位体检分数 |
| `power-mode.json` | 当前档位 |

数据文件不存在时自动留空，不报错。

## 使用

- 状态条：`日报 · 今日预检 3 次`
- 面板：数字 + 一句话日报正文 + **复制日报**

## 隐私

- 只读本机数据文件、不联网
- 不读对话正文，只统计数量与分数

## 安装

```sh
dsh plugin --profile web add dsh-go-daily-brief
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
