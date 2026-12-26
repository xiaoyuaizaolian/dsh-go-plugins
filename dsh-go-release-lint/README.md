# 发布体检（dsh-go-release-lint）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：**给插件作者用的发布前体检**——扫描已装插件包，检查发布质量，给分数和修复建议。市场里 260+ 插件，0 个「生态工具」。

## 体检项

- 必备字段：name / version（精确 SemVer）/ license / description
- 入口 `main` 文件存在
- `dsh.bundle.patch` 声明
- `engines.dsh` 声明
- README 存在且含安装命令 `dsh plugin --profile web add`
- 敏感文件排查（config.json / auth.json / .env / cookie.txt）
- `dshGo.title` 清单

评分 = 100 − 问题数 × 10。**只读扫描，不修改任何插件。**

## 使用

- 状态条：`发布体检 95分` / 有问题时 `98分 · 2个待修`
- 面板：平均分、已装插件数、待修列表（按分数升序，显示前 2 条问题）
- 「重新扫描」按钮即时刷新

## 安装

```sh
dsh plugin --profile web add dsh-go-release-lint
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
