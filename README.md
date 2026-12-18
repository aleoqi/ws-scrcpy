<div align="center">

# ws-scrcpy Enhanced

**面向日常主力远程控机深度打磨的 `ws-scrcpy` 全栈增强发行版**  
*A battle-tested enhanced edition of `ws-scrcpy` featuring Native Chinese & Voice IME Direct Input, Apple 2× HiDPI, Fixed 60 FPS, Network-Aware Bitrate, iOS Auto-Reconnect, Screen-Off Streaming, and Seamless Two-Way Clipboard.*

<p>
  <img src="https://img.shields.io/badge/Stream-60%20FPS-0ea5e9?style=for-the-badge" alt="60 FPS" />
  <img src="https://img.shields.io/badge/Apple-2x%20HiDPI%20Retina-6366f1?style=for-the-badge" alt="Apple 2x HiDPI" />
  <img src="https://img.shields.io/badge/Input-Chinese%20IME%20%26%20Voice-10b981?style=for-the-badge" alt="Chinese IME & Voice" />
  <img src="https://img.shields.io/badge/Bitrate-16Mbps%20Wi--Fi%20%2F%207Mbps%204G-f59e0b?style=for-the-badge" alt="Network-Aware Bitrate" />
  <img src="https://img.shields.io/badge/Deploy-Docker%20%2B%20HTTPS-3b82f6?style=for-the-badge" alt="Docker + HTTPS" />
</p>

<br />

<img src="docs/images/hero-banner.jpg" alt="ws-scrcpy Enhanced Hero Showcase" width="100%" />

</div>

<br />

## 功能视觉一览 · Feature Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/ime-voice-bridge.jpg" alt="Windows Chinese IME and Voice Input Direct Bridge" width="100%" />
      <h4 align="center">🀄 Windows 中文输入法 & 豆包语音无感直通</h4>
      <p align="center">
        点击手机输入框，系统候选框自动跟随光标弹出；支持微软拼音 / 搜狗 / 微信输入法及<strong>豆包语音输入法</strong>直接上屏中文，无需手机端装第三方输入法，英文与快捷键仍保持 0ms 原始直通。
      </p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/multi-device-architecture.jpg" alt="Multi-Device 2x HiDPI, Adaptive Bitrate and Screen-Off Streaming" width="100%" />
      <h4 align="center">⚡ 2× HiDPI · 60 FPS · 智能码率 · 物理黑屏省电</h4>
      <p align="center">
        默认关闭手机物理屏幕背光（AMOLED 防烧屏降温），iPhone/iPad/Mac 自动 2× Retina 超清渲染且触控零偏移；Wi-Fi 自动 16 Mbps / 移动网络 7 Mbps，iOS 切后台断线自动无感重连。
      </p>
    </td>
  </tr>
</table>

---

## 为什么选择这个增强版？ · Enhanced vs Upstream

基于 `bnhf/ws-scrcpy`（上游 `NetrisTV/ws-scrcpy`），**无需修改后端或重新编译 APK**，通过纯前端外挂增强脚本（`autofit.js`）+ 最小补丁（`bundle.js`）+ Nginx HTTPS 反代，一次性解决日常远程控机最痛的 7 个问题：

| 体验维度 | 原版 `ws-scrcpy` | `ws-scrcpy Enhanced`（本仓库） |
| :--- | :--- | :--- |
| **中文输入法 / 语音输入** | ❌ 仅支持英文 ASCII 键码，中文与语音输入法无法直接上屏 | ✅ **原生直通**：微软拼音/搜狗/微信/豆包语音直接上屏，候选框跟随点击位置 |
| **画面清晰度（Apple 设备）** | ❌ 默认 `720×720` 包围框，iPhone/iPad/Mac 画面极小发糊 | ✅ **2× HiDPI 超清自适应**：按视口 2× 编码并等比贴合 CSS，触控零偏移 |
| **帧率与流畅度** | ⚠️ 默认 `24 FPS`，滑动掉帧明显 | ✅ **全设备固定 60 FPS**（自动适配与手动 Fit 均锁定 60 帧） |
| **码率与网络适配** | ⚠️ 固定码率，远程卡顿或局域网画质不足 | ✅ **三层智能探测**：Wi-Fi/局域网 `16 Mbps`，移动/远程 `7 Mbps`，支持 RTT 自动切换 |
| **iOS Safari 后台稳定性** | ❌ 切后台再回来常黑屏卡死，需手动强刷 | ✅ **切前台健康自检 + 保活探测 + 自动重连**，工具栏提供一键 `🔄` 重连 |
| **物理屏幕发热与烧屏** | ❌ 投屏期间手机物理屏幕常亮耗电/烧屏 | ✅ **默认黑屏省电串流**（`POWER_MODE_OFF`），工具栏 `🌙/☀️` 一键切换 |
| **剪贴板与 `Ctrl` 热键** | ❌ 单按 `Ctrl` 弹圆形多指控制杆，阻断 `Ctrl+V` | ✅ **去除误触圆环**；`Ctrl+V` 支持 HTTP & HTTPS 直接粘贴，手机复制自动回写 PC |

