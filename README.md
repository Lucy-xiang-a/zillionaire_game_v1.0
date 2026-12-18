<div align="center">

# 🏙️ 超级地产大亨 · Zillionaire

**从起点的 15,000 元出发，在一张 3D 棋盘上经营你的城市资产。**

[在线试玩](https://zillionaire.qwe757600.chatgpt.site/) · [下载 v1.0](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/tag/v1.0) · [详细玩法](docs/RULES.md) · [安装指南](docs/INSTALL.md)

`40 格 3D 棋盘`　`单人挑战`　`2–4 席好友房间`　`离线可玩`

![超级地产大亨实机画面，展示 3D 棋盘、骰子、玩家余额与回合操作](docs/images/game-preview.png)

</div>

## 🎲 游戏简介

《超级地产大亨》是一款中文回合制地产桌游。玩家掷骰走过 **40 个格位**，可以购买和升级 **23 块城市地产**，也可以持有 **7 项投资项目**，利用各自的收益规则安排现金。租金、税费、新闻和运气卡会改变一局的走势。**现金达到 50,000 元，或成为最后一名未破产的玩家，即获胜。**

| 模式 | 适合怎样玩 | 如何进入 |
| --- | --- | --- |
| 单人 | 选择棋子颜色，与 1–3 名电脑对手对战。可选三档难度、切换速度和暂停 AI。 | 登录后选「单人模式」。 |
| 好友联机 | 2–4 个座位，可补电脑。好友各自选色、准备，由房主开局。 | 登录后选「多人模式」，创建或加入房间。 |
| 离线单人 | 下载一次后，在本机浏览器和电脑对战。 | 解压离线包，双击 `开始游戏.html`。 |

统一试玩账号为 **`admin`**，密码为 **`admin123`**。同一台电脑测试两名玩家时，请使用两个独立的浏览器配置，或普通窗口与无痕窗口。

## 🚀 选择启动方式

### 1. 打开网页

登录后直接选择单人或多人。 [进入网页版](https://zillionaire.qwe757600.chatgpt.site/)

### 2. 下载离线包

解压 ZIP，使用近期版本的 Edge 或 Chrome 双击打开 `开始游戏.html`。用原来的浏览器和同一份文件继续单人存档。 [下载离线包](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/download/v1.0/zillionaire-v1.0-offline.zip)

### 3. 从源码启动

安装 Node.js 24 LTS。在 PowerShell 或终端中执行以下命令。如果使用源码 ZIP，解压并进入含有 `package.json` 的目录后，从安装依赖开始。

```sh
npm install --global pnpm@11.25.0
git clone https://github.com/Lucy-xiang-a/zillionaire_game_v1.0.git
cd zillionaire_game_v1.0
pnpm install --frozen-lockfile
pnpm start
```

首次运行会构建页面并初始化本机数据库。终端显示本机地址后，浏览器访问 `http://127.0.0.1:8787/`。保持终端开启，结束时按 Ctrl+C。 [下载源码包](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/download/v1.0/zillionaire-v1.0-source.zip)

### 4. 邀请其他设备上的好友

网页版可以直接创建并分享好友房间。从源码运行时，房主安装 cloudflared，然后运行 `pnpm start:tunnel`。Windows 也可以双击 `一键开启隧道.cmd`。启动前先退出占用 8787 端口的本机实例。

1. 等待终端显示「好友试玩链接（已验证）」。
2. 房主登录并创建房间，点「复制邀请链接」发给好友。
3. 好友在自己的设备打开链接、登录、确认房间码并加入。所有玩家准备后，房主开局。

每次重启临时隧道后，分享新生成的链接。安装 cloudflared、保存进度和常见故障处理见完整指南。 [安装与联机指南](docs/INSTALL.md)

## 🏠 一回合怎么玩

1. **掷骰**。点击棋盘中央的骰子，等它收回后棋子会逐格移动。
2. **处理落点**。买入无主地契、升级自己的地产、支付租金，或抽取新闻和运气卡。
3. **检查资金**。点地图上的格子查看卡面，或从「我的地契」管理持有资产。遇到债务可按界面提示抵押地产。
4. **结束回合**。完成本轮操作后交给下位玩家。 [完整规则与特殊格说明](docs/RULES.md)

## 🛠️ 开发与构建

| 操作 | 命令 |
| --- | --- |
| 跑规则和联机测试 | `pnpm test` |
| 检查类型 | `pnpm typecheck` |
| 构建网页和 Worker | `pnpm build` |
| 生成单文件离线版 | `pnpm build:offline` |

规则在 `lib/game`，联机同步和结算在 `lib/multiplayer` 与 `lib/server`，3D 棋盘在 `components/game`。源码版联机依赖 Worker 和 D1。 [素材录入说明](lib/game/DATA_NOTES.md) · [音乐署名](public/audio/piano-credits.txt)
