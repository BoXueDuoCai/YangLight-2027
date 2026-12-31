# 羊光2027 · Yanglight 2027

> **未来已来，喜气羊羊 · 把 2026 照亮，向羊年出发**
> 
> The future has arrived — light up 2026 and set sail for the Year of the Goat.

**[中文](#中文)** ｜ **[English](#english)**

---

## 中文

### 简介

「羊光2027」是一个跨年主题网站：看倒计时、放烟花、写愿望、领羊签、做祝福卡，陪你从 **2026 年 12 月 31 日跨年夜**走进 2027，并迎接 **2027 年 2 月 6 日的农历羊年春节**。

整个网站只有 **一个 HTML 文件**（样式、脚本、图案全部内嵌，不依赖任何外部资源），既可以放在 GitHub Pages 这类静态托管上直接使用，也可以搭配附带的零依赖 Node.js 服务端，变成所有人共享的多人留言墙。

在线体验：<https://yanglight-2027-z367.zai.site>

### 功能

- **倒计时**：主倒计时到 2027 年 1 月 1 日 00:00（按访问者所在时区），同时显示羊年春节倒计时。页面会随日期自动切换：元旦当天显示「元旦已至」，初一到十五显示「新年已至 · 大年初几」，正月十六起开始倒数下一个跨年夜。
- **羊愿墙**：写下一句新年愿望挂上墙，可以点亮（点赞）别人的愿望，也可以随机点亮一个。自己写的愿望可以随时编辑和删除。
- **跨年烟花**：点击夜空任意位置发射烟花，烟花可以炸成「羊」「2027」「福」三个图案；支持全屏模式和音效开关。
- **羊年签**：108 支签，全部是上上签或上签，每支都有签诗、解签、幸运色、幸运数字、宜和忌，可以保存成图片。手机摇一摇也能抽签。**羊年签仅供娱乐，不构成任何运势预测。**
- **年度关键词**：输入 3 个词，生成专属的 2027 年度关键词海报。
- **祝福卡**：4 款风格，祝福语可以自己修改，收件人和落款不限字数，生成 1080×1440 的高清图片。
- **全球跨年**：同时查看 12 个城市的当地时间，看 2027 年如何一个时区一个时区地到来。
- **日夜配色**：白天（6:00–18:00）自动使用红色系，夜晚使用暗色系，也可以在右上角手动切换。
- **趣味进度条**：「刘德华解冻倒计时」，从 2026 年大年初一算到 2027 年除夕。
- **多人模式专属**：页脚显示访客数和浏览次数；支持全站定时公告。

### 部署方式一：纯静态托管（不需要服务器）

1. 把仓库根目录的 `index.html` 上传到 GitHub 仓库。
2. 在仓库的 **Settings → Pages** 中选择「Deploy from a branch」，分支选 `main`，目录选 `/ (root)`。
3. 等待一两分钟即可访问。

这种方式下，羊愿墙为「本机模式」：愿望只保存在访问者自己的浏览器里，别人看不到。其他功能全部可用。也可以直接把 `index.html` 发给朋友，双击用浏览器打开。

### 部署方式二：带服务器（多人羊愿墙）

需要 **Node.js 18 或更高版本**。服务端没有任何第三方依赖，不需要执行 `npm install`。

```bash
node server.js            # 默认端口 3000，打开 http://localhost:3000
PORT=8080 node server.js  # 指定端口
```

同一个 `index.html` 会自动识别是否有服务端：有，就进入「多人羊愿墙」；没有，就退回「本机模式」。

可选的环境变量：

| 变量 | 作用 |
|---|---|
| `PORT` | 监听端口，默认 `3000` |
| `ADMIN_TOKEN` | 管理口令，用于登录管理后台 |
| `REQUIRE_APPROVAL` | 设为 `1` 时，首次启动默认开启「先审核后展示」；之后可以在后台随时切换 |
| `DATA_DIR` | 数据目录，默认是 `server.js` 旁边的 `data/` |

示例：

```bash
ADMIN_TOKEN=换成你自己的口令 node server.js
```

### 管理后台

打开 `http://你的地址/admin.html` 并输入管理口令，可以：

- **留言审核**：通过或删除留言。开启审核后，新留言和修改过的留言需要先通过才会显示。
- **站点设置**：随时打开或关闭「先审核后展示」。
- **全站公告**：设置公告内容和起止时间，到点后自动显示在所有访客的页面顶部，到期自动消失。
- **羊年签**：添加、修改、删除签文，对所有访客立即生效。

如果托管平台不能设置环境变量，可以在 `server.js` 旁边放一个 `admin-token.hash` 文件，里面只保存口令的哈希值（格式为「盐:哈希」），服务器会用它来校验。

### 数据与隐私

- 留言、审核开关、公告、羊年签的改动和访问统计，全部保存在 `data/db.json` 一个文件里，备份或迁移就是复制这个文件。
- 访问统计只记录浏览器随机生成的一个编号的哈希值，不保存 IP、姓名等任何个人信息。
- 服务端会校验每条留言：40 字以内，过滤敏感词，拒绝链接和长数字；同一个 IP 两次留言至少间隔 5 秒、每小时最多 30 条。这些措施只能挡住最基本的刷屏，公开上线建议同时开启审核。
- 如果托管平台会在重启后清空数据（部分免费平台如此），请把 `DATA_DIR` 指向持久化目录，或定期备份 `data/db.json`。

### 自定义

- **二维码**：祝福卡默认不带二维码。有了自己的域名后，在 `index.html` 中搜索 `siteUrl: ''`，把域名填进引号，祝福卡和海报上就会自动出现指向首页的二维码。
- **羊年签**：多人模式下，默认签文在 `sticks-default.json`，也可以在后台修改；纯静态模式下，签文内嵌在 `index.html` 中。
- **配色**：在 `index.html` 顶部的 `:root`（夜晚）和 `html[data-theme="day"]`（白天）中修改 CSS 变量。
- **敏感词**：在 `index.html` 和 `server.js` 中各有一份 `BAD` 列表，可以自行增删。

### 文件结构

| 文件 | 说明 |
|---|---|
| `index.html` | 整个网站，样式、脚本和图案全部内嵌在这一个文件里 |
| `server.js` | 多人羊愿墙服务端：留言、点赞、访问统计、公告、羊年签和管理接口 |
| `admin.html` | 管理后台 |
| `sticks-default.json` | 108 支羊年签的默认内容 |
| `package.json` | 只提供 `npm start` 命令，没有任何依赖 |
| `.gitignore` | 忽略 `data/` 等本地文件 |

---

## English

### About

**Yanglight 2027** (羊光2027) is a New Year website for counting down, launching fireworks, writing wishes, drawing fortune sticks and making greeting cards — from **New Year's Eve 2026** into 2027, and on to the **Lunar New Year of the Goat on February 6, 2027**.

The whole site is **a single HTML file** (all styles, scripts and artwork are embedded, with no external resources). Use it on any static host such as GitHub Pages, or pair it with the bundled zero-dependency Node.js server to turn the wish wall into one shared by everyone.

Live demo: <https://yanglight-2027-z367.zai.site>

### Features

- **Countdowns**: a main countdown to 00:00 on January 1, 2027 (in the visitor's time zone) plus a countdown to the Lunar New Year. The page changes with the calendar: "New Year's Day is here" on January 1, "New Year has arrived · Day N of the lunar month" from the first to the fifteenth day, and a countdown to the next New Year's Eve from the sixteenth day onward.
- **Wish wall**: post a New Year wish, light up (like) other people's wishes, or light up one at random. You can edit or delete your own wishes at any time.
- **Fireworks**: click anywhere in the night sky to launch fireworks that bloom into the shapes 羊 (goat), 2027 or 福 (fortune), with a full-screen mode and a sound toggle.
- **Fortune sticks**: 108 sticks — all either "supreme good fortune" or "good fortune" — each with a poem, an interpretation, a lucky color, a lucky number, things to do and things to avoid. Save them as images, or shake your phone to draw one. **The fortune sticks are for entertainment only and are not fortune-telling.**
- **Keyword of the year**: type three words and get a personal 2027 keyword poster.
- **Greeting cards**: four styles with editable greetings, unlimited recipient and sender names, exported as 1080×1440 images.
- **Around the world**: see the local time in 12 cities and watch 2027 arrive time zone by time zone.
- **Day and night themes**: a red theme by day (06:00–18:00) and a dark theme by night, switchable by hand in the top-right corner.
- **A fun progress bar**: the "Andy Lau thaw countdown", from Lunar New Year's Day 2026 to New Year's Eve 2027.
- **Multi-user mode only**: visitor and page-view counts in the footer, and scheduled site-wide announcements.

### Option 1: static hosting (no server)

1. Upload `index.html` to the root of a GitHub repository.
2. Under **Settings → Pages**, choose "Deploy from a branch", the `main` branch and the `/ (root)` folder.
3. Wait a minute or two, and the site is live.

In this mode the wish wall runs in "local mode": wishes are stored only in each visitor's own browser. Everything else works. You can also simply send `index.html` to a friend and open it by double-clicking.

### Option 2: with the server (shared wish wall)

Requires **Node.js 18 or later**. The server has no third-party dependencies, so there is nothing to install.

```bash
node server.js            # port 3000 by default; open http://localhost:3000
PORT=8080 node server.js  # use another port
```

The same `index.html` detects whether the server is there: with it, the wall is shared by everyone; without it, it falls back to local mode.

Optional environment variables:

| Variable | Purpose |
|---|---|
| `PORT` | Port to listen on, `3000` by default |
| `ADMIN_TOKEN` | Admin password for the admin panel |
| `REQUIRE_APPROVAL` | Set to `1` to start with "approve before publishing" on by default; it can be switched in the admin panel at any time |
| `DATA_DIR` | Data directory, `data/` next to `server.js` by default |

Example:

```bash
ADMIN_TOKEN=choose-your-own-password node server.js
```

### Admin panel

Open `http://your-host/admin.html` and enter the admin password to:

- **Moderate wishes**: approve or delete them. With approval on, new and edited wishes stay hidden until approved.
- **Site settings**: switch "approve before publishing" on or off at any time.
- **Announcements**: set the text and the start and end time; the announcement appears at the top of every visitor's page when it starts and disappears when it ends.
- **Fortune sticks**: add, edit or delete sticks; the change applies to every visitor immediately.

If your host does not let you set environment variables, place an `admin-token.hash` file next to `server.js` that contains only a hash of the password (in the form `salt:hash`). The server uses it to verify the password.

### Data and privacy

- Wishes, the approval switch, announcements, stick changes and visit statistics are all stored in a single file, `data/db.json`. Back up or migrate by copying that file.
- Visit statistics store only the hash of a random ID generated by the browser. No IP addresses, names or other personal data are stored.
- The server validates every wish: 40 characters at most, a banned-word filter, and no links or long digit strings. Each IP address can post at most once every 5 seconds and 30 times per hour. These measures only stop the simplest spam, so turn on approval for a public launch.
- If your host wipes data on restart (some free plans do), point `DATA_DIR` at persistent storage or back up `data/db.json` regularly.

### Customizing

- **QR code**: greeting cards have no QR code by default. Once you own a domain, search `index.html` for `siteUrl: ''` and put the domain inside the quotes; a QR code linking to your home page then appears on cards and posters.
- **Fortune sticks**: in multi-user mode the defaults live in `sticks-default.json` and can also be edited in the admin panel; in static mode they are embedded in `index.html`.
- **Colors**: edit the CSS variables in `:root` (night) and `html[data-theme="day"]` (day) at the top of `index.html`.
- **Banned words**: there is a `BAD` list in both `index.html` and `server.js` that you can extend.

### Files

| File | Description |
|---|---|
| `index.html` | The whole site, with all styles, scripts and artwork embedded |
| `server.js` | Server for the shared wish wall: wishes, likes, visit statistics, announcements, fortune sticks and admin APIs |
| `admin.html` | Admin panel |
| `sticks-default.json` | The 108 default fortune sticks |
| `package.json` | Provides the `npm start` command; no dependencies |
| `.gitignore` | Ignores `data/` and other local files |
