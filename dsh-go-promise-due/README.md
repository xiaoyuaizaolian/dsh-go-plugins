# 承诺到期（dsh-go-promise-due）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：读取「决定/承诺卡」数据，**提醒久拖未结的承诺**——把「可核对」升级成「会被催」。

## 为什么做

`dsh-go-promise-cards`（第 4 期）能存决定/承诺卡，但需要你自己想起来去翻。这个插件做**到期提醒**：未结卡片超过阈值天数，状态条直接变 ⏰ 提醒，还能一键复制成提醒文本发回对话。

## 功能

- **读取** `$DSH_HOME/dsh-go/promise-cards.json`（承诺卡插件的数据）
- **到期阈值**：1 / 3 / 7 天可选（默认 3 天）
- **状态条**：`⏰ 2 张已到期未结` / `承诺到期 · 全部已结`
- **面板**：到期未结列表（按天数）、其他未结列表
- **复制提醒**：`⏰ 以下承诺/决定还没结…` 一键复制

## 配套

建议同时安装 `dsh-go-promise-cards`（承诺卡）：
```sh
dsh plugin --profile web add dsh-go-promise-cards
```

## 隐私

- 只读本地文件、不联网、不上传
- 未装承诺卡插件时显示空状态，不报错

## 安装

```sh
dsh plugin --profile web add dsh-go-promise-due
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
