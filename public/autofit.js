/**
 * ws-scrcpy Comprehensive Enhancer
 * 1. Auto-Fit + Apple HiDPI (2x) + Fixed 60 FPS + Network-Aware Bitrate:
 *    - Automatically adjusts video stream bounds to viewport size on launch and window resize.
 *    - Detects Apple devices (iPhone / iPad / iPadOS / Mac) and scales stream resolution by 2x
 *      while fitting CSS display size cleanly inside the viewport (Retina sharp + accurate touch).
 *    - Fixes stream maxFps to 60 FPS across all devices.
 *    - Detects Wi-Fi/LAN vs Mobile/Remote network:
 *      * Wi-Fi / LAN: 16 Mbps (16777216 bps) for near-lossless sharpness.
 *      * Mobile / Remote: ~7 Mbps (7340032 bps) for smooth low-latency streaming.
 * 2. Keyboard Auto-Capture: Keyboard input is captured and enabled by default upon opening.
 * 3. Default Black Screen Streaming: Physical phone display is turned off by default (power saving / privacy),
 *    with a one-click toggle button added to the toolbar to turn the screen on/off anytime.
 * 4. Two-Way Clipboard Synchronization:
 *    - Ctrl+V / Paste: Intercepted cleanly, sends PC clipboard to phone with immediate paste (works on HTTPS & HTTP).
 *    - Phone copy: Dispatched via device-clipboard event and written to PC clipboard.
 * 5. Hotkey Deconfliction: Pure Ctrl key press never displays the multi-touch circle.
 * 6. Native Windows Chinese IME & Voice Input Bridge (微软拼音 / 搜狗 / 微信 / 豆包语音输入法):
 *    - Maintains an invisible UIA/TSF-compliant focused textarea positioned at the last clicked spot on the phone.
 *    - Supports IME composition, direct Unicode/SendInput voice dictation, and clipboard-paste voice dictation.
 *    - Serializes Scrcpy TYPE_SET_CLIPBOARD(paste=true) injection and suppresses self-clipboard echoes.
 */
