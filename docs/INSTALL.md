# 安装与启动

| 使用场景 | 需要准备 | 数据保存位置 |
| --- | --- | --- |
| 在网页直接玩 | 现代浏览器和网络连接 | 单人存档在浏览器，联机房间保存在服务器。 |
| 在本机断网玩 | 离线 ZIP 和支持 WebGL 2 的浏览器 | 当前浏览器的本地存储。 |
| 在本机运行源码 | Node.js 24 LTS、pnpm 11.25.0 | 浏览器及项目内的本地 D1 数据。 |
| 让好友访问你的本机 | 上述源码运行环境及 cloudflared | 房主电脑的本地 D1 数据。 |

公开试玩账号为 `admin`，密码为 `admin123`。完成下面任意一种安装方式即可开始。

## 方法一：直接打开离线版

1. 在 [v1.0 发行页](https://github.com/Lucy-xiang-a/zillionaire_game_v1.0/releases/tag/v1.0)下载 `zillionaire-v1.0-offline.zip`，解压后双击 `开始游戏.html`。
2. 用 `admin` / `admin123` 进入，选择「单人模式」。离线版支持与电脑对战，账号、进度和设置由当前浏览器保存。
3. 使用近期版本的 Edge、Chrome 或其他支持 WebGL 2 的现代浏览器。打开同一份解压后的 HTML 文件来继续对局。

## 方法二：安装源码版

**准备**。安装 [Node.js 24 LTS](https://nodejs.org/) 和 [Git](https://git-scm.com/downloads)，随后重新打开终端。在 Windows 上可使用 PowerShell。若下载的是发行页的源代码 ZIP，解压后直接进入含有 `package.json` 的文件夹。

```sh
node --version
npm install --global pnpm@11.25.0
pnpm --version
git clone https://github.com/Lucy-xiang-a/zillionaire_game_v1.0.git
cd zillionaire_game_v1.0
pnpm install --frozen-lockfile
pnpm start
```

启动器依次构建网页、应用 D1 迁移并启动本地 Worker。看到「本机游戏地址」后打开 `http://127.0.0.1:8787/`，使用共享试玩账号 `admin` 和密码 `admin123`。保留启动窗口，使用 Ctrl+C 退出。数据库保存在 `.wrangler/tunnel-state`，再次启动会复用；单人存档还和访问地址、浏览器配置关联。

## 跨设备邀请好友

1. 按 [Cloudflare 安装指引](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)安装 cloudflared。Windows 可用 `winget install --id Cloudflare.cloudflared --exact`。重新打开终端，运行 `cloudflared --version` 确认可用。
2. 退出占用 8787 端口的本地启动，再运行 `pnpm start:tunnel`。Windows 完成依赖安装后也可以双击 `一键开启隧道.cmd`。
3. 等窗口出现「好友试玩链接（已验证）」。登录本机游戏，创建好友房间并点击「复制邀请链接」。好友打开链接登录，确认预填的房间码后加入。两位玩家就绪后由房主开局。

**加入房间的另一种方法**。在同一个站点或同一个隧道地址登录，选择「多人模式」→「加入房间」，输入房主给出的 8 位房间码。房主也可以加入电脑席位。回到原浏览器和原地址登录后，可从「返回联机房间」继续仍在进行的对局。

快速隧道给本机游戏分配临时公网地址。房主需保持启动窗口和网络连接，重启后把新链接发给好友。同一台电脑测试联机时，用两个独立浏览器配置或普通窗口与无痕窗口登录。

如果 cloudflared 已安装但无法找到，可加入 PATH。也可以在 PowerShell 先设置 `$env:CLOUDFLARED_PATH = 'C:\path\to\cloudflared.exe'`，再在同一窗口运行隧道命令。

## 检查与制作安装包

| 操作 | 命令或产物 |
| --- | --- |
| 规则与联机测试 | `pnpm test` |
| 类型检查 | `pnpm typecheck` |
| 编译网页与 Worker | `pnpm build` → `dist/client/` 和 `dist/server/` |
| 重新生成单文件离线版 | `pnpm build:offline` → `dist-offline/开始游戏.html` |

源码版的登录、房间和联机结算使用 Worker 与 D1。部署到自有 Cloudflare 环境时，应在 Wrangler 配置中绑定自己的 D1 为 `DB`，指向 `dist/server/index.js` 和 `dist/client/`，并应用本仓库 `drizzle/` 的迁移。当前公开试玩使用共享账号，适合体验。GitHub Pages 可用于展示静态内容，完整联机由站点、Worker 或本机隧道提供。

## 常见问题

- **`node` 或 `pnpm` 找不到**。检查安装后是否重新打开终端，再执行相应的 `--version` 命令。
- **端口被占用**。关闭上一次启动的游戏或隧道窗口，再运行一次启动命令。
- **好友链接未就绪**。查看启动窗口中的验证结果。好友要使用公网邀请链接，房主可以使用本机地址。
- **3D 棋盘加载失败**。使用支持 WebGL 2 的浏览器，启用浏览器硬件加速，并点击棋盘的重试按钮。
- **本地存档找不到**。回到原来的浏览器配置和地址。联机房间保存在房主服务的数据库中，单人进度由自己的浏览器保存。
- **解压后只看到文件文本**。离线包要打开 `开始游戏.html`，可右键选择用浏览器打开。源码包要进入包含 `package.json` 的目录并使用终端启动。
- **联机房间码提示无效**。请确认房主和好友访问的是同一站点或同一个隧道域名，并确认房间尚有空位、还未开始。
- **安装下载长时间没完成**。确认终端能访问 npm 注册表。网络恢复后在原项目目录重新运行 `pnpm install --frozen-lockfile`。
