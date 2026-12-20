# 小鲸鱼余额（dsh-go-whale-balance）

dsh-go 原生插件：在输入框上方显示 DeepSeek 账户余额（状态条），点开可看总余额、充值余额、赠送余额、币种、状态，并可刷新。

## 数据来源

DeepSeek 官方余额接口：`GET https://api.deepseek.com/user/balance`

API Key 读取顺序：

1. 环境变量 `DEEPSEEK_API_KEY`
2. 本插件目录下 `config.json` 的 `apiKey`（可选 `baseUrl`）
3. 本机 QQ Agent 配置 `data/config.json` 的 `api.apiKey`（仅当 `api.baseUrl` 包含 `deepseek`）

插件不会保存或显示 Key；余额每 5 分钟自动刷新一次，面板里点「刷新」会立即重读。

## 安装（本机）

```sh
dsh plugin --profile web add dsh-go-whale-balance
```

安装后在 dsh-go 输入框上方看到「小鲸鱼余额 ¥5.52」；点它打开面板。
