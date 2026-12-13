# ws-scrcpy Enhanced (Apple 2× HiDPI · 60 FPS · Network-Aware Bitrate · iOS Auto-Reconnect)

基于 `bnhf/ws-scrcpy` 的深度增强部署版，面向手机远程投屏、iPhone / iPad Safari 移动端操控及日常低延迟高清晰度使用场景进行了全栈前端改造与 HTTPS 双栈反代封装。

## 核心增强特性

1. **苹果设备 2× HiDPI 超清自适应（iPhone / iPad / iPadOS / Mac）**
   - 自动识别 iPhone、iPad（含 iPadOS 13+ 伪装为 `Macintosh` 的桌面模式 Safari）与 macOS 设备；
   - 按视口逻辑尺寸 **×2（16 像素对齐）** 请求高分辨率视频编码，同时将 `.video` / `.video-layer` / `.touch-layer` CSS 显示尺寸精确贴合回视口；
   - 底层保持 2× Retina 清晰度，且触控坐标按实际 `videoSize` 与 `clientWidth/clientHeight` 等比映射，点位精准无偏移。
2. **全设备固定 60 FPS**
   - 覆盖 `WebCodecsPlayer` 默认的 `24 fps`，无论是自动适配还是手动点击 `Fit`，均固定以 **60 FPS** 串流。
3. **三层智能网络码率自适应（Wi-Fi 16 Mbps / 移动网络 7 Mbps）**
   - **Browser Connection API**：支持 `navigator.connection.type` 的浏览器直接区分 `wifi/ethernet`（`16 Mbps`）与 `cellular/saveData`（`7 Mbps`），并监听网络切换自动热更新；
   - **局域网直连识别（适配 iOS Safari）**：访问私网地址（`192.168.x.x` / `10.x.x.x` / `172.16-31.x.x` / `localhost` / `*.local`）直接启用 **`16 Mbps`**；
   - **远程/Tailscale 极速 RTT 探测**：在无 `navigator.connection` 的浏览器经 Tailscale 或公网访问时，自动发送极轻量 `HEAD` 探测（RTT ≤ 12ms 判定为本地 Wi-Fi → `16 Mbps`，否则保持 `7 Mbps`）；
   - 尊重右侧面板手动调整码率，不覆盖用户自定义值。
4. **iOS Safari 切后台断线自愈重连 + 一键重连按钮**
   - 监听 `visibilitychange`、`pageshow`（含 `bfcache`）、`focus`、`online` 与断线事件，切回前台自动检查 WebSocket 状态、`touchHandler`、播放器状态与 `WebCodecs` `VideoDecoder` 状态；
   - 短暂切后台连接健康时不打断；长时后台导致半开僵尸连接时自动发送 2 字节无感保活探测并在失效时自动刷新恢复；
   - 右侧工具栏新增 **`🔄`** 一键重连按钮；尊重手动点击 `Disconnect` 且内置 4 秒冷却防循环刷新。
5. **熄屏省电串流 & 键盘自动捕获**
   - 默认通过 Scrcpy 原生 `TYPE_SET_SCREEN_POWER_MODE` 关闭手机物理屏幕背光（保留串流与触控），右侧工具栏提供 **`🌙/☀️`** 一键开关；
   - 自动勾选键盘捕获（`capture_keyboard`）。
6. **HTTPS 双向剪贴板同步 & Ctrl 热键解冲突**
   - `bundle.js` 已打补丁消除单独按 `Ctrl` 时触发的多指圆形控制杆，并暴露全局客户端/剪贴板钩子；
   - 在 HTTPS（`8443` 端口）安全上下文下支持 `Ctrl+V / Cmd+V` 直粘手机与手机复制自动回写电脑剪贴板。

## 目录结构

```text
.
├── docker-compose.yml        # ws-scrcpy (HTTP 8000) + Nginx (HTTPS 8443) 双容器编排
├── public/                   # 挂载至容器 /ws-scrcpy/dist/public 的增强前端静态资源
│   ├── autofit.js            # 核心增强脚本（HiDPI / 60fps / 码率自适应 / 自动重连 / 熄屏 / 剪贴板）
│   ├── index.html            # 注入 autofit.js（带版本号防缓存）
│   ├── bundle.js             # 已打补丁的 ws-scrcpy 前端包
│   ├── main.css              # 样式表
│   └── ...                   # wasm / worker / 图标资源
├── https/
│   └── nginx.conf            # HTTPS 8443 + WebSocket 反代配置（ssl/ 证书与私钥已忽略）
└── scripts/
    └── sync-from-live.sh     # 从宿主机运行目录同步最新改动的辅助脚本
```

## 快速部署

1. 生成自签名证书（仅需一次，用于 `8443` HTTPS 剪贴板等安全上下文能力）：
   ```bash
   mkdir -p https/ssl
   openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
     -keyout https/ssl/server.key \
     -out https/ssl/server.crt \
     -subj "/CN=ws-scrcpy.local"
   ```
2. 启动服务（确保宿主机已运行 `adb` 并连接 Android 设备）：
   ```bash
   docker compose up -d
   ```
3. 访问地址：
   - HTTP：`http://<宿主机IP>:8000/`
   - HTTPS（支持原生剪贴板同步）：`https://<宿主机IP>:8443/`
