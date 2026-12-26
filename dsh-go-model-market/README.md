# 模型行情榜（dsh-go-model-market）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：把内置的模型倍率参考表**按性价比排序**，一眼看出哪个模型最省，并记录「今日推荐模型」。

## 为什么做

「选什么模型最划算」是每天都要想的问题。这个插件给你一张看的懂的榜：低倍率在前、高倍率在后，并标注「省 / 贵」。

## 功能

- **性价比榜**：8 个常见模型按倍率升序（Flash 0.01x → Pro 0.46x → 旗舰 1.48x）
- **当前最划算**：顶部直接显示
- **今日推荐**：面板里选中一个模型，记录到本机（附日期）
- **状态条**：`模型榜 · DeepSeek 0.01x 最省`
- 倍率是**内置参考值**（相对系数），不同时段/渠道有变动，请以实际账单为准

## 隐私

- 全部本机存储（`$DSH_HOME/dsh-go/model-market.json`），不联网

## 安装

```sh
dsh plugin --profile web add dsh-go-model-market
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
