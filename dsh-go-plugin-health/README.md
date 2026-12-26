# 插件体检（dsh-go-plugin-health）

> 出品：岚屿工作室（Lanyu Studio）

dsh-go 原生插件：检查**已安装插件的包完整性**——坏包、缺入口、重复安装，一次扫出来。

## 和「发布体检」的区别

| 插件 | 关注点 |
|---|---|
| `dsh-go-release-lint` | **发布质量**：README 安装命令、敏感文件、description 等作者规范 |
| **本插件** | **运行健康**：包能不能正常加载（入口文件、dshGo 清单、duplicate 安装） |

## 检查项

- `package.json` 能否解析
- `name` / `version`（SemVer）
- 入口 `main` 文件存在
- `dsh.bundle.patch` 声明
- `dshGo` 清单存在
- 目录名与包名一致
- 重复安装（同名包多份）

评分 = 平均分（每项问题扣 10，重复扣 20）。**只读，不修不改。**

## 使用

- 状态条：`插件体检 95分` / `插件体检 80分 · 2异常`
- 面板：健康分、插件数、异常列表（按严重度排序）
- 「重新体检」即时刷新

## 安装

```sh
dsh plugin --profile web add dsh-go-plugin-health
```

## 出处

岚屿工作室（Lanyu Studio）出品。配套：https://github.com/xiaoyuaizaolian/dsh-go-plugins
