# 界面快照（dsh-go-ui-snapshot）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：对 `ui.json` 做**只读快照**（哈希 / 大小 / 顶层字段）并留最近 10 份，排查问题、改配置前留个底。

## 为什么做

改界面配置前想知道「改之前长什么样」，或者「为什么我的 ui.json 和教程不一样」。这个插件存哈希与结构摘要，便于对照；**从不修改 ui.json**。

## 功能

- 计算 `ui.json` 的 SHA-256（显示前 12 位）与文件大小
- 记录顶层字段数与字段名（不保存字段内容）
- 「保存快照」最多留 10 份，列表显示时间/哈希/大小
- 「复制摘要」得到一段可贴给别人的文本
- 状态条：`界面快照 3 份 · a1b2c3`

## 隐私

- 只读 `$DSH_HOME/dsh-go/ui.json`；只保存哈希、大小、字段名
- 不联网

## 安装

```sh
dsh plugin --profile web add dsh-go-ui-snapshot
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
