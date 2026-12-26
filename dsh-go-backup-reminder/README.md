# 备份提醒（dsh-go-backup-reminder）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：**记录上次备份时间**，超过设定的天数就在状态条提醒你导出备份。

## 为什么做

对话、配置、插件数据都在手机里，换机/误删就没了。DSH Go 有备份/导出功能，但没人提醒你「该备份了」。

## 功能

- 「记录已备份」按钮：点一下把今天记为上次备份时间
- 间隔可选：3 / 7 / 14 / 30 天（默认 7 天）
- 状态条：`备份提醒 · 已 3 天` / `备份提醒 · 已 9 天（超期）`
- 面板：上次备份时间、已过天数、状态、间隔选择

## 说明

- 只记录**时间与间隔**，不执行备份、不读对话内容、不联网
- 数据存 `$DSH_HOME/dsh-go/backup-reminder.json`

## 安装

```sh
dsh plugin --profile web add dsh-go-backup-reminder
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
