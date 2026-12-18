<div align="center">

![Zillionaire v1.0 封面，奶油橙棋盘、骰子、棋子与金币](docs/images/readme-cover.svg)

# 超级地产大亨 · Zillionaire

**掷一颗骰子，买下第一块地，把 15,000 元变成一座值得经营的城市。**

[🎮 在线试玩](https://zillionaire.qwe757600.chatgpt.site/)　·　[📦 下载离线版](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/download/v1.0/zillionaire-v1.0-offline.zip)　·　[📖 完整玩法](docs/RULES.md)　·　[🛠 安装指南](docs/INSTALL.md)

`40 格 3D 棋盘`　 `23 块城市地产`　 `7 个投资项目`　 `24 张事件牌`

</div>

## 🎲 从哪里开始

《超级地产大亨》是一款中文回合制地产桌游。买地、升级和收租可以累积现金，投资项目又有各自的收益方式。新闻、运气、税费和对手的高额租金随时可能打乱计划。**现金达到 50,000 元，或成为场上最后一名未破产的玩家，即可获胜。**

| 想怎么玩 | 选择 | 开始方式 |
| --- | --- | --- |
| 先自己练一局 | **单人模式** | 登录后选棋子颜色，加入 1–3 名电脑。入门、标准、挑战三档可选，支持 1x、2x 和暂停 AI。 |
| 拉好友一起玩 | **好友联机** | 登录后创建房间或输入 8 位房间码。总计 2–4 个座位，空位可补电脑。 |
| 断网也能玩 | **离线单人** | 解压离线 ZIP，在 Edge 或 Chrome 打开 `开始游戏.html`。进度由当前浏览器保存。 |
| 在自己的电脑开服 | **源码版** | 用 Node.js 和 pnpm 启动本机游戏。跨设备分享可使用 Cloudflare 临时隧道。 |

> **试玩登录**　账户 `admin`，密码 `admin123`。同一台电脑模拟两个联机玩家时，可分别使用普通窗口与无痕窗口，或两个独立的浏览器配置。

## 🏙️ 实机预览

![实机截图，展示橙白界面、3D 棋盘、玩家余额、回合操作和地契](docs/images/game-preview.png)

点任意地产格查看地契，卡片会从对应位置抽出，再点同一个格子即可收回。棋盘支持俯视、斜俯视、缩放和镜头跟随。手机上也可以点整个格子，查看卡片时棋盘和侧栏不会被撑开。

## 🏠 第一局怎么玩

1. **开局**。选择棋子颜色，从起点带着 15,000 元出发。单人模式里电脑会自行行动。
2. **掷骰前进**。轮到你时点放大的骰子。骰子翻滚、亮出点数并收回，棋子再沿路线逐格移动。经过或停在起点可得 3,000 元。
3. **处理落点**。无主地契可以购买，自己的城市地产可以升级，落在对手的地产通常要付租金。到新闻或运气格时，从牌扇里抽一张，并按提示结算。
4. **处理欠款**。现金不足时，可以抵押符合条件的城市地产筹资。地契仍归你，赎回后恢复收租。无可抵押地产且仍无力支付时可以宣告破产。
5. **结束回合**。处理完当前事项后，把回合交给下一位。「我的地契」可以查看持有资产，「本局记录」可以查每笔收支。比赛结束后可查看名次、现金和净资产。

### 用沈阳地契看懂租金

沈阳售价 **2,400 元**，一般每升一级花 **1,000 元**。租金随等级变化，只有其他玩家落到该格且满足收租条件时才收取。

| 地产等级 | 空地 | 一级 | 二级 | 三级 |
| :--- | ---: | ---: | ---: | ---: |
| 应收租金 | 200 | 1,200 | 3,000 | 6,500 |

- **建筑公司**让所有者的城市地产从空地升到一级时免费。二、三级仍按地契收费。
- **电视台**在有玩家停到新闻格时，可为符合收奖条件的所有者带来 200 元。
- **监狱**的收租限制只在被送入监狱后生效。正常路过或探访可以收租。

其他投资项目、特殊格、事件、赎回价格和破产处理见完整玩法。 [查阅规则手册](docs/RULES.md)

## 🤝 好友联机

1. **房主建房**。在同一个站点或隧道地址登录，打开「多人模式」并创建房间，复制邀请链接。
2. **好友入房**。打开邀请链接，登录后确认预填的房间码。也可以从「加入房间」手动输入 8 位房间码。
3. **选色和准备**。真人选择不同颜色并点准备。电脑席位默认就绪。共有至少两个座位且真人都准备后，房主可以开始。例如房主加 1 名电脑也可开局。
4. **掉线回房**。回到同一地址和原浏览器会话，从大厅进入「返回联机房间」。若界面显示其他页面或设备正在控制，按提示切回。

联机的骰点、抽牌和资产交易由服务端结算。回合内可以查看地图和他人的地契，行动由当前座位完成。

## 📦 安装与启动

### 离线版 · 双击开玩

1. 下载并**解压** `zillionaire-v1.0-offline.zip`。
2. 用支持 WebGL 2 的浏览器打开 `开始游戏.html`。进入后选择单人模式。
3. 下次用同一浏览器配置打开同一份 HTML，继续原来的离线存档。

[下载离线 ZIP](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/download/v1.0/zillionaire-v1.0-offline.zip) · [查看 v1.0 发行页](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/tag/v1.0)

### 源码版 · 本机运行

推荐 Node.js 24 LTS，项目使用 pnpm 11.25.0。安装 Node.js 和 Git 后，重新打开 PowerShell 或终端。选择源码 ZIP 的话，解压后进入含 `package.json` 的目录，跳过克隆和 `cd` 两行。

```sh
node --version
npm install --global pnpm@11.25.0
pnpm --version
git clone https://github.com/Lucy-xiang-a/zillionaire_game_v1.0.git
cd zillionaire_game_v1.0
pnpm install --frozen-lockfile
pnpm start
```

首次启动会构建游戏、应用 D1 迁移并启动本地 Worker。终端显示地址后，访问 `http://127.0.0.1:8787/`。保持启动窗口运行，用 Ctrl+C 停止。房间数据库保存在 `.wrangler/tunnel-state`，单人存档由浏览器按访问地址保存。

[下载 Node.js](https://nodejs.org/) · [下载 Git](https://git-scm.com/downloads) · [下载源码 ZIP](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/download/v1.0/zillionaire-v1.0-source.zip)

### 一键隧道 · 让好友访问你的本机

1. 安装 cloudflared。Windows 可执行 `winget install --id Cloudflare.cloudflared --exact`，然后重开终端并运行 `cloudflared --version`。
2. 关闭占用 8787 端口的上一份游戏实例。运行 `pnpm start:tunnel`，或者在 Windows 双击 `一键开启隧道.cmd`。
3. 等到终端显示「好友试玩链接（已验证）」。建房后复制邀请，房间会使用本次验证通过的 `trycloudflare.com` 随机域名。房主可以从本机地址操作。
4. 对局期间保持启动窗口和网络连接。每次重启隧道后，把新邀请链接发给好友。

[Cloudflare 安装指引](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) · [完整安装、部署与故障处理](docs/INSTALL.md)

## 💬 常见问题

| 遇到的问题 | 怎么处理 |
| --- | --- |
| 提示 `node`、`pnpm` 或 `cloudflared` 找不到 | 确认安装完成，重新打开终端，运行对应的 `--version` 命令检查 PATH。 |
| 隧道网页打不开 | 先在房主电脑打开 `http://127.0.0.1:8787/`，再确认启动窗口已验证本次的好友链接。重启后使用新域名。 |
| 邀请能打开，但房间码无效 | 检查双方使用同一站点或同一个隧道域名，房间尚未开始且仍有空位。 |
| 单人存档没出现 | 用原来的浏览器配置打开原地址。离线版用同一份文件，正式站、本机地址和每次生成的隧道域名各自保存。 |
| 3D 棋盘加载失败 | 使用近期版本的 Edge 或 Chrome，检查 WebGL 2 和硬件加速，再用棋盘上的重试按钮。 |

## ⚙️ 开发与构建

| 命令 | 用途 |
| --- | --- |
| `pnpm dev` | 启动开发模式。要验证完整本机联机流程，使用 `pnpm start`。 |
| `pnpm test` | 运行规则、AI、事件、页面表现及联机测试。 |
| `pnpm typecheck` | 检查 TypeScript 类型。 |
| `pnpm lint` | 检查 ESLint。 |
| `pnpm build` | 编译网页与 Worker，输出到 `dist/client/` 和 `dist/server/`。 |
| `pnpm build:offline` | 生成 `dist-offline/开始游戏.html`。 |

| 目录 | 内容 |
| --- | --- |
| [`components/game/`](components/game) | 3D 棋盘、骰子、地契浮卡及对局界面。 |
| [`lib/game/`](lib/game) | 棋格、地产数据、规则、事件和 AI。 |
| [`lib/multiplayer/`](lib/multiplayer) · [`lib/server/`](lib/server) | 好友房间、同步与服务端结算。 |
| [`worker/`](worker) · [`drizzle/`](drizzle) | Worker 入口与 D1 数据库迁移。 |

---

<div align="center">

由 **[Lucy-xiang-a](https://github.com/Lucy-xiang-a)** 发布维护

[素材录入说明](lib/game/DATA_NOTES.md) · [音乐署名](public/audio/piano-credits.txt) · [反馈问题](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/issues)

</div>
