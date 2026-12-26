# 座位治理（dsh-go-seat-cleaner）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：读「座位体检」的结果，把它变成**可执行的治理清单**——每项告诉你要保留谁、禁用谁、删哪条引用。

## 和座位体检的关系

- `dsh-go-seat-doctor`（只读体检）：发现问题、打分
- **本插件**：读它缓存的 `seat-doctor-cache.json`，把问题翻译成「照做就行」的清单，支持一键复制

## 治理项

- **状态条冲突**：`「X」：A / B → 只保留一个插件，另一个隐藏状态条`
- **面板冲突**：建议保留常用那个，另一个改 panel id 或停用
- **悬空引用**：`ui.json` 引用了不存在的 panel → 删掉或重装插件
- **疑似重复功能**：两个插件关键词重叠 → 留一个
- **被隐藏的状态条**：想显示就改 ui.json 的 hide 列表

## 使用

- 状态条：`座位治理 3 项` / `座位治理 · 干净 ✓`
- 面板：待治理项数、体检分、清单、**复制清单**
- 没装座位体检插件时显示引导，不报错

## 隐私

- 只读 `seat-doctor-cache.json`；**不改任何插件、不改 ui.json**
- 不联网

## 安装

```sh
dsh plugin --profile web add dsh-go-seat-doctor
dsh plugin --profile web add dsh-go-seat-cleaner
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
