# 小鲸鱼余额 Pro（dsh-go 原生插件）

`dsh-go-whale-balance` 的增强版：支持**多个 DeepSeek API Key 汇总**、**低余额提醒**、**今日消耗估算**。

> 它是独立插件，不会替换基础版「小鲸鱼余额」；同时安装会看到两个余额条，如果只想留一个，把另一个禁用即可。

## 配置（多账户）

配置文件路径：

```
$DSH_HOME/dsh-go/whale-balance-pro.json
```

默认即：

```
~/.dsh/dsh-go/whale-balance-pro.json
```

示例：

```json
{
  "accounts": [
    { "name": "主号", "apiKey": "sk-你的第一个DeepSeekKey", "baseUrl": "https://api.deepseek.com" },
    { "name": "备用", "apiKey": "sk-你的第二个DeepSeekKey", "baseUrl": "https://api.deepseek.com" }
  ],
  "lowBalance": 5,
  "refreshMinutes": 10
}
```

- `accounts`：可以填多个；`name` 显示在面板里；`apiKey` 必填；`baseUrl` 可省略。
- `lowBalance`：任一账户余额低于这个数字时，状态条变成「余额低 ¥x」并显示警告色。
- `refreshMinutes`：自动刷新间隔（默认 10 分钟，最少 1 分钟）。
- 保存后重启引擎或下次刷新生效。

### 不填配置也能用

如果配置文件不存在或没有有效 `apiKey`，插件会回退：
1. 环境变量 `DEEPSEEK_API_KEY`
2. 本机 QQ Agent 配置 `/sdcard/deepseek/QQagent/data/config.json` 里的 `api.apiKey`（仅当它是 DeepSeek 官方地址时）

> 发布到 npm 后，普通用户建议用配置文件或环境变量；不会把 Key 打印到日志或界面。

## 在哪里看到它

- **输入框上方状态条**：`小鲸鱼Pro ¥12.34`；有账户低于阈值时显示 `余额低 ¥3.20`（警告色）。
- 点状态条打开面板；也可以在「全部功能」/「对话详情 → 插件」里打开「小鲸鱼余额 Pro」。

## 面板内容

- **合计余额**：所有可读账户的总和（CNY 优先；没有 CNY 时按首个币种汇总）
- **今日消耗（估算）**：根据当天余额变化估算；充值/加钱会自动抬高基准，避免把充值算成负数
- **账户数**：参与汇总的账户数量
- **低余额阈值**
- **状态**：余额正常 / 有账户余额偏低 / 未配置
- 各账户明细（失败会标「读取失败」）
- 刷新按钮：立即重新请求所有账户

状态条和面板每 `refreshMinutes` 分钟自动刷新一次。

## 说明与限制

- 数据源：DeepSeek 官方 `GET https://api.deepseek.com/user/balance`。
- 今日消耗只是**估算**：以首次读取的余额为基线；充值会使基线相应调整；换天后自动重新起算。
- 不同币种时合计只汇总 CNY 账户；没有 CNY 时取首个币种合计（面板账户明细会显示各自币种）。
- 不保存任何余额快照历史，只存当天基线与最后值于 `$DSH_HOME/dsh-go/whale-balance-pro-state.json`。
- 不联网到其他服务；不会上传 Key；请勿把含 Key 的配置文件分享给别人。

## 安装

```sh
dsh plugin --profile web add dsh-go-whale-balance-pro
```