(function () {
  'use strict';

  const FIXED_MAX_FPS = 60;
  const APPLE_RESOLUTION_SCALE = 2;
  const MOBILE_BITRATE = 7340032;   // ~7 Mbps (mobile / remote network)
  const WIFI_BITRATE = 16777216;    // 16 Mbps (Wi-Fi / local LAN)
  const LAN_RTT_THRESHOLD_MS = 12;  // <= 12ms RTT over Tailscale indicates local home Wi-Fi

  function isAppleDevice() {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    // iPhone / iPod / iPad (classic UA)
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    // iPadOS 13+ desktop Safari reports Macintosh UA with touch points > 1
    if ((/Macintosh/i.test(ua) || platform === 'MacIntel') && navigator.maxTouchPoints > 1) return true;
    // macOS Apple devices
    if (/Macintosh|Mac OS X/i.test(ua) || /^Mac/i.test(platform)) return true;
    return false;
  }

  function getResolutionScale() {
    return isAppleDevice() ? APPLE_RESOLUTION_SCALE : 1;
  }

  function isPrivateLanHost(hostname) {
    if (!hostname) return false;
    const h = hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || h.endsWith('.local')) {
      return true;
    }
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
    return false;
  }

  // Network profile state (updated synchronously via Connection API / LAN check, and optionally via fast RTT probe)
  let rttProbeResult = null; // null | 'wifi' | 'mobile'
  let rttProbeInFlight = false;

  function detectNetworkProfile() {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const hostname = (window.location && window.location.hostname) || '';

    // Layer 1: Explicit Network Information API (Android / Chrome / Edge)
    if (conn) {
      if (conn.saveData === true || conn.type === 'cellular') {
        return { mode: 'mobile', label: '移动网络', bitrate: MOBILE_BITRATE, mbps: 7, source: 'connection-api' };
      }
      if (conn.type === 'wifi' || conn.type === 'ethernet') {
        return { mode: 'wifi', label: 'Wi-Fi', bitrate: WIFI_BITRATE, mbps: 16, source: 'connection-api' };
      }
    }

    // Layer 2: Private LAN direct access (100% reliable on iPhone / iPad Safari)
    if (isPrivateLanHost(hostname)) {
      return { mode: 'wifi', label: '局域网 Wi-Fi', bitrate: WIFI_BITRATE, mbps: 16, source: 'lan-host' };
    }

    // Layer 3: Remote/Tailscale on browsers without navigator.connection.type (e.g. iOS Safari)
    if (rttProbeResult === 'wifi') {
      return { mode: 'wifi', label: 'Wi-Fi (低延迟)', bitrate: WIFI_BITRATE, mbps: 16, source: 'rtt-probe' };
    }
    return { mode: 'mobile', label: '移动/远程网络', bitrate: MOBILE_BITRATE, mbps: 7, source: rttProbeResult ? 'rtt-probe' : 'remote-default' };
  }

  const initialNet = detectNetworkProfile();
  console.log(
    `[ws-scrcpy-enhancer] Enhancer script loaded (Apple=${isAppleDevice()}, scale=${getResolutionScale()}x, fixedFps=${FIXED_MAX_FPS}, net=${initialNet.label}/${initialNet.mbps}Mbps [${initialNet.source}]).`
  );

  // ==========================================
  // Toast Notification UI
  // ==========================================
  function showToast(message, isError = false) {
    let container = document.getElementById('scrcpy-enhancer-toast');
    if (!container) {
      container = document.createElement('div');
      container.id = 'scrcpy-enhancer-toast';
      container.style.cssText =
        'position: fixed; top: 16px; left: 50%; transform: translateX(-50%); ' +
        'z-index: 99999; pointer-events: none; transition: opacity 0.3s ease, transform 0.3s ease;';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.style.cssText =
      'background: ' + (isError ? 'rgba(220, 38, 38, 0.9)' : 'rgba(17, 24, 39, 0.92)') + '; ' +
      'color: #ffffff; padding: 8px 18px; border-radius: 20px; font-size: 13px; font-weight: 500; ' +
      'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; ' +
      'box-shadow: 0 4px 14px rgba(0,0,0,0.35); backdrop-filter: blur(10px); margin-bottom: 8px; ' +
      'opacity: 0; transform: translateY(-8px); transition: all 0.25s ease; text-align: center;';
    toast.innerText = message;
    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    });

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-8px)';
      setTimeout(() => {
        if (toast.parentElement) toast.parentElement.removeChild(toast);
      }, 300);
    }, 2000);
  }

  // ==========================================
  // 1. Auto-Fit + Apple 2x HiDPI + Fixed 60 FPS Logic
  // ==========================================
  let initialFitDone = false;
  let initialFitApplied = false;
  let initialFeaturesDone = false;
  let hooksAttached = false;
  let userCustomizedBitrate = false;
  let scheduled = false;
  let resizeTimer = null;
  let isPhoneScreenOff = false;

  // IME / Voice bridge state (declared early to avoid TDZ before tryInitialSetup)
  function isTouchOnlyMobile() {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    if (/iPhone|iPod|Android|Mobile/i.test(ua)) return true;
    if ((/Macintosh/i.test(ua) || platform === 'MacIntel') && navigator.maxTouchPoints > 1) return true;
    return false;
  }

  let imeBridgeEnabled = !isTouchOnlyMobile();
  let imeBridgeEl = null;
  let imeBridgeInitialized = false;
  let imeIsComposing = false;
  let imeFlushTimer = null;
  const imeSwallowedCodes = new Set();
  const recentImeInjections = []; // { text, ts }
  const IME_ECHO_WINDOW_MS = 3500;
  const IME_PASTE_INTERVAL_MS = 120;

  let imePendingText = '';
  let imeQueueTimer = null;
  let imeLastSentAt = 0;

  function getElements() {
    const buttons = Array.from(document.querySelectorAll('button'));
    const fitBtn = buttons.find((b) => b.innerText.trim() === 'Fit');
    const changeBtn = buttons.find((b) => b.innerText.trim() === 'Change video settings');
    const spoilerCheckbox = document.querySelector('.more-box .spoiler input[type="checkbox"]');
    const video = document.querySelector('.device-view video');
    const canvas = document.querySelector('.device-view canvas');
    const toolbar = document.querySelector('.control-buttons-list');
    const kbInput = document.querySelector('input[id*="capture_keyboard"]');

    return { fitBtn, changeBtn, spoilerCheckbox, media: video || canvas, toolbar, kbInput };
  }

  function isDrawerManuallyOpen() {
    const spoilerCheckbox = document.querySelector('.more-box .spoiler input[type="checkbox"]');
    return spoilerCheckbox ? spoilerCheckbox.checked : false;
  }

  function getViewportAvailableSize() {
    const toolbar = document.querySelector('.control-buttons-list');
    const toolbarW = toolbar ? Math.ceil(toolbar.getBoundingClientRect().width) : 0;
    const availW = Math.max(16, Math.floor(document.body.clientWidth - toolbarW));
    const availH = Math.max(16, Math.floor(document.body.clientHeight));
    return { availW, availH };
  }

  function getTargetBounds() {
    const { availW, availH } = getViewportAvailableSize();
    const scale = getResolutionScale();
    const width = Math.max(16, (availW * scale) & -16);
    const height = Math.max(16, (availH * scale) & -16);
    return { width, height, scale, availW, availH };
  }

  /**
   * Scales CSS display size of .video / .video-layer / .touch-layer to fit the CSS viewport
   * while preserving the full high-DPI (e.g. 2x on Apple) backing pixel resolution & exact touch mapping.
   */
  function fitDisplayToViewport() {
    const videoContainer = document.querySelector('.device-view .video');
    const videoLayer = document.querySelector('.device-view .video-layer');
    const touchLayer = document.querySelector('.device-view .touch-layer');
    if (!videoContainer || !videoLayer) return;

    let videoW = 0;
    let videoH = 0;
    const player = window.scrcpyMoreBox && window.scrcpyMoreBox.player;
    const screenInfo = player && typeof player.getScreenInfo === 'function' ? player.getScreenInfo() : null;
    if (screenInfo && screenInfo.videoSize && screenInfo.videoSize.width > 0 && screenInfo.videoSize.height > 0) {
      videoW = screenInfo.videoSize.width;
      videoH = screenInfo.videoSize.height;
    } else if (videoLayer instanceof HTMLVideoElement) {
      videoW = videoLayer.videoWidth;
      videoH = videoLayer.videoHeight;
    } else {
      videoW = videoLayer.width || 0;
      videoH = videoLayer.height || 0;
    }

    if (!videoW || !videoH) return;

    const { availW, availH } = getViewportAvailableSize();
    const cssScale = Math.min(1, availW / videoW, availH / videoH);
    const dispW = Math.max(1, Math.floor(videoW * cssScale));
    const dispH = Math.max(1, Math.floor(videoH * cssScale));

    videoContainer.style.width = dispW + 'px';
    videoContainer.style.height = dispH + 'px';

    videoLayer.style.width = dispW + 'px';
    videoLayer.style.height = dispH + 'px';
    videoLayer.style.transform = '';

    if (touchLayer) {
      touchLayer.style.width = dispW + 'px';
      touchLayer.style.height = dispH + 'px';
    }

    const moreBox = document.querySelector('.more-box');
    if (moreBox) {
      const boxW = Math.max(220, Math.min(dispW, availW) - 20);
      moreBox.style.width = boxW + 'px';
      moreBox.style.maxHeight = Math.max(200, availH - 16) + 'px';
      moreBox.style.overflowY = 'auto';
    }
  }

  function applyRecommendedStreamInputs() {
    const moreBox = window.scrcpyMoreBox;
    if (!moreBox) return null;

    const { width, height, scale } = getTargetBounds();
    const net = detectNetworkProfile();

    if (moreBox.maxWidthInput) {
      moreBox.maxWidthInput.value = String(width);
    }
    if (moreBox.maxHeightInput) {
      moreBox.maxHeightInput.value = String(height);
    }
    if (moreBox.maxFpsInput) {
      moreBox.maxFpsInput.value = String(FIXED_MAX_FPS);
    }
    if (moreBox.bitrateInput && !userCustomizedBitrate) {
      moreBox.bitrateInput.value = String(net.bitrate);
    }

    return { width, height, scale, maxFps: FIXED_MAX_FPS, bitrate: net.bitrate, net };
  }

  function isStreamAlreadyAtTarget(target) {
    const player = window.scrcpyMoreBox && window.scrcpyMoreBox.player;
    if (!player || typeof player.getVideoSettings !== 'function') return false;
    const cur = player.getVideoSettings();
    if (!cur || !cur.bounds) return false;
    const bitrateOk = userCustomizedBitrate || cur.bitrate === target.bitrate;
    return (
      cur.bounds.width === target.width &&
      cur.bounds.height === target.height &&
      cur.maxFps === target.maxFps &&
      bitrateOk
    );
  }

  async function probeRemoteNetworkRtt() {
    if (rttProbeInFlight) return;
    const current = detectNetworkProfile();
    // Skip RTT probe if Connection API or private LAN host already gave a definitive answer
    if (current.source === 'connection-api' || current.source === 'lan-host') return;
    if (typeof fetch !== 'function' || typeof performance === 'undefined') return;

    rttProbeInFlight = true;
    try {
      const url = (window.location && window.location.pathname) ? window.location.pathname : '/';
      let minRtt = Infinity;
      for (let i = 0; i < 2; i++) {
        const t0 = performance.now();
        await fetch(url + '?_ping=' + Date.now() + '_' + i, { method: 'HEAD', cache: 'no-store' });
        const dt = performance.now() - t0;
        if (dt < minRtt) minRtt = dt;
      }
      const prevMode = detectNetworkProfile().mode;
      rttProbeResult = minRtt <= LAN_RTT_THRESHOLD_MS ? 'wifi' : 'mobile';
      const next = detectNetworkProfile();
      console.log(
        `[AutoFit] RTT probe min=${minRtt.toFixed(1)}ms -> ${next.label} (${next.mbps}Mbps).`
      );
      if (next.mode !== prevMode && initialFitApplied && !isDrawerManuallyOpen() && !userCustomizedBitrate) {
        executeFit('network-rtt-probe');
      }
    } catch (err) {
      console.warn('[AutoFit] RTT probe skipped:', err);
    } finally {
      rttProbeInFlight = false;
    }
  }

  function attachNetworkChangeListener() {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!conn || typeof conn.addEventListener !== 'function' || conn.__enhancerBound) return;
    conn.__enhancerBound = true;
    conn.addEventListener('change', () => {
      rttProbeResult = null;
      const net = detectNetworkProfile();
      console.log(`[AutoFit] Network changed -> ${net.label} (${net.mbps}Mbps [${net.source}]).`);
      if (initialFitDone && !isDrawerManuallyOpen() && !userCustomizedBitrate) {
        executeFit('network-change');
      }
      probeRemoteNetworkRtt();
    });
  }

  // Kick off RTT probe early (only when needed for non-LAN iOS/Safari) so it finishes before initial-load
  attachNetworkChangeListener();
  probeRemoteNetworkRtt();

  let lastNotifiedProfileKey = '';
  let streamDisconnected = false;
  let manualDisconnect = false;
  let reconnecting = false;
  let lastHiddenAt = 0;

  const RECONNECT_COOLDOWN_MS = 4000;
  const RECONNECT_TS_KEY = 'scrcpy_enhancer_last_reconnect_ts';

  function isStreamPage() {
    return (
      (window.location && typeof window.location.hash === 'string' && window.location.hash.includes('action=stream')) ||
      !!window.scrcpyClient
    );
  }

  function getStreamDeadReason() {
    if (manualDisconnect) return null;
    if (!isStreamPage()) return null;
    if (streamDisconnected) return 'ws-disconnected';

    const client = window.scrcpyClient;
    const moreBox = window.scrcpyMoreBox;
    if (!client) return null;

    const sr = client.streamReceiver;
    if (sr && sr.ws) {
      const state = sr.ws.readyState;
      // 2 = CLOSING, 3 = CLOSED
      if (state === 2 || state === 3) return 'ws-closed';
    }

    if (initialFitDone && !client.touchHandler) {
      return 'touch-released';
    }

    const player = moreBox && moreBox.player;
    if (player) {
      // BasePlayer.STATE.STOPPED === 3
      if (typeof player.getState === 'function' && player.getState() === 3) {
        return 'player-stopped';
      }
      if (player.decoder && player.decoder.state === 'closed') {
        return 'decoder-closed';
      }
    }

    return null;
  }

  function triggerReconnect(reason, forceManual = false) {
    if (reconnecting) return;
    if (!forceManual && (manualDisconnect || !isStreamPage())) return;
    if (!forceManual && document.visibilityState && document.visibilityState !== 'visible') return;

    const now = Date.now();
    if (!forceManual) {
      try {
        const lastTs = parseInt(window.sessionStorage.getItem(RECONNECT_TS_KEY) || '0', 10);
        if (!isNaN(lastTs) && now - lastTs < RECONNECT_COOLDOWN_MS) {
          console.warn(`[Reconnect] Skipped auto-reconnect (${reason}) due to cooldown.`);
          showToast('⚠️ 连接已断开，请点击右侧 🔄 手动重连', true);
          return;
        }
        window.sessionStorage.setItem(RECONNECT_TS_KEY, String(now));
      } catch (e) {
        // Ignore storage restrictions
      }
    } else {
      try {
        window.sessionStorage.setItem(RECONNECT_TS_KEY, String(now));
      } catch (e) {}
    }

    reconnecting = true;
    console.log(`[Reconnect] Reloading stream (${reason}, manual=${forceManual})...`);
    showToast(forceManual ? '🔄 正在重新连接...' : '🔄 后台连接已断开，正在自动重连...');

    setTimeout(() => {
      window.location.reload();
    }, forceManual ? 120 : 250);
  }

  function sendLivenessProbe() {
    const client = window.scrcpyClient;
    if (!client || !window.CommandControlMessage) return;
    const sr = client.streamReceiver;
    if (!sr || !sr.ws || sr.ws.readyState !== 1) return;
    try {
      // Idempotent 2-byte keepalive matching current screen power state;
      // forces iOS Safari half-open zombie TCP sockets to trigger TCP RST -> onclose immediately.
      const keepOn = !isPhoneScreenOff;
      const cmd = window.CommandControlMessage.createSetScreenPowerModeCommand(keepOn);
      client.sendMessage(cmd);
      console.log('[Reconnect] Sent foreground liveness probe over WebSocket.');
    } catch (err) {
      console.warn('[Reconnect] Liveness probe failed, triggering reconnect:', err);
      streamDisconnected = true;
      triggerReconnect('probe-error');
    }
  }

  function checkStreamHealthOnResume(triggerSource) {
    if (manualDisconnect || reconnecting || !isStreamPage()) return;
    if (document.visibilityState && document.visibilityState !== 'visible') return;

    const deadReason = getStreamDeadReason();
    if (deadReason) {
      triggerReconnect(`${triggerSource}:${deadReason}`);
      return;
    }

    // Re-fit CSS viewport cleanly when returning from background
    fitDisplayToViewport();

    // If hidden for >= 5 seconds, actively probe socket to flush out iOS zombie connections
    const hiddenDuration = lastHiddenAt > 0 ? Date.now() - lastHiddenAt : 0;
    if (hiddenDuration >= 5000) {
      sendLivenessProbe();
      setTimeout(() => {
        if (manualDisconnect || reconnecting) return;
        if (document.visibilityState && document.visibilityState !== 'visible') return;
        const followUpReason = getStreamDeadReason();
        if (followUpReason) {
          triggerReconnect(`${triggerSource}-followup:${followUpReason}`);
        }
      }, 1200);
    }
  }

  function attachStreamHooks() {
    if (hooksAttached) return;
    const client = window.scrcpyClient;
    const moreBox = window.scrcpyMoreBox;
    if (!client || !moreBox) return;

    hooksAttached = true;

    // 1. Patch client.getMaxSize() so both AutoFit and manual Fit use 2x on Apple devices
    if (typeof client.getMaxSize === 'function' && !client.__appleHiDpiPatched) {
      const origGetMaxSize = client.getMaxSize.bind(client);
      client.getMaxSize = function () {
        const base = origGetMaxSize();
        if (!base) return base;
        const { width, height, scale } = getTargetBounds();
        if (scale === 1) return base;
        return new base.constructor(width, height);
      };
      client.__appleHiDpiPatched = true;
      console.log(`[AutoFit] Patched getMaxSize (Apple=${isAppleDevice()}, scale=${getResolutionScale()}x).`);
    }

    // 2. Keep CSS display fitted to viewport on every video resolution/orientation change
    const player = moreBox.player;
    if (player && typeof player.on === 'function') {
      const onVideoResize = () => {
        fitDisplayToViewport();
        requestAnimationFrame(fitDisplayToViewport);
      };
      player.on('video-view-resize', onVideoResize);
      player.on('input-video-resize', onVideoResize);
    }

    // 3. Listen to stream disconnect events for foreground auto-reconnect
    const sr = client.streamReceiver;
    if (sr && typeof sr.on === 'function' && !sr.__reconnectBound) {
      sr.__reconnectBound = true;
      sr.on('disconnected', () => {
        streamDisconnected = true;
        console.warn('[Reconnect] StreamReceiver emitted disconnected.');
        if (!manualDisconnect && document.visibilityState === 'visible') {
          setTimeout(() => {
            if (!manualDisconnect && document.visibilityState === 'visible') {
              triggerReconnect('ws-disconnected-foreground');
            }
          }, 800);
        }
      });
    }

    // 4. Respect manual "Disconnect" button click (never auto-reconnect if user intentionally disconnected)
    const disconnectBtn = Array.from(document.querySelectorAll('button')).find(
      (b) => b.innerText.trim() === 'Disconnect'
    );
    if (disconnectBtn && !disconnectBtn.__enhancerBound) {
      disconnectBtn.addEventListener('click', () => {
        manualDisconnect = true;
        console.log('[Reconnect] Manual Disconnect clicked; auto-reconnect disabled for this session.');
      }, true);
      disconnectBtn.__enhancerBound = true;
    }

    // 5. Respect explicit manual bitrate customization by user
    if (moreBox.bitrateInput) {
      moreBox.bitrateInput.addEventListener('input', () => {
        userCustomizedBitrate = true;
      });
    }

    // 6. Clicking Fit manually also keeps fixed 60 FPS & network-matched bitrate
    const { fitBtn } = getElements();
    if (fitBtn && !fitBtn.__enhancerBound) {
      fitBtn.addEventListener('click', () => {
        applyRecommendedStreamInputs();
      });
      fitBtn.__enhancerBound = true;
    }

    // 7. Patch MoreBox.OnDeviceMessage to suppress clipboard echo caused by IME/voice injection
    if (typeof moreBox.OnDeviceMessage === 'function' && !moreBox.__imeEchoPatched) {
      const origOnDeviceMessage = moreBox.OnDeviceMessage.bind(moreBox);
      moreBox.OnDeviceMessage = function (msg) {
        try {
          if (msg && typeof msg.getText === 'function') {
            const txt = msg.getText();
            if (isRecentImeInjection(txt)) {
              console.log('[IME] Suppressed clipboard echo for IME-injected text.');
              return;
            }
          }
        } catch (e) {}
        const result = origOnDeviceMessage(msg);
        // If MoreBox called this.input.select() while drawer is closed, restore focus to IME bridge
        if (imeBridgeEnabled && !isDrawerManuallyOpen() && isKeyboardCaptureActive()) {
          setTimeout(() => focusImeBridge(), 20);
        }
        return result;
      };
      moreBox.__imeEchoPatched = true;
    }

    fitDisplayToViewport();
  }

  function executeFit(reason) {
    attachStreamHooks();
    const { fitBtn, changeBtn } = getElements();
    if (!fitBtn || !changeBtn) return false;

    try {
      const target = applyRecommendedStreamInputs();

      if (
        (reason === 'verification-check' || reason === 'network-rtt-probe' || reason === 'network-change') &&
        target &&
        isStreamAlreadyAtTarget(target)
      ) {
        fitDisplayToViewport();
        console.log(
          `[AutoFit] Stream already at target (${target.width}x${target.height} @ ${target.maxFps}fps, ${target.net.mbps}Mbps).`
        );
        return true;
      }

      console.log(
        `[AutoFit] Applying video settings (${reason}): ` +
        `${target ? `${target.width}x${target.height} (${target.scale}x) @ ${FIXED_MAX_FPS}fps, ${target.net.label} ${target.net.mbps}Mbps` : 'fit'}...`
      );

      fitBtn.click();
      applyRecommendedStreamInputs();

      setTimeout(() => {
        try {
          const finalTarget = applyRecommendedStreamInputs();
          changeBtn.click();
          initialFitApplied = true;
          fitDisplayToViewport();
          console.log(`[AutoFit] Fit applied successfully (${reason}).`);
          if (finalTarget && !userCustomizedBitrate) {
            const key = `${finalTarget.net.mode}:${finalTarget.width}x${finalTarget.height}:${finalTarget.net.mbps}`;
            if (
              key !== lastNotifiedProfileKey &&
              (reason === 'initial-load' || reason === 'network-change' || reason === 'network-rtt-probe')
            ) {
              lastNotifiedProfileKey = key;
              const icon = finalTarget.net.mode === 'wifi' ? '📶' : '📱';
              showToast(
                `${icon} ${finalTarget.net.label} · ${finalTarget.width}×${finalTarget.height} · ${finalTarget.maxFps}fps · ${finalTarget.net.mbps}Mbps`
              );
            }
          }
        } catch (e) {
          console.error('[AutoFit] Error clicking Change video settings:', e);
        }
      }, 50);
      return true;
    } catch (err) {
      console.error('[AutoFit] Error during executeFit:', err);
      return false;
    }
  }

  // ==========================================
  // 2. Keyboard Auto-Capture & Default Screen-Off
  // ==========================================
  function applyDefaultFeatures() {
    if (initialFeaturesDone) return;
    const { toolbar, kbInput } = getElements();
    if (!toolbar) return;

    initialFeaturesDone = true;

    // Feature A: Enable keyboard capture by default
    if (kbInput && !kbInput.checked) {
      kbInput.click();
      console.log('[Enhancer] Keyboard capture auto-enabled by default.');
    }
    if (kbInput && !kbInput.__imeBound) {
      kbInput.addEventListener('change', () => {
        if (kbInput.checked && imeBridgeEnabled) {
          setTimeout(() => focusImeBridge(), 30);
        } else if (!kbInput.checked && imeBridgeEl && document.activeElement === imeBridgeEl) {
          imeBridgeEl.blur();
        }
      });
      kbInput.__imeBound = true;
    }

    // Feature B: Add Screen Power Toggle, IME Toggle & Quick Reconnect buttons to toolbar
    addScreenPowerToggleButton(toolbar);
    addImeToggleButton(toolbar);
    addReconnectButton(toolbar);

    // Feature B2: Initialize Chinese/Voice IME bridge on desktop
    initImeBridge();
    if (imeBridgeEnabled && isKeyboardCaptureActive()) {
      setTimeout(() => focusImeBridge(), 200);
    }

    // Feature C: Default turn physical screen off (black screen streaming)
    setTimeout(() => {
      turnScreenOffByDefault();
    }, 600);
  }

  function turnScreenOffByDefault() {
    if (window.scrcpyClient && window.CommandControlMessage) {
      try {
        // false = POWER_MODE_OFF (0)
        const cmd = window.CommandControlMessage.createSetScreenPowerModeCommand(false);
        window.scrcpyClient.sendMessage(cmd);
        isPhoneScreenOff = true;
        updateScreenToggleButtonUI(true);
        console.log('[Enhancer] Phone physical display turned OFF by default (black screen mode).');
        showToast('🌙 手机物理屏幕已黑屏熄灭（省电串流模式）');
      } catch (err) {
        console.error('[Enhancer] Failed to set screen power mode:', err);
      }
    } else {
      // Retry in 500ms if client is still initializing
      setTimeout(turnScreenOffByDefault, 500);
    }
  }

  function toggleScreenPower() {
    if (!window.scrcpyClient || !window.CommandControlMessage) return;

    try {
      if (isPhoneScreenOff) {
        // Turn screen ON (true = POWER_MODE_NORMAL 1)
        const cmd = window.CommandControlMessage.createSetScreenPowerModeCommand(true);
        window.scrcpyClient.sendMessage(cmd);
        isPhoneScreenOff = false;
        updateScreenToggleButtonUI(false);
        showToast('☀️ 手机物理屏幕已点亮');
      } else {
        // Turn screen OFF (false = POWER_MODE_OFF 0)
        const cmd = window.CommandControlMessage.createSetScreenPowerModeCommand(false);
        window.scrcpyClient.sendMessage(cmd);
        isPhoneScreenOff = true;
        updateScreenToggleButtonUI(true);
        showToast('🌙 手机物理屏幕已关闭（黑屏省电）');
      }
    } catch (err) {
      console.error('[Enhancer] Failed to toggle screen power mode:', err);
    }
  }

  function updateScreenToggleButtonUI(off) {
    const btn = document.getElementById('scrcpy-screen-power-toggle');
    if (!btn) return;
    if (off) {
      btn.innerText = '🌙';
      btn.title = '手机物理屏幕: 熄灭 (点击点亮屏幕)';
      btn.style.opacity = '1';
      btn.style.boxShadow = 'inset 0 0 4px rgba(59, 130, 246, 0.6)';
    } else {
      btn.innerText = '☀️';
      btn.title = '手机物理屏幕: 开启 (点击黑屏省电)';
      btn.style.opacity = '0.7';
      btn.style.boxShadow = 'none';
    }
  }

  function addScreenPowerToggleButton(toolbar) {
    if (document.getElementById('scrcpy-screen-power-toggle')) return;

    const btn = document.createElement('div');
    btn.id = 'scrcpy-screen-power-toggle';
    btn.className = 'control-button';
    btn.innerText = '🌙';
    btn.title = '手机物理屏幕: 熄灭 (点击切换亮屏/黑屏)';
    btn.style.cssText =
      'display: flex; align-items: center; justify-content: center; ' +
      'font-size: 16px; cursor: pointer; user-select: none; transition: all 0.2s;';

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleScreenPower();
    });

    toolbar.appendChild(btn);
  }

  function addReconnectButton(toolbar) {
    if (document.getElementById('scrcpy-reconnect-btn')) return;

    const btn = document.createElement('div');
    btn.id = 'scrcpy-reconnect-btn';
    btn.className = 'control-button';
    btn.innerText = '🔄';
    btn.title = '重新连接串流 (页面卡住或断线时点击)';
    btn.style.cssText =
      'display: flex; align-items: center; justify-content: center; ' +
      'font-size: 16px; cursor: pointer; user-select: none; transition: all 0.2s;';

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerReconnect('manual-button', true);
    });

    toolbar.appendChild(btn);
  }

  function tryInitialSetup() {
    const { fitBtn, changeBtn, media, toolbar } = getElements();
    if (!toolbar) return;

    // Attach HiDPI & viewport display hooks as soon as client/moreBox exist
    attachStreamHooks();

    // Apply keyboard & screen-off enhancements
    applyDefaultFeatures();

    // Apply auto-fit
    if (initialFitDone || !fitBtn || !changeBtn || !media) return;
    initialFitDone = true;
    console.log('[AutoFit] Stream view and controls detected.');

    const schedule = () => {
      if (scheduled) return;
      scheduled = true;

      setTimeout(() => {
        executeFit('initial-load');
      }, 350);

      setTimeout(() => {
        if (!isDrawerManuallyOpen()) {
          executeFit('verification-check');
        }
      }, 1600);
    };

    if (media instanceof HTMLVideoElement) {
      if (media.readyState >= 2 || media.videoWidth > 0) {
        schedule();
      } else {
        const onMediaReady = () => {
          media.removeEventListener('loadeddata', onMediaReady);
          media.removeEventListener('playing', onMediaReady);
          schedule();
        };
        media.addEventListener('loadeddata', onMediaReady);
        media.addEventListener('playing', onMediaReady);
        setTimeout(schedule, 800);
      }
    } else {
      setTimeout(schedule, 500);
    }
  }

  // MutationObserver for DOM elements
  const observer = new MutationObserver(() => {
    tryInitialSetup();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', tryInitialSetup);
  } else {
    tryInitialSetup();
  }
  window.addEventListener('load', tryInitialSetup);

  // Resize & orientation change debounce (immediate CSS fit + debounced re-encode)
  function handleViewportChange(reason) {
    fitDisplayToViewport();
    if (isDrawerManuallyOpen()) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const { fitBtn, changeBtn, media } = getElements();
      if (fitBtn && changeBtn && media) {
        executeFit(reason);
      }
    }, 450);
  }

  window.addEventListener('resize', () => handleViewportChange('window-resize'));
  window.addEventListener('orientationchange', () => {
    setTimeout(() => handleViewportChange('orientation-change'), 150);
  });

  // Foreground resume & dead-stream auto-recovery (fixes iOS Safari background freeze)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      lastHiddenAt = Date.now();
    } else if (document.visibilityState === 'visible') {
      setTimeout(() => checkStreamHealthOnResume('visibilitychange'), 120);
    }
  });

  window.addEventListener('pageshow', (e) => {
    if (e && e.persisted) {
      // Restored from Safari bfcache: WebSocket & VideoDecoder are always dead
      triggerReconnect('pageshow-bfcache');
      return;
    }
    setTimeout(() => checkStreamHealthOnResume('pageshow'), 120);
  });

  window.addEventListener('focus', () => {
    if (lastHiddenAt > 0 && Date.now() - lastHiddenAt >= 1500) {
      setTimeout(() => checkStreamHealthOnResume('window-focus'), 150);
    }
    // Restore IME bridge focus when returning to browser window (e.g. after Doubao voice bar / Alt+Tab)
    if (imeBridgeEnabled && isKeyboardCaptureActive() && !isDrawerManuallyOpen()) {
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement) {
        setTimeout(() => focusImeBridge(), 50);
      }
    }
  });

  window.addEventListener('online', () => {
    setTimeout(() => checkStreamHealthOnResume('network-online'), 200);
  });

  // Safety net: if user taps a frozen stream whose WS/decoder already died, reconnect immediately
  const onDeadStreamTap = (e) => {
    if (manualDisconnect || reconnecting) return;
    const target = e.target;
    if (!target || typeof target.closest !== 'function') return;
    if (!target.closest('.device-view .video')) return;
    const deadReason = getStreamDeadReason();
    if (deadReason) {
      triggerReconnect(`tap-recovery:${deadReason}`);
    }
  };
  window.addEventListener('touchstart', onDeadStreamTap, { capture: true, passive: true });
  window.addEventListener('mousedown', onDeadStreamTap, { capture: true, passive: true });

  // ==========================================
  // 3. Native Windows Chinese IME & Voice Input Bridge + Two-Way Clipboard Sync
  // ==========================================
  function isKeyboardCaptureActive() {
    const { kbInput } = getElements();
    return kbInput ? !!kbInput.checked : true;
  }

  function recordImeInjection(text) {
    const now = Date.now();
    recentImeInjections.push({ text, ts: now });
    while (recentImeInjections.length > 16 || (recentImeInjections.length && now - recentImeInjections[0].ts > IME_ECHO_WINDOW_MS)) {
      recentImeInjections.shift();
    }
  }

  function isRecentImeInjection(text) {
    if (!text) return false;
    const now = Date.now();
    for (let i = recentImeInjections.length - 1; i >= 0; i--) {
      const item = recentImeInjections[i];
      if (now - item.ts > IME_ECHO_WINDOW_MS) break;
      if (item.text === text) return true;
    }
    return false;
  }

  function sendTextToPhone(text, pasteImmediately = true, options = {}) {
    if (!text) return false;
    const { silent = false, isIme = false } = options;
    if (isIme) {
      recordImeInjection(text);
    }
    console.log(`[${isIme ? 'IME' : 'Clipboard'}] Sending to phone (${text.length} chars, paste=${pasteImmediately})`);

    // Primary: Native CommandControlMessage via scrcpyClient
    if (window.scrcpyClient && window.CommandControlMessage) {
      try {
        const cmd = window.CommandControlMessage.createSetClipboardCommand(text, pasteImmediately);
        window.scrcpyClient.sendMessage(cmd);
        if (!isIme && window.scrcpyMoreBox && window.scrcpyMoreBox.input) {
          window.scrcpyMoreBox.input.value = text;
        }
        if (!silent) {
          showToast('📋 已将电脑剪贴板发送至手机' + (pasteImmediately ? '并粘贴' : ''));
        }
        return true;
      } catch (err) {
        console.error('[Clipboard] Failed to send via CommandControlMessage:', err);
      }
    }

    // Fallback: Textarea and "Set clipboard" button
    const moreBox = window.scrcpyMoreBox;
    if (moreBox && moreBox.input) {
      moreBox.input.value = text;
      const setClipBtn = Array.from(document.querySelectorAll('button')).find(
        (b) => b.innerText.trim() === 'Set clipboard'
      );
      if (setClipBtn) {
        setClipBtn.click();
        if (!silent) {
          showToast('📋 已同步到手机剪贴板');
        }
        return true;
      }
    }

    return false;
  }

  function drainImeQueue() {
    imeQueueTimer = null;
    if (!imePendingText) return;
    const now = Date.now();
    const waitMs = IME_PASTE_INTERVAL_MS - (now - imeLastSentAt);
    if (waitMs > 0) {
      imeQueueTimer = setTimeout(drainImeQueue, waitMs);
      return;
    }
    const chunk = imePendingText;
    imePendingText = '';
    imeLastSentAt = Date.now();
    sendTextToPhone(chunk, true, { silent: true, isIme: true });
  }

  function enqueueImeText(text) {
    if (!text) return;
    imePendingText += text;
    if (!imeQueueTimer) {
      drainImeQueue();
    }
  }

  function flushImeBuffer() {
    if (imeFlushTimer) {
      clearTimeout(imeFlushTimer);
      imeFlushTimer = null;
    }
    if (!imeBridgeEl) return;
    const text = imeBridgeEl.value;
    if (!text) return;
    imeBridgeEl.value = '';
    enqueueImeText(text);
  }

  function scheduleImeFlush(delayMs) {
    if (imeFlushTimer) clearTimeout(imeFlushTimer);
    imeFlushTimer = setTimeout(flushImeBuffer, delayMs);
  }

  function positionImeBridge(clientX, clientY) {
    if (!imeBridgeEl) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    let x = clientX;
    let y = clientY;
    if (typeof x !== 'number' || typeof y !== 'number') {
      const video = document.querySelector('.device-view .video');
      if (video) {
        const rect = video.getBoundingClientRect();
        x = rect.left + Math.max(20, rect.width * 0.25);
        y = rect.top + Math.max(40, rect.height * 0.85);
      } else {
        x = Math.floor(vw * 0.35);
        y = Math.floor(vh * 0.82);
      }
    }
    const clampedX = Math.max(8, Math.min(vw - 140, Math.round(x)));
    const clampedY = Math.max(8, Math.min(vh - 40, Math.round(y)));
    imeBridgeEl.style.left = clampedX + 'px';
    imeBridgeEl.style.top = clampedY + 'px';
  }

  function focusImeBridge(clientX, clientY) {
    if (!imeBridgeEnabled || !isKeyboardCaptureActive() || isDrawerManuallyOpen()) return;
    const el = ensureImeBridge();
    if (!el) return;
    if (typeof clientX === 'number' && typeof clientY === 'number') {
      positionImeBridge(clientX, clientY);
    }
    if (document.activeElement !== el) {
      try {
        el.focus({ preventScroll: true });
      } catch (e) {
        el.focus();
      }
    }
  }

  function ensureImeBridge() {
    if (imeBridgeEl && document.body && document.body.contains(imeBridgeEl)) {
      return imeBridgeEl;
    }
    if (!document.body) return null;

    let el = document.getElementById('scrcpy-ime-bridge');
    if (!el) {
      el = document.createElement('textarea');
      el.id = 'scrcpy-ime-bridge';
      el.setAttribute('aria-label', 'Windows Chinese IME and Voice Input Bridge');
      el.setAttribute('autocomplete', 'off');
      el.setAttribute('autocorrect', 'off');
      el.setAttribute('autocapitalize', 'off');
      el.setAttribute('spellcheck', 'false');
      el.tabIndex = 0;
      // Visible to Windows TSF/UIA/IME candidate positioning & Doubao voice input,
      // yet completely invisible & non-blocking to the user's screen clicks.
      el.style.cssText =
        'position: fixed; left: 200px; top: 80vh; width: 120px; height: 28px; ' +
        'opacity: 0.001; pointer-events: none; z-index: 1; ' +
        'background: transparent; border: none; outline: none; padding: 0; margin: 0; ' +
        'color: transparent; caret-color: transparent; resize: none; overflow: hidden; ' +
        'font-size: 16px; line-height: 24px;';
      document.body.appendChild(el);
    }

    if (!el.__imeHandlersBound) {
      el.addEventListener('compositionstart', () => {
        imeIsComposing = true;
        if (imeFlushTimer) {
          clearTimeout(imeFlushTimer);
          imeFlushTimer = null;
        }
      });

      el.addEventListener('compositionupdate', () => {
        imeIsComposing = true;
      });

      el.addEventListener('compositionend', () => {
        imeIsComposing = false;
        // Flush on next macrotask once textarea.value has finalized committed text
        scheduleImeFlush(0);
      });

      el.addEventListener('input', (e) => {
        if (!imeBridgeEnabled || !isKeyboardCaptureActive()) {
          el.value = '';
          return;
        }
        if (imeIsComposing || (e && e.isComposing)) {
          return;
        }
        if (el.value) {
          // 45ms micro-batching coalesces rapid SendInput(KEYEVENTF_UNICODE) bursts from voice IMEs (e.g. Doubao)
          scheduleImeFlush(45);
        }
      });

      el.addEventListener('keydown', (e) => {
        if (!imeBridgeEnabled || !isKeyboardCaptureActive()) return;

        const isModifierCombo = e.ctrlKey || e.metaKey || e.altKey;
        const isImeKey = imeIsComposing || e.isComposing || e.keyCode === 229 || e.key === 'Process';
        const isUnicodeSynthetic =
          !e.code ||
          e.key === 'Unidentified' ||
          (typeof e.key === 'string' && e.key.length === 1 && e.key.charCodeAt(0) > 127);

        // 1. IME composition keys & direct Unicode/Chinese punctuation keys:
        //    Stop bubbling so KeyInputHandler does NOT send English keycodes or preventDefault(),
        //    letting Windows IME / Doubao voice input commit cleanly into this textarea.
        if (!isModifierCombo && (isImeKey || isUnicodeSynthetic)) {
          e.stopPropagation();
          if (e.code) imeSwallowedCodes.add(e.code);
          return;
        }

        // 2. If there is buffered non-composing text waiting to flush:
        if (el.value.length > 0) {
          // Keep printable ASCII chars in chronological order inside the burst
          if (!isModifierCombo && typeof e.key === 'string' && e.key.length === 1) {
            e.stopPropagation();
            if (e.code) imeSwallowedCodes.add(e.code);
            return;
          }
          // Flush pending text immediately before forwarding Enter/Backspace/etc. to Android
          flushImeBuffer();
        }

        // 3. Pure ASCII English mode, Enter, Backspace, arrows, and Ctrl shortcuts:
        //    Do NOT stopPropagation() -> bubbles to KeyInputHandler at 0ms native latency!
      });

      el.addEventListener('keyup', (e) => {
        if (e.code && imeSwallowedCodes.has(e.code)) {
          imeSwallowedCodes.delete(e.code);
          e.stopPropagation();
          return;
        }
        if (imeIsComposing || e.isComposing || e.keyCode === 229 || e.key === 'Process') {
          e.stopPropagation();
        }
      });

      // Native paste directly into IME bridge (supports Ctrl+V & Doubao clipboard-paste on BOTH HTTP & HTTPS!)
      el.addEventListener('paste', (e) => {
        if (!imeBridgeEnabled || !isKeyboardCaptureActive()) return;
        e.preventDefault();
        e.stopPropagation();
        const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
        el.value = '';
        if (text) {
          sendTextToPhone(text, true, { silent: false, isIme: false });
        }
      });

      el.addEventListener('blur', () => {
        if (imeIsComposing) {
          imeIsComposing = false;
        }
        if (el.value) {
          flushImeBuffer();
        }
        imeSwallowedCodes.clear();
      });

      el.__imeHandlersBound = true;
    }

    imeBridgeEl = el;
    positionImeBridge();
    return el;
  }

  function updateImeToggleButtonUI() {
    const btn = document.getElementById('scrcpy-ime-toggle');
    if (!btn) return;
    if (imeBridgeEnabled) {
      btn.innerText = '中';
      btn.title = '中文/语音输入直通: 已开启（支持 Windows 输入法与豆包语音直接输入，点击关闭）';
      btn.style.opacity = '1';
      btn.style.boxShadow = 'inset 0 0 4px rgba(59, 130, 246, 0.75)';
      btn.style.color = '#60a5fa';
    } else {
      btn.innerText = 'EN';
      btn.title = '中文/语音输入直通: 已关闭（纯英文原始键码模式，点击开启）';
      btn.style.opacity = '0.65';
      btn.style.boxShadow = 'none';
      btn.style.color = '';
    }
  }

  function addImeToggleButton(toolbar) {
    if (document.getElementById('scrcpy-ime-toggle')) return;

    const btn = document.createElement('div');
    btn.id = 'scrcpy-ime-toggle';
    btn.className = 'control-button';
    btn.style.cssText =
      'display: flex; align-items: center; justify-content: center; ' +
      'font-size: 13px; font-weight: 700; cursor: pointer; user-select: none; transition: all 0.2s;';

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      imeBridgeEnabled = !imeBridgeEnabled;
      updateImeToggleButtonUI();
      if (imeBridgeEnabled) {
        initImeBridge();
        focusImeBridge();
        showToast('🀄 中文/语音输入直通已开启（支持 Windows 输入法与豆包语音）');
      } else {
        if (imeBridgeEl && document.activeElement === imeBridgeEl) {
          imeBridgeEl.blur();
        }
        showToast('🔤 已切换为纯原始键码模式');
      }
    });

    toolbar.appendChild(btn);
    updateImeToggleButtonUI();
  }

  function initImeBridge() {
    ensureImeBridge();
    if (imeBridgeInitialized) return;
    imeBridgeInitialized = true;

    // Track clicks on the phone video canvas so Windows IME candidate box follows the tapped phone input box
    document.addEventListener(
      'mouseup',
      (e) => {
        if (!imeBridgeEnabled || !isKeyboardCaptureActive() || isDrawerManuallyOpen()) return;
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;
        if (!target.closest('.device-view .video')) return;
        const cx = e.clientX;
        const cy = e.clientY;
        setTimeout(() => focusImeBridge(cx, cy), 0);
      },
      true
    );

    console.log(`[IME] Chinese/Voice IME bridge initialized (enabled=${imeBridgeEnabled}).`);
  }

  function isRealFormInputFocused() {
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) return false;
    if (active.id === 'scrcpy-ime-bridge') return false;
    return active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable;
  }

  // Intercept Ctrl+V / Cmd+V & Ctrl+C / Cmd+C in capture phase
  window.addEventListener(
    'keydown',
    async (e) => {
      const isPasteShortcut =
        (e.ctrlKey || e.metaKey) &&
        (e.code === 'KeyV' || e.key === 'v' || e.key === 'V');

      const isCopyShortcut =
        (e.ctrlKey || e.metaKey) &&
        (e.code === 'KeyC' || e.key === 'c' || e.key === 'C');

      const active = document.activeElement;
      const isImeBridgeFocused = !!(active && active.id === 'scrcpy-ime-bridge');
      const isFormInput = isRealFormInputFocused();

      if (isPasteShortcut && !isFormInput) {
        // When IME bridge textarea is focused, stop KeyInputHandler from eating Ctrl+V,
        // but do NOT preventDefault() so the browser fires the native 'paste' event (works on HTTP & HTTPS!).
        if (isImeBridgeFocused) {
          e.stopPropagation();
          e.stopImmediatePropagation();
          return;
        }

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        try {
          if (navigator.clipboard && navigator.clipboard.readText) {
            const text = await navigator.clipboard.readText();
            if (text) {
              sendTextToPhone(text, true);
            } else {
              showToast('电脑剪贴板为空', true);
            }
          } else {
            showToast('当前浏览器不支持读取剪贴板，请通过 HTTPS 访问', true);
          }
        } catch (err) {
          console.warn('[Clipboard] Failed to read clipboard:', err);
          showToast('无法读取剪贴板，请在浏览器中允许剪贴板权限', true);
          if (window.scrcpyMoreBox && window.scrcpyMoreBox.input) {
            window.scrcpyMoreBox.input.focus();
          }
        }
        return;
      }

      if (isCopyShortcut && !isFormInput) {
        if (window.scrcpyClient && window.CommandControlMessage) {
          try {
            const cmd = new window.CommandControlMessage(8); // TYPE_GET_CLIPBOARD = 8
            window.scrcpyClient.sendMessage(cmd);
          } catch (err) {
            console.error('[Clipboard] Failed to send get clipboard command:', err);
          }
        }
      }
    },
    true
  );

  // Native paste event (fallback when focus is on body rather than IME bridge)
  window.addEventListener(
    'paste',
    (e) => {
      const active = document.activeElement;
      if (active && active.id === 'scrcpy-ime-bridge') {
        // Handled directly by #scrcpy-ime-bridge paste listener
        return;
      }
      if (isRealFormInputFocused()) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
      if (text) {
        sendTextToPhone(text, true);
      }
    },
    true
  );

  // Sync phone clipboard to PC (suppressing echoes from our own IME/voice injections)
  window.addEventListener('device-clipboard', async (e) => {
    const text = e.detail;
    if (!text) return;
    if (isRecentImeInjection(text)) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        console.log('[Clipboard] Phone clipboard copied to PC:', text.slice(0, 30));
        showToast('📋 已从手机复制到电脑剪贴板');
      }
    } catch (err) {
      console.warn('[Clipboard] Could not write to PC clipboard:', err);
    }
  });
})();
