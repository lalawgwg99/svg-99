(function () {
  const I18N = {
    "zh-TW": {
      progress: "進度",
      speed: "速度",
      statusIdle: "待播放",
      statusPlaying: "正在播放",
      statusPaused: "已暫停",
      statusDone: "播放完成",
      statusSeeked: "已定位到目前進度",
      statusNoTargets: "未偵測到可動畫元素",
      play: "播放",
      pause: "暫停",
      replay: "重播",
    },
    en: {
      progress: "Progress",
      speed: "Speed",
      statusIdle: "Ready",
      statusPlaying: "Playing",
      statusPaused: "Paused",
      statusDone: "Completed",
      statusSeeked: "Seeked",
      statusNoTargets: "No animatable targets found",
      play: "Play",
      pause: "Pause",
      replay: "Replay",
    },
  };

  const AUTO_DETECT_SELECTOR = "path,line,polyline,polygon,rect,circle,ellipse";

  function resolveLocale(inputLocale) {
    if (!inputLocale) return "zh-TW";
    if (I18N[inputLocale]) return inputLocale;
    const lower = String(inputLocale).toLowerCase();
    if (lower === "zh" || lower.startsWith("zh-tw") || lower === "zh-hant") return "zh-TW";
    return "en";
  }

  function isVisiblePaint(paint) {
    if (!paint) return false;
    const value = String(paint).trim().toLowerCase();
    return value !== "none" && value !== "transparent";
  }

  function normalizeOpacity(value, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(1, n));
  }

  function toMarkup(value) {
    if (typeof value !== "string") return "";
    return value.trim();
  }

  function autoDetectTargets(svg) {
    const nodes = [...svg.querySelectorAll(AUTO_DETECT_SELECTOR)];
    let drawCount = 0;
    let fillCount = 0;

    nodes.forEach((node) => {
      const style = window.getComputedStyle(node);
      const strokeWidth = Number.parseFloat(style.strokeWidth || "0") || 0;
      const strokeVisible = isVisiblePaint(style.stroke) && strokeWidth > 0.01;
      const fillVisible = isVisiblePaint(style.fill);
      const targetOpacity = normalizeOpacity(style.opacity, 1) * normalizeOpacity(style.fillOpacity, 1);

      if (!node.hasAttribute("data-draw") && strokeVisible) {
        node.setAttribute("data-draw", "");
        drawCount += 1;
      }

      if (!node.hasAttribute("data-fill") && fillVisible && targetOpacity > 0.01) {
        node.setAttribute("data-fill", "");
        if (!node.dataset.targetOpacity) {
          node.dataset.targetOpacity = String(Number(targetOpacity.toFixed(3)));
        }
        fillCount += 1;
      }
    });

    return { drawCount, fillCount };
  }

  function createSvgHanddrawPlayer(target, options) {
    const host = typeof target === "string" ? document.querySelector(target) : target;
    if (!host) {
      throw new Error("SVG player host not found");
    }

    const settings = {
      svgMarkup: "",
      speed: 1,
      locale: "zh-TW",
      autoDetect: true,
      autoplay: false,
      loop: false,
      ...options,
    };

    let locale = resolveLocale(settings.locale);
    let t = I18N[locale];

    host.innerHTML = `
      <div class="scribe-player">
        <div class="scribe-stage">
          <div class="scribe-svg-host"></div>
        </div>
        <div class="scribe-controls">
          <div class="scribe-progress-row">
            <span class="scribe-mini-label">${t.progress}</span>
            <input class="scribe-progress" type="range" min="0" max="1000" step="1" value="0" />
            <span class="scribe-value scribe-progress-value">0%</span>
          </div>
          <div class="scribe-control-row">
            <div class="scribe-transport">
              <button class="scribe-play" type="button">
                <span class="scribe-play-icon">▶</span>
                <span class="scribe-play-label">${t.play}</span>
              </button>
            </div>
            <div class="scribe-speed-card">
              <div class="scribe-speed-row">
                <label class="scribe-mini-label">${t.speed}</label>
                <input class="scribe-speed" type="range" min="0.25" max="10" step="0.05" value="${Number(settings.speed).toFixed(2)}" />
                <span class="scribe-value scribe-speed-value">${Number(settings.speed).toFixed(2)}x</span>
              </div>
            </div>
            <div class="scribe-status">${t.statusIdle}</div>
            <div class="scribe-time">00:00 / 00:00</div>
          </div>
        </div>
      </div>
    `;

    const svgHost = host.querySelector(".scribe-svg-host");
    const progressRange = host.querySelector(".scribe-progress");
    const progressValue = host.querySelector(".scribe-progress-value");
    const speedRange = host.querySelector(".scribe-speed");
    const speedValue = host.querySelector(".scribe-speed-value");
    const playButton = host.querySelector(".scribe-play");
    const playIcon = host.querySelector(".scribe-play-icon");
    const playLabel = host.querySelector(".scribe-play-label");
    const progressMiniLabel = host.querySelector(".scribe-progress-row .scribe-mini-label");
    const speedMiniLabel = host.querySelector(".scribe-speed-row .scribe-mini-label");
    const statusEl = host.querySelector(".scribe-status");
    const timeEl = host.querySelector(".scribe-time");

    let svg = null;
    let strokes = [];
    let fills = [];
    const timings = [];

    let speed = Number(settings.speed) || 1;
    let totalPathDuration = 0;
    let playhead = 0;
    let playing = false;
    let lastFrame = 0;
    let raf = 0;

    const fillDelay = Number(settings.fillDelay || 220);
    const fillStagger = Number(settings.fillStagger || 120);
    const fillDuration = Number(settings.fillDuration || 280);
    const strokeGap = Number(settings.strokeGap || 60);

    function formatPercent(value) {
      return `${Math.round(value * 100)}%`;
    }

    function formatClock(ms) {
      const totalSeconds = Math.max(0, Math.round(ms / 1000));
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = totalSeconds % 60;
      return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }

    function totalDuration() {
      return totalPathDuration + fillDelay + Math.max(0, fills.length - 1) * fillStagger + fillDuration + 120;
    }

    function updateProgress(ratio) {
      const clamped = Math.max(0, Math.min(1, ratio));
      progressRange.value = String(Math.round(clamped * 1000));
      progressValue.textContent = formatPercent(clamped);
      timeEl.textContent = `${formatClock(playhead)} / ${formatClock(totalDuration())}`;
    }

    function refreshStatusByState() {
      if (!strokes.length && !fills.length) {
        statusEl.textContent = t.statusNoTargets;
        playLabel.textContent = t.play;
        playIcon.textContent = "▶";
        return;
      }
      if (playing) {
        statusEl.textContent = t.statusPlaying;
        playLabel.textContent = t.pause;
        playIcon.textContent = "❚❚";
        return;
      }
      if (playhead >= totalDuration() && playhead > 0) {
        statusEl.textContent = t.statusDone;
        playLabel.textContent = t.replay;
        playIcon.textContent = "↺";
        return;
      }
      statusEl.textContent = t.statusIdle;
      playLabel.textContent = t.play;
      playIcon.textContent = "▶";
    }

    function applyLocale(nextLocale) {
      locale = resolveLocale(nextLocale);
      t = I18N[locale];
      progressMiniLabel.textContent = t.progress;
      speedMiniLabel.textContent = t.speed;
      refreshStatusByState();
    }

    function stop() {
      playing = false;
      lastFrame = 0;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      refreshStatusByState();
    }

    function resetScene() {
      strokes.forEach((node) => {
        const length = typeof node.getTotalLength === "function" ? node.getTotalLength() : 800;
        node.style.strokeDasharray = length.toFixed(2);
        node.style.strokeDashoffset = length.toFixed(2);
        node.style.visibility = "visible";
      });
      fills.forEach((node) => {
        node.style.opacity = "0";
        node.style.visibility = "visible";
      });
    }

    function setStaticPreview() {
      strokes.forEach((node) => {
        node.style.visibility = "visible";
        if (typeof node.getTotalLength === "function") {
          const length = node.getTotalLength();
          node.style.strokeDasharray = length.toFixed(2);
          node.style.strokeDashoffset = "0";
        }
      });
      fills.forEach((node) => {
        node.style.opacity = node.dataset.targetOpacity || "1";
        node.style.visibility = "visible";
      });
      updateProgress(0);
    }

    function prepare() {
      timings.length = 0;
      totalPathDuration = 0;
      let cursor = 0;
      strokes.forEach((node) => {
        const length = typeof node.getTotalLength === "function" ? node.getTotalLength() : 800;
        const duration = Number(node.dataset.duration || 760);
        node.style.strokeDasharray = length.toFixed(2);
        node.style.strokeDashoffset = length.toFixed(2);
        node.style.visibility = "visible";
        timings.push({ node, length, start: cursor, duration, end: cursor + duration });
        cursor += duration + strokeGap;
      });
      totalPathDuration = cursor;
    }

    function render(timeMs) {
      const tNow = Math.max(0, Math.min(timeMs, totalDuration()));
      resetScene();

      timings.forEach((item) => {
        if (tNow <= item.start) return;
        const progress = Math.min(Math.max((tNow - item.start) / item.duration, 0), 1);
        const drawLength = item.length * progress;
        item.node.style.strokeDashoffset = (item.length - drawLength).toFixed(2);
      });

      const fillBase = totalPathDuration + fillDelay;
      fills.forEach((node, index) => {
        const start = fillBase + index * fillStagger;
        if (tNow < start) return;
        const progress = Math.min(Math.max((tNow - start) / fillDuration, 0), 1);
        node.style.opacity = String((Number(node.dataset.targetOpacity || 1)) * progress);
      });

      updateProgress(tNow / totalDuration());
      return tNow;
    }

    function frame(now) {
      if (!playing) return;
      if (!lastFrame) lastFrame = now;
      const delta = now - lastFrame;
      lastFrame = now;
      playhead = Math.min(playhead + delta * speed, totalDuration());
      render(playhead);

      if (playhead >= totalDuration()) {
        if (settings.loop) {
          playhead = 0;
          render(0);
          lastFrame = 0;
          raf = requestAnimationFrame(frame);
          return;
        }
        stop();
        return;
      }

      raf = requestAnimationFrame(frame);
    }

    function play() {
      if (!strokes.length && !fills.length) {
        refreshStatusByState();
        return;
      }
      if (playing) return;
      if (playhead >= totalDuration()) {
        playhead = 0;
        render(0);
      }
      playing = true;
      lastFrame = 0;
      refreshStatusByState();
      raf = requestAnimationFrame(frame);
    }

    function pause() {
      if (!playing) return;
      stop();
      statusEl.textContent = t.statusPaused;
    }

    function load(svgMarkup, loadOptions) {
      const markup = toMarkup(svgMarkup);
      if (!markup) {
        throw new Error("svgMarkup is required");
      }

      stop();
      playhead = 0;
      svgHost.innerHTML = markup;
      svg = svgHost.querySelector("svg");
      if (!svg) {
        throw new Error("svgMarkup did not contain an <svg> root node");
      }

      if (settings.autoDetect) {
        autoDetectTargets(svg);
      }

      strokes = [...svg.querySelectorAll("[data-draw]")];
      fills = [...svg.querySelectorAll("[data-fill]")];

      fills.forEach((node) => {
        if (!node.dataset.targetOpacity) {
          const style = window.getComputedStyle(node);
          const targetOpacity = normalizeOpacity(style.opacity, 1) * normalizeOpacity(style.fillOpacity, 1);
          node.dataset.targetOpacity = String(Number(targetOpacity.toFixed(3)));
        }
      });

      prepare();
      setStaticPreview();
      applyLocale(locale);

      const shouldAutoplay = Boolean(loadOptions && loadOptions.autoplay);
      if (shouldAutoplay) play();

      return {
        strokeCount: strokes.length,
        fillCount: fills.length,
      };
    }

    playButton.addEventListener("click", () => {
      if (playing) {
        pause();
        return;
      }
      play();
    });

    speedRange.addEventListener("input", (event) => {
      speed = Number(event.target.value);
      speedValue.textContent = `${speed.toFixed(2)}x`;
    });

    progressRange.addEventListener("input", (event) => {
      playhead = totalDuration() * (Number(event.target.value) / 1000);
      render(playhead);
      statusEl.textContent = playing ? t.statusPlaying : t.statusSeeked;
    });

    load(settings.svgMarkup, { autoplay: Boolean(settings.autoplay) });

    return {
      play,
      pause,
      seek(ratio) {
        playhead = totalDuration() * Math.max(0, Math.min(1, ratio));
        render(playhead);
        statusEl.textContent = t.statusSeeked;
      },
      setSpeed(value) {
        speed = Math.max(0.25, Math.min(10, Number(value) || 1));
        speedRange.value = String(speed);
        speedValue.textContent = `${speed.toFixed(2)}x`;
      },
      setLocale(nextLocale) {
        applyLocale(nextLocale);
      },
      setLoop(value) {
        settings.loop = Boolean(value);
      },
      load(svgMarkup, loadOptions) {
        return load(svgMarkup, loadOptions);
      },
      getMeta() {
        return {
          locale,
          speed,
          loop: Boolean(settings.loop),
          strokes: strokes.length,
          fills: fills.length,
          durationMs: totalDuration(),
        };
      },
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        host.innerHTML = "";
      },
    };
  }

  window.createSvgHanddrawPlayer = createSvgHanddrawPlayer;
})();
