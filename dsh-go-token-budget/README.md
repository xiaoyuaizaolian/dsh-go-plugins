# 每日预算（dsh-go-token-budget）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：给每天的 token 消耗设个**上限预算**，结合今日预检记录显示进度、剩余与超支提醒。

## 为什么做

- 成本红绿灯看的是**单次**；
- 每日预算看的是**累计**：今天已经烧了多少、还剩多少、是不是该停手了。

三个插件串起来就是：预检（单次）→ 日报（今日）→ 预算（上限）。

## 功能

- 读取 `cost-light.json` 里今天的预检记录，累加 `total` 得到今日用量
- **预算档**：5k / 20k / 50k / 100k tokens（面板里一键改）
- **状态条**：`预算 32% 6.4k/20k`，≥70% 变黄、≥100% 变红
- 面板：今日已用、预算、剩余、比例

## 说明

- 用量是**预估值**（来自预检记录的累加），不是官方计费数据
- 数据文件：`$DSH_HOME/dsh-go/token-budget.json`（预算）、`cost-light.json`（用量来源）
- 不联网

## 安装

```sh
dsh plugin --profile web add dsh-go-cost-light
dsh plugin --profile web add dsh-go-token-budget
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