---

## 核心亮点详解 · Core Highlights

### 1. 🀄 Windows 中文输入法 & 语音输入法原生直通（独家深度优化）
> *Native Chinese IME (Microsoft Pinyin / Sogou / WeChat) & Voice Input (Doubao / iFlytek / Win+H) Direct Bridge*

- **光标跟随隐形输入桥 (`#scrcpy-ime-bridge`)**：在桌面端维护一个符合 Windows TSF/UIA 规范的透明 `<textarea>`，点击手机屏幕内任意输入框时自动跟随定位，Windows 输入法候选框直接贴合在目标输入框附近，无任何突兀弹窗。
- **全路径兼容语音输入法（实测支持豆包输入法）**：同时覆盖 Windows 第三方语音工具的三种注入方式：
  1. **TSF / IME 组合上屏**（`compositionstart` / `compositionend`）→ 零延迟提交；
  2. **`SendInput(KEYEVENTF_UNICODE)` 突发逐字注入** → 内置 `45ms` 微批合并，将整句语音一次性原子上屏；
  3. **剪贴板 + `Ctrl+V` / `WM_PASTE` 上屏** → 借助原生 `paste` 事件直通，**在普通 HTTP `8000` 和 HTTPS `8443` 下均可直接生效**。
- **零延迟英文与快捷键兼容**：英文模式、`Backspace`、`Enter`、方向键及 `Ctrl+A/C/X/Z` 直接透传至底层 `KeyInputHandler`，响应零延迟；拼音组合期内按退格/回车/空格仅作用于候选词，不会误发给手机。
- **防重字队列 & 回声静默**：
  - `120ms` 串行粘贴合并队列，彻底避免高速连打或长语音冲花 Android 剪贴板导致重字；
  - 拦截 `MoreBox.OnDeviceMessage` 与 `device-clipboard` 自身回声，**不抢输入焦点、不刷 Toast 提示、不覆盖电脑原有剪贴板**；
  - 纯触屏移动端（iPhone/iPad）默认关闭自动聚焦，避免误弹系统软键盘；右侧工具栏提供 **`中`/`EN`** 一键开关。

```mermaid
flowchart LR
    A["Windows 中文输入法 / 豆包语音"] -->|"TSF 组合 / Unicode 突发 / Ctrl+V"| B["#scrcpy-ime-bridge<br/>(光标跟随隐形输入桥)"]
    B -->|"45ms 微批合并 + 120ms 串行队列"| C["Scrcpy TYPE_SET_CLIPBOARD<br/>(paste=true)"]
    C --> D["Android 目标输入框<br/>(微信 / Telegram / 全 App 通用)"]
    D -.->|"剪贴板回声自动静默抑制"| B
    A2["英文 / Backspace / Enter / Ctrl+A,C,X,Z"] -->|"0ms 原生键码直通"| D
```

### 2. 📱 苹果设备 2× HiDPI 超清自适应（iPhone / iPad / iPadOS / Mac）
- 自动识别 iPhone、iPad（含 iPadOS 13+ 桌面模式 Safari）与 macOS；
- 按视口逻辑尺寸 **×2（16 像素对齐）** 请求高分辨率编码，同时将 `.video` / `.video-layer` / `.touch-layer` CSS 尺寸精准贴合视口；
- 底层维持 2× Retina 锐利度，触控坐标按实际 `videoSize` 与显示尺寸等比映射，精准无偏移。

### 3. 🚀 全设备固定 60 FPS
- 覆盖原版 `WebCodecsPlayer` 默认 `24 FPS` 上限，首次加载、窗口缩放及手动点击 `Fit` 均锁定 **60 FPS** 丝滑串流。

