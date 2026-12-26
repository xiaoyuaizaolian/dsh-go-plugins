# 座位体检（dsh-go-seat-doctor）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：扫描当前已安装插件对**界面座位**的占用情况，体检冲突与闲置，只读、不改任何插件。

## 它解决什么问题

dsh-go 的插件生态已经有 260+ 个，多个插件会争夺同一类「座位」：

- 输入框上方的**状态条**（`composer.strip`）
- **面板**（`panels`：session.tab / features / chat.panel）

装多了之后，常见问题：

- 两个插件用了**相同的 strip id / panel id**（后装的悄悄覆盖前者）
- ui.json 里引用了**已被卸载插件的面板 id**（点了没反应）
- **疑似重复功能**（比如装了三个番茄钟）
- 状态条塞太满，谁也看不见谁

**座位体检**把这些一次性扫出来，给一个健康分和明细清单。

## 体检项

1. 状态条座位冲突（同 id 多插件占用）
2. 面板座位冲突
3. `ui.json` 引用不存在面板（悬空引用）
4. 疑似重复功能（按标题关键词粗判，仅供人工参考）
5. 被 ui.json 隐藏的座位
6. 座位占用分布统计 + 健康分（0–100）

## 使用

- 安装后输入框上方出现「座位体检 ✓ N插件」状态条（有冲突时变 ⚠ 并显示数量）
- 点开面板查看健康分、座位分布、冲突明细、疑似重复清单
- 点「重新体检」即时重扫

## 隐私与安全

- **只读**：只读取插件 `package.json` 与 `ui.json`，从不修改/禁用任何插件
- **本机**：不联网、不需要 API Key
- 结果缓存到 `$DSH_HOME/dsh-go/seat-doctor-cache.json`

## 安装

```sh
dsh plugin --profile web add dsh-go-seat-doctor
```

或在 DSH Go 插件市场搜索「座位体检」。

## 出处

岚屿工作室（Lanyu Studio）出品。配套项目：

- 豆包 Agent（手机本地 OpenAI 网关）：https://github.com/xiaoyuaizaolian/doubao-agent
- 插件合集：https://github.com/xiaoyuaizaolian/dsh-go-plugins
