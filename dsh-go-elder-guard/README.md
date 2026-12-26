# 长辈守护（dsh-go-elder-guard）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：与「长辈模式」配套的**防骗守护卡**——把 5 条最重要的安全守则整理成一张可复制的提示卡。

## 为什么做

长辈模式解决「怎么把 AI 调到大字慢讲」；这个插件解决「给长辈用 AI 时怎么防骗」——把常见诈骗话术（验证码、转账、中奖、安全账户）做成一张卡，贴在长辈手机旁或发到家庭群。

## 功能

- **守护要点 5 条**：验证码/密码/银行卡号不给人、转账先问子女、陌生链接不点、中奖/退款/安全账户是骗局、拿不准就问 AI
- **读取** `elder-mode.json`（若装了 `dsh-go-elder-mode`）：显示守护对象与配置状态
- **状态条**：`长辈守护 · 爸妈` / `长辈守护 · 待配置`
- **复制提示卡**：一键复制全部要点，发给长辈或贴备忘录

## 隐私

- 只读本地 `elder-mode.json`，不联网，不上传

## 安装

```sh
dsh plugin --profile web add dsh-go-elder-mode
dsh plugin --profile web add dsh-go-elder-guard
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