### 4. 📶 三层智能网络码率自适应（Wi-Fi 16 Mbps / 移动网络 7 Mbps）
- **Layer 1 · Browser Connection API**：支持 `navigator.connection.type` 的浏览器实时区分 `wifi/ethernet`（`16 Mbps`）与 `cellular/saveData`（`7 Mbps`），并监听切网自动热更新；
- **Layer 2 · 私网局域网直连识别（适配 iOS Safari）**：访问 `192.168.x.x` / `10.x.x.x` / `172.16-31.x.x` / `localhost` / `*.local` 直接启用 **`16 Mbps`**；
- **Layer 3 · 远程 / Tailscale 轻量 RTT 探测**：无 Connection API 的远程访问自动发送 2 次极轻量 `HEAD` 探测（最小 RTT ≤ `12ms` 判定为本地高速 Wi-Fi → `16 Mbps`，否则保持 `7 Mbps`）；
- 若用户在右侧 `More` 面板手动调整过码率，自动尊重自定义值不覆盖。

### 5. 🔄 iOS Safari 切后台断线自愈重连 + 一键重连
- 监听 `visibilitychange`、`pageshow`（含 `bfcache` 恢复）、`focus`、`online` 与 WebSocket 断线事件，切回前台自动检查 WebSocket、`touchHandler`、播放器与 `VideoDecoder` 状态；
- 后台挂起 ≥ 5 秒后自动发送 2 字节无感保活探测，迅速冲掉 iOS 半开僵尸连接并自动无感重连（内置 4 秒冷却防死循环，尊重手动点击 `Disconnect`）。

### 6. 🌙 熄屏省电串流 & 键盘自动捕获
- 建立串流后默认下发 Scrcpy 原生 `TYPE_SET_SCREEN_POWER_MODE (POWER_MODE_OFF)` 关闭物理显示屏背光（保持系统唤醒与虚拟 Surface 正常编码，保护 AMOLED 屏幕防烧屏降温）；
- 默认自动开启键盘捕获（`capture_keyboard`）。

### 7. 📋 双向剪贴板同步 & `Ctrl` 多指圆环解冲突
- `bundle.js` 已打补丁，仅在 `Ctrl + 鼠标按键按下拖拽` 时才激活多指手势，彻底消灭单按 `Ctrl` 弹出的圆形控制杆；
- 电脑 `Ctrl+V / Cmd+V` 一键直粘手机，手机端长按「复制」自动同步回写电脑剪贴板（HTTPS `8443` 端口完整支持）。

---

## 工具栏与快捷操作 · Controls Quick Reference

| 控件 / 快捷键 | 功能说明 |
| :--- | :--- |
| **`中` / `EN`**（工具栏） | 切换 Windows 中文/语音输入直通（桌面端默认蓝亮开启；移动端默认关闭） |
| **`🌙` / `☀️`**（工具栏） | 一键切换手机物理屏幕熄屏省电 / 点亮屏幕（默认黑屏省电） |
| **`🔄`**（工具栏） | 手动一键重新连接串流 |
| **`Ctrl+V` / `Cmd+V`** | 直接将电脑剪贴板发送至手机并立即粘贴（桌面端 HTTP / HTTPS 均可用） |
| **`Ctrl+C` / `Cmd+C`** | 手机内复制选中文本并回写电脑剪贴板（推荐 HTTPS `8443`） |

---

## 目录结构 · Repository Structure

```text
.
├── AGENTS.md                             # AI Agent 自动化部署与排错标准手册（一键接管）
├── docs/
│   └── images/
│       ├── hero-banner.jpg               # 项目主视觉演示图
│       ├── ime-voice-bridge.jpg          # 中文输入法 & 语音直通演示图
│       └── multi-device-architecture.jpg # 多端 2× HiDPI / 码率自适应 / 黑屏省电架构图
├── docker-compose.yml                    # ws-scrcpy (HTTP 8000) + Nginx (HTTPS 8443) 双容器编排
├── public/                               # 挂载至容器 /ws-scrcpy/dist/public 的增强前端资源
│   ├── autofit.js                        # 核心增强脚本（中文/语音 IME / HiDPI / 60fps / 码率 / 重连 / 熄屏 / 剪贴板）
│   ├── index.html                        # 注入 autofit.js（带版本号防缓存）
│   ├── bundle.js                         # 已打补丁的 ws-scrcpy 前端核心包
│   ├── main.css                          # 样式表
│   └── ...                               # wasm / worker / 图标静态资源
├── https/
│   └── nginx.conf                        # HTTPS 8443 + WebSocket 反代配置（ssl/ 证书与私钥已 .gitignore）
└── scripts/
    ├── deploy.sh                         # 零交互幂等一键部署脚本（自动检 ADB / 签 SAN 证书 / 启动并验收）
    └── sync-from-live.sh                 # 从宿主机运行目录一键同步最新改动的辅助脚本
```

