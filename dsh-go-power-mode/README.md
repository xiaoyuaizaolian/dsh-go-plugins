# DSH Go 原生插件合集

> 出品：岚屿工作室（Lanyu Studio）

小鲸鱼系列的 DSH Go 原生插件源码仓库。每个插件都是一个独立的 npm 包，可以通过 DSH Go 内置插件市场安装，也可以直接用 `dsh plugin` 安装。

> 如果这些插件用起来顺手，欢迎给本仓库点一个 ⭐ **Star**。

## 插件列表

| 插件 | npm 包 | 功能 |
|---|---|---|
| [小鲸鱼余额](./dsh-go-whale-balance/README.md) | `dsh-go-whale-balance` | 输入框上方显示 DeepSeek 账户余额，面板查看充值/赠送余额 |
| [小鲸鱼余额 Pro](./dsh-go-whale-balance-pro/README.md) | `dsh-go-whale-balance-pro` | 多 API Key 余额汇总、低余额提醒、今日消耗估算 |
| [剪贴板工具箱](./dsh-go-clipboard-toolbox/README.md) | `dsh-go-clipboard-toolbox` | 识别剪贴板文字并格式化 JSON、Base64、时间戳、提取链接 |
| [二维码工作台](./dsh-go-qr-workbench/README.md) | `dsh-go-qr-workbench` | 文本生成二维码；选 PNG/JPG 图片识别二维码 |
| [番茄钟](./dsh-go-pomodoro/README.md) | `dsh-go-pomodoro` | 输入框上方 25/5 番茄钟倒计时与今日统计 |
| [速记便签](./dsh-go-quick-notes/README.md) | `dsh-go-quick-notes` | 把剪贴板/草稿/AI 回复存成便签，面板中点选放回输入框 |
| [QQ机器人状态](./dsh-go-qq-agent-status/README.md) | `dsh-go-qq-agent-status` | 查看 QQ Agent 在线状态、模型、今日 Token、费用与缓存命中率 |
| [B站追更](./dsh-go-bilibili-follow/README.md) | `dsh-go-bilibili-follow` | 关注的 UP 主有新投稿时提示，面板打开最新视频 |

## 安装

在安装了 DSH Go 的手机上执行：

```sh
dsh plugin --profile web add dsh-go-whale-balance
dsh plugin --profile web add dsh-go-whale-balance-pro
dsh plugin --profile web add dsh-go-clipboard-toolbox
dsh plugin --profile web add dsh-go-qr-workbench
dsh plugin --profile web add dsh-go-pomodoro
dsh plugin --profile web add dsh-go-quick-notes
dsh plugin --profile web add dsh-go-qq-agent-status
dsh plugin --profile web add dsh-go-bilibili-follow
```

也可以在 DSH Go 的「插件市场」里搜索插件名或直接用插件市场安装。

## 使用说明

每个插件的详细用法都在各自目录的 `README.md` 里，常见入口：

- **输入框上方状态条 / 胶囊**：小鲸鱼余额、小鲸鱼余额 Pro、番茄钟、QQ机器人状态、B站追更
- **加号面板**：二维码工作台（生成/识别二维码）、速记便签（记便签）
- **长按 AI 回复**：速记便签（存便签）
- **对话详情 → 插件 / 全部功能**：所有插件的完整面板

需要配置文件的插件：

- 小鲸鱼余额 Pro：`~/.dsh/dsh-go/whale-balance-pro.json`（多账户 API Key、低余额阈值）
- QQ机器人状态：`~/.dsh/dsh-go/qq-agent-status.json`（可选，配置 QQ Agent 地址，默认 `http://127.0.0.1:3210`）
- B站追更：`~/.dsh/dsh-go/bilibili-follow.json`（UP 主 mid 列表，可选 cookie）

> 本仓库只包含源码，**不包含任何 API Key、Cookie 或私人配置**；`node_modules` 会在安装时由 npm 自动安装。

## 许可

MIT License