---

## 快速部署 · Quick Start

### 🤖 方式一：交给 AI Agent 一句话自动部署（最推荐）
本仓库内置 [`AGENTS.md`](AGENTS.md) 标准运行手册与零交互幂等脚本 [`scripts/deploy.sh`](scripts/deploy.sh)。如果你正在使用 **Antigravity / Claude Code / Cursor / Codex / OpenClaw** 等 AI Agent，只需直接复制下面这句话发给它：

```text
请克隆 https://github.com/aleoqi/ws-scrcpy 并按照仓库里的 AGENTS.md 执行 scripts/deploy.sh 部署到当前主机，完成后校验 ADB 设备与 HTTP/HTTPS 状态并把可访问链接发给我。
```

### ⚡ 方式二：命令行一行脚本自动部署（Linux / Armbian / NAS / 树莓派）
```bash
git clone https://github.com/aleoqi/ws-scrcpy.git && cd ws-scrcpy && bash scripts/deploy.sh
```
`scripts/deploy.sh` 会自动完成全部工作（支持幂等重跑）：
- 自动检测宿主机 `adb` 状态并列出在线 Android 设备（不重启已有 ADB 串流）；
- 自动识别宿主机 **局域网 IP + Tailscale IP**，一键签发包含完整 SAN 的自签名 HTTPS 证书（已存在则跳过，加 `--regen-cert` 可重签）；
- 自动兼容 `docker compose` v2 / `docker-compose` v1 启动双容器；
- 自动探活 `HTTP :8000`、`HTTPS :8443` 及 `autofit.js` 注入状态，并直接输出本机 / 局域网 / Tailscale 可用访问地址（仅巡检可运行 `bash scripts/deploy.sh --check-only`）。

### 🛠️ 方式三：手动分步部署
1. **准备 HTTPS 证书**（仅需一次，用于浏览器剪贴板安全上下文）：
   ```bash
   mkdir -p https/ssl
   openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
     -keyout https/ssl/server.key \
     -out https/ssl/server.crt \
     -subj "/CN=ws-scrcpy.local" \
     -addext "subjectAltName=DNS:localhost,DNS:ws-scrcpy.local,IP:127.0.0.1"
   ```
2. **启动容器**（确保宿主机已运行 `adb start-server` 且手机已开启 USB 调试；MIUI / HyperOS 需同时开启「USB 调试（安全设置）」）：
   ```bash
   docker compose up -d
   ```
3. **浏览器打开使用**：
   - **HTTPS 完整功能入口（推荐，完整支持双向剪贴板同步）**：`https://<宿主机IP>:8443/`
   - **HTTP 入口**：`http://<宿主机IP>:8000/`

> [!TIP]
> **🌐 配合 Tailscale 实现随时随地远程控机（强烈推荐）**
>
> 只需在宿主机（如 Armbian / Linux / NAS / 树莓派）与你的电脑、iPhone、iPad 上安装并登录同一个 **[Tailscale](https://tailscale.com/)** 账号，即可**无需公网 IP、无需路由器端口映射**，在世界任何地方通过加密私网直接访问这台手机：
> - 远程访问地址：`https://<宿主机-Tailscale-IP>:8443/`（例如 `https://100.x.x.x:8443/`）
> - **自动码率适配已深度兼容 Tailscale**：外出使用 4G/5G 时自动切换 **`7 Mbps` 流畅低延迟模式**；回到家中连上本地 Wi-Fi 时，即使依然访问 Tailscale IP，内置的极速 RTT 探测（≤ `12ms`）也会自动识别并提速至 **`16 Mbps` 近无损超清模式**！
> - 搭配本版的**默认物理黑屏省电**与 **iOS Safari 断线自动重连**，手机长期插电放在家里即可化身为随时待命的云端实体机。

---

## 致谢 · Credits

- [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy)
- [NetrisTV/ws-scrcpy](https://github.com/NetrisTV/ws-scrcpy)
- [bnhf/ws-scrcpy](https://hub.docker.com/r/bnhf/ws-scrcpy)
