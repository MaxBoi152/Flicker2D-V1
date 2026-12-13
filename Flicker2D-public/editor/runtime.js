// Kept self-contained: exported games embed this same player, not the editor.
function player(canvas, project, live = false, opts = {}) {
  const ctx = canvas ? canvas.getContext("2d") : null;
  const pristine = structuredClone(project);
  const p = live ? structuredClone(project) : project;
  const scenes =
    Array.isArray(p.scenes) && p.scenes.length
      ? p.scenes
      : [
          {
            id: "main",
            name: "Main Scene",
            bg: p.bg || "#32364c",
            objects: p.objects || [],
            camera: { x: 0, y: 0, zoom: 1, follow: "", bounds: false },
            music: "",
            musicVolume: 0.5,
          },
        ];
  let activeId =
    p.activeScene && scenes.some((s) => s.id === p.activeScene)
      ? p.activeScene
      : scenes[0].id;
  const currentScene = () =>
    scenes.find((s) => s.id === activeId) || scenes[0];

  const images = new Map(),
    sounds = new Map(),
    fonts = new Map(),
    held = new Set(),
    pressed = new Set(),
    clicks = new Set(),
    signals = new Set(),
    events = new AbortController(),
    logs = [],
    vfx = [],
    weatherDrops = [];
  let stopped = false,
    paused = false,
    score = 0,
    ending = "",
    first = true,
    raf,
    elapsed = 0,
    shake = 0,
    fade = 0,
    fps = 0,
    frameMs = 0,
    debugBoxes = !!opts.debugBoxes,
    musicEl = null;

  const log = (msg) => {
    logs.push({ t: Math.round(elapsed * 1000) / 1000, msg });
    if (logs.length > 80) logs.shift();
  };

  const hexToRgb = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const mixColor = (a, b, t) => {
    if (!a || !b || a.length !== 7 || b.length !== 7) return a || b || "#ffffff";
    const [r1, g1, b1] = hexToRgb(a),
      [r2, g2, b2] = hexToRgb(b);
    const ch = (v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0");
    return (
      "#" +
      ch(r1 + (r2 - r1) * t) +
      ch(g1 + (g2 - g1) * t) +
      ch(b1 + (b2 - b1) * t)
    );
  };

  function evalPose(o, sec) {
    const a = o.animation;
    if (!a || !Array.isArray(a.frames) || !a.frames.length) return o;
    const n = a.frames.length,
      raw = sec * (a.fps || 8);
    const idx = a.loop ? Math.floor(raw) % n : Math.min(n - 1, Math.floor(raw));
    const nextIdx = a.loop ? (idx + 1) % n : Math.min(n - 1, idx + 1);
    const frac = a.loop || idx < n - 1 ? raw - Math.floor(raw) : 0;
    const f1 = a.frames[idx],
      f2 = a.frames[nextIdx];
    const lerp = (u, v) => u + (v - u) * frac;
    const scale = lerp(f1.scale ?? 1, f2.scale ?? 1);
    const w = o.w * scale,
      h = o.h * scale;
    return {
      ...o,
      asset: f1.asset || o.asset,
      x: o.x + lerp(f1.x || 0, f2.x || 0) + (o.w - w) / 2,
      y: o.y + lerp(f1.y || 0, f2.y || 0) + (o.h - h) / 2,
      w,
      h,
      angle: o.angle + lerp(f1.angle || 0, f2.angle || 0),
      opacity: (o.opacity ?? 1) * lerp(f1.opacity ?? 1, f2.opacity ?? 1),
      color:
        f1.color && f2.color
          ? mixColor(f1.color, f2.color, frac)
          : f1.color || o.color,
    };
  }

  if (typeof Image !== "undefined") {
    for (const a of p.assets || []) {
      if (a.type === "image") {
        const img = new Image();
        images.set(a.id, img);
        img.onload = () => {
          if (!live && !stopped && ctx) draw();
        };
        img.src = a.src;
      }
      if (a.type === "audio" && live && typeof Audio !== "undefined") {
        sounds.set(a.id, new Audio(a.src));
      }
      if (a.type === "font" && typeof FontFace !== "undefined") {
        const f = new FontFace("custom" + fonts.size, `url(${a.src})`);
        fonts.set(a.id, f);
        f.load()
          .then(() => {
            if (!stopped) {
              document.fonts.add(f);
              if (!live && ctx) draw();
            }
          })
          .catch(() => {});
      }
    }
  }

  const hit = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  let byId = new Map();
  function initScene(sceneId) {
    activeId = sceneId;
    const sc = currentScene();
    byId = new Map(sc.objects.map((o) => [o.id, o]));
    for (const o of sc.objects) {
      o.spawnX = o.x;
      o.spawnY = o.y;
      o.vy = 0;
      o.patrolDir = 1;
      o.grounded = false;
      if (o.maxHp > 0 && !(o.hp > 0)) o.hp = o.maxHp;
      for (const b of o.blocks || []) {
        b.contact = false;
        b.timerAcc = 0;
      }
    }
    vfx.length = 0;
    weatherDrops.length = 0;
    const wKind = sc.weather || "none";
    if (wKind !== "none") {
      const count = wKind === "rain" ? 75 : wKind === "snow" ? 55 : 28;
      for (let i = 0; i < count; i++) {
        weatherDrops.push({
          x: Math.random() * 960,
          y: Math.random() * 540,
          vx: wKind === "rain" ? -45 : wKind === "snow" ? (Math.random() - 0.5) * 24 : (Math.random() - 0.5) * 26,
          vy: wKind === "rain" ? 420 + Math.random() * 140 : wKind === "snow" ? 35 + Math.random() * 35 : (Math.random() - 0.5) * 20,
          s: wKind === "rain" ? 10 : wKind === "snow" ? 2 + Math.random() * 3 : 3,
          p: Math.random() * Math.PI * 2,
        });
      }
    }
    first = true;
    fade = 0.65;
    if (live && sc.music && sounds.has(sc.music)) {
      if (musicEl) musicEl.pause();
      musicEl = sounds.get(sc.music);
      musicEl.loop = true;
      musicEl.volume = sc.musicVolume ?? 0.5;
      musicEl.currentTime = 0;
      musicEl.play().catch(() => {});
    }
    log("Scene: " + sc.name);
  }
  initScene(activeId);

  function spawnParticles(o, count, cfg) {
    const c = cfg || o.particles || {
      life: 0.6,
      speed: 110,
      spread: 360,
      gravity: 260,
      size: 5,
      color: o.color || "#ffd35c",
      colorEnd: "#ff5577",
      shape: "square",
    };
    const cx = o.x + o.w / 2,
      cy = o.y + o.h / 2;
    for (let i = 0; i < count && vfx.length < 400; i++) {
      const ang = ((Math.random() - 0.5) * (c.spread || 360) - 90) * (Math.PI / 180);
      const spd = (c.speed || 90) * (0.4 + Math.random() * 0.8);
      vfx.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: c.life || 0.6,
        max: c.life || 0.6,
        gravity: c.gravity ?? 240,
        size: c.size || 5,
        color: c.color || "#ffd35c",
        colorEnd: c.colorEnd || "#ff5577",
        shape: c.shape || "square",
      });
    }
  }

  function drawTiles(o) {
    const t = o.tiles;
    if (!t || !ctx) return;
    const s = t.size,
      cols = t.cols || Math.ceil(960 / s);
    for (let i = 0; i < t.cells.length; i++) {
      const id = t.cells[i];
      if (!id) continue;
      const img = images.get(id);
      const x = -o.w / 2 + (i % cols) * s,
        y = -o.h / 2 + Math.floor(i / cols) * s;
      if (img?.naturalWidth) ctx.drawImage(img, x, y, s, s);
      else {
        ctx.fillStyle = "#5c607a";
        ctx.fillRect(x, y, s, s);
      }
    }
  }

  function draw() {
    if (!ctx) return;
    const sc = currentScene();
    const cam = sc.camera || { x: 0, y: 0, zoom: 1, follow: "", bounds: false };
    const sx = live && shake > 0 ? (Math.random() - 0.5) * shake * 2 : 0;
    const sy = live && shake > 0 ? (Math.random() - 0.5) * shake * 2 : 0;
    ctx.imageSmoothingEnabled = p.settings?.pixelPerfect === false;
    ctx.fillStyle = sc.bg;
    ctx.fillRect(0, 0, 960, 540);

    const drawObj = (raw) => {
      if (raw.hidden) return;
      const o = live ? evalPose(raw, elapsed) : raw;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, o.opacity ?? 1));
      ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
      ctx.rotate((o.angle * Math.PI) / 180);
      ctx.fillStyle = o.color;
      if (o.tiles) {
        drawTiles(o);
      } else if (o.type === "image") {
        const img = images.get(o.asset);
        if (img?.naturalWidth)
          ctx.drawImage(img, -o.w / 2, -o.h / 2, o.w, o.h);
      } else if (o.type === "circle") {
        ctx.beginPath();
        ctx.ellipse(0, 0, o.w / 2, o.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.type === "rect") {
        ctx.fillRect(-o.w / 2, -o.h / 2, o.w, o.h);
      } else if (o.type === "text") {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `${o.h * 0.8}px ${fonts.get(o.font)?.family || "sans-serif"}`;
        let label = o.text || "";
        if (live && label.includes("{")) {
          const hero = sc.objects.find((x) => x.maxHp > 0);
          const hp = o.maxHp > 0 ? o.hp : hero ? hero.hp : 0;
          const maxHp = o.maxHp > 0 ? o.maxHp : hero ? hero.maxHp : 0;
          label = label
            .replaceAll("{score}", String(score))
            .replaceAll("{time}", String(Math.floor(elapsed)))
            .replaceAll("{scene}", sc.name || sc.id)
            .replaceAll("{hp}", String(hp))
            .replaceAll("{maxHp}", String(maxHp));
        }
        ctx.fillText(label, 0, 0, o.w);
      }
      ctx.restore();
      if (live && raw.maxHp > 0 && !raw.ui) {
        const pct = Math.max(0, Math.min(1, (raw.hp || 0) / raw.maxHp));
        ctx.fillStyle = "#12131acc";
        ctx.fillRect(o.x, o.y - 10, o.w, 6);
        ctx.fillStyle = pct > 0.35 ? "#66e3b1" : "#ff6b7d";
        ctx.fillRect(o.x + 1, o.y - 9, (o.w - 2) * pct, 4);
      }
      if (live && debugBoxes) {
        ctx.strokeStyle = "#66e3b1cc";
        ctx.lineWidth = 1;
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      }
    };

    ctx.save();
    if (live) {
      const z = cam.zoom || 1;
      ctx.translate(480 + sx, 270 + sy);
      ctx.scale(z, z);
      ctx.translate(-480 - (cam.x || 0), -270 - (cam.y || 0));
    }
    for (const o of sc.objects) if (!o.ui) drawObj(o);
    for (const pt of vfx) {
      const ratio = 1 - pt.life / pt.max;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = mixColor(pt.color, pt.colorEnd, ratio);
      if (pt.shape === "circle") {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.restore();
    }
    for (const o of sc.objects) {
      if (!o.hidden && !o.ui && o.glow > 0 && ctx.createRadialGradient) {
        const cx = o.x + o.w / 2,
          cy = o.y + o.h / 2;
        const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, o.glow);
        grad.addColorStop(0, (o.color || "#ffd35c") + "66");
        grad.addColorStop(1, (o.color || "#ffd35c") + "00");
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, o.glow, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();

    if (sc.ambient > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(10, 12, 24, ${Math.min(0.85, sc.ambient)})`;
      ctx.fillRect(0, 0, 960, 540);
      ctx.restore();
    }
    if (weatherDrops.length) {
      const wKind = sc.weather;
      ctx.save();
      for (const d of weatherDrops) {
        if (wKind === "rain") {
          ctx.strokeStyle = "#8bc8ff88";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x - 3, d.y + d.s);
          ctx.stroke();
        } else if (wKind === "snow") {
          ctx.fillStyle = "#ffffffbb";
          ctx.fillRect(d.x, d.y, d.s, d.s);
        } else {
          ctx.fillStyle = "#ffe67a";
          ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(elapsed * 2.4 + d.p));
          ctx.fillRect(d.x, d.y, d.s, d.s);
        }
      }
      ctx.restore();
    }

    for (const o of sc.objects) if (o.ui) drawObj(o);

    const hasScore = sc.objects.some((o) =>
      o.blocks.some((b) => b.action === "score"),
    );
    if (live && hasScore) {
      ctx.fillStyle = "#141533bb";
      ctx.fillRect(16, 16, 145, 40);
      ctx.fillStyle = "white";
      ctx.font = "bold 21px sans-serif";
      ctx.fillText("Score: " + score, 29, 44);
    }
    if (live && fade > 0.01) {
      ctx.fillStyle = `rgba(14,15,24,${Math.min(1, fade)})`;
      ctx.fillRect(0, 0, 960, 540);
    }
    if (ending) {
      ctx.fillStyle = "#141533b0";
      ctx.fillRect(0, 0, 960, 540);
      ctx.fillStyle = "white";
      ctx.font = "bold 54px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(ending, 480, 270);
      ctx.font = "22px sans-serif";
      ctx.fillText("Press R to restart", 480, 321);
      ctx.textAlign = "left";
    }
  }

  const dt = 1 / 120;
  function tick() {
    if (ending) return;
    elapsed += dt;
    shake = Math.max(0, shake - 28 * dt);
    fade = Math.max(0, fade - 2.4 * dt);

    const sc = currentScene();
    const solids = [];
    const nextSignals = new Set();
    let switchTo = "";

    for (const o of sc.objects) {
      if (o.tiles && o.tiles.solid && !o.hidden) {
        const s = o.tiles.size,
          cols = o.tiles.cols || Math.ceil(960 / s);
        for (let i = 0; i < o.tiles.cells.length; i++) {
          if (o.tiles.cells[i])
            solids.push({
              x: o.x + (i % cols) * s,
              y: o.y + Math.floor(i / cols) * s,
              w: s,
              h: s,
              tile: true,
            });
        }
      }
      if (o.particles && o.particles.active && !o.hidden && o.particles.rate > 0) {
        o.emitAcc = (o.emitAcc || 0) + o.particles.rate * dt;
        while (o.emitAcc >= 1) {
          o.emitAcc -= 1;
          spawnParticles(o, 1, o.particles);
        }
      }
      o.before = o.y;
      o.vy ??= 0;
      o.gravity = 0;
      o.bounce = false;
      for (const b of o.blocks || []) {
        const other = byId.get(b.target);
        const touch = other && !other.hidden && !o.hidden && hit(o, other);
        let timerHit = false;
        if (b.event === "timer") {
          const interval = Math.max(
            0.05,
            Number.isFinite(b.interval) ? b.interval : Math.abs(b.value) || 1,
          );
          b.timerAcc = (b.timerAcc || 0) + dt;
          if (b.timerAcc >= interval) {
            b.timerAcc -= interval;
            timerHit = true;
          }
        }
        const run = {
          tick: true,
          start: first,
          press: pressed.has(b.key),
          key: held.has(b.key),
          click: clicks.has(o.id),
          touch: touch && !b.contact,
          timer: timerHit,
          signal: b.signal && signals.has(b.signal),
        }[b.event];
        if (b.event === "touch") b.contact = !!touch;
        if (!run) continue;
        const n = b.value,
          step = ["tick", "key"].includes(b.event) ? dt : 1;
        switch (b.action) {
          case "dx":
            o.x += n * step;
            break;
          case "dy":
            o.y += n * step;
            break;
          case "rotate":
            o.angle += n * step;
            break;
          case "controls":
            o.x +=
              ((held.has("ArrowRight") || held.has("KeyD")) -
                (held.has("ArrowLeft") || held.has("KeyA"))) *
              n *
              dt;
            o.x = Math.max(0, Math.min(o.x, 960 - o.w));
            break;
          case "topdown":
            o.x +=
              ((held.has("ArrowRight") || held.has("KeyD")) -
                (held.has("ArrowLeft") || held.has("KeyA"))) *
              n *
              dt;
            o.y +=
              ((held.has("ArrowDown") || held.has("KeyS")) -
                (held.has("ArrowUp") || held.has("KeyW"))) *
              n *
              dt;
            o.x = Math.max(0, Math.min(o.x, 960 - o.w));
            o.y = Math.max(0, Math.min(o.y, 540 - o.h));
            break;
          case "patrol":
            o.patrolDir ??= 1;
            o.x += o.patrolDir * Math.abs(n) * dt;
            if (o.x <= 0 || o.x + o.w >= 960) {
              o.x = Math.max(0, Math.min(o.x, 960 - o.w));
              o.patrolDir *= -1;
            }
            break;
          case "gravity":
            o.gravity = n;
            break;
          case "jump":
            if (o.grounded || first) o.vy = -Math.abs(n);
            break;
          case "solid":
            if (!o.hidden) solids.push(o);
            break;
          case "bounce":
            o.bounce = true;
            break;
          case "score":
            score += n;
            log(`Score ${score}`);
            break;
          case "damage":
            if (o.maxHp > 0) {
              o.hp = Math.max(0, (o.hp ?? o.maxHp) - Math.abs(n || 1));
              shake = Math.max(shake, 5);
              log(`${o.name} HP: ${o.hp}/${o.maxHp}`);
              if (o.hp <= 0) {
                o.hidden = true;
                spawnParticles(o, 16);
              }
            }
            break;
          case "heal":
            if (o.maxHp > 0)
              o.hp = Math.min(o.maxHp, (o.hp || 0) + Math.abs(n || 1));
            break;
          case "shake":
            shake = Math.max(shake, Math.abs(n) || 8);
            break;
          case "particles":
            spawnParticles(o, Math.max(1, Math.min(40, Math.round(n) || 12)));
            break;
          case "hide":
            o.hidden = true;
            break;
          case "show":
            o.hidden = false;
            break;
          case "sound": {
            const s = sounds.get(b.asset);
            if (s) {
              s.volume = o.audio?.volume ?? 0.85;
              s.playbackRate = o.audio?.pitch ?? 1;
              if (s.paused) s.play().catch(() => {});
            }
            break;
          }
          case "scene":
            if (b.scene && scenes.some((s) => s.id === b.scene))
              switchTo = b.scene;
            break;
          case "emit":
            if (b.signal) {
              nextSignals.add(b.signal);
              log("Signal: " + b.signal);
            }
            break;
          case "checkpoint":
            o.spawnX = o.x;
            o.spawnY = o.y;
            log(`Checkpoint for ${o.name}`);
            break;
          case "respawn":
            o.x = o.spawnX ?? o.x;
            o.y = o.spawnY ?? o.y;
            o.vy = 0;
            o.hidden = false;
            if (o.maxHp > 0) o.hp = o.maxHp;
            break;
          case "win":
            ending = "You win!";
            log("Win");
            break;
          case "lose":
            ending = "Game over";
            log("Game over");
            break;
        }
      }
    }

    for (const o of sc.objects) {
      if (!o.gravity && !o.vy) continue;
      o.vy += o.gravity * dt;
      o.y += o.vy * dt;
      o.grounded = false;
      let floor = 540;
      for (const s of solids)
        if (
          s !== o &&
          o.before + o.h <= s.y + 0.01 &&
          o.x + o.w > s.x &&
          o.x < s.x + s.w
        )
          floor = Math.min(floor, s.y);
      if (o.y + o.h >= floor && o.vy >= 0) {
        o.y = floor - o.h;
        o.vy = o.bounce ? -Math.abs(o.vy) * 0.95 : 0;
        o.grounded = true;
      }
    }

    for (let i = vfx.length - 1; i >= 0; i--) {
      const pt = vfx[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        vfx.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
    for (const d of weatherDrops) {
      d.x = (d.x + d.vx * dt + 960) % 960;
      d.y = (d.y + d.vy * dt + 540) % 540;
    }

    if (sc.camera?.follow) {
      const target = byId.get(sc.camera.follow);
      if (target) {
        const tx = target.x + target.w / 2 - 480;
        const ty = target.y + target.h / 2 - 270;
        sc.camera.x += (tx - sc.camera.x) * Math.min(1, 8 * dt);
        sc.camera.y += (ty - sc.camera.y) * Math.min(1, 8 * dt);
        if (sc.camera.bounds) {
          sc.camera.x = Math.max(-960, Math.min(960, sc.camera.x));
          sc.camera.y = Math.max(-540, Math.min(540, sc.camera.y));
        }
      }
    }

    signals.clear();
    for (const sig of nextSignals) signals.add(sig);
    pressed.clear();
    clicks.clear();
    first = false;
    if (switchTo) initScene(switchTo);
  }

  function stop() {
    stopped = true;
    if (typeof cancelAnimationFrame !== "undefined") cancelAnimationFrame(raf);
    events.abort();
    if (typeof document !== "undefined" && document.fonts)
      for (const f of fonts.values()) document.fonts.delete(f);
    for (const s of sounds.values()) s.pause();
  }

  function step(ticks = 1, keys = []) {
    held.clear();
    for (const k of keys) {
      held.add(k);
      pressed.add(k);
    }
    for (let i = 0; i < ticks; i++) tick();
    return snapshot();
  }

  function snapshot() {
    const sc = currentScene();
    return {
      scene: sc.id,
      elapsed: Math.round(elapsed * 1000) / 1000,
      score,
      ending,
      fps: Math.round(fps),
      frameMs: Math.round(frameMs * 100) / 100,
      particles: vfx.length,
      objects: sc.objects.map((o) => ({
        id: o.id,
        name: o.name,
        x: Math.round(o.x * 10) / 10,
        y: Math.round(o.y * 10) / 10,
        hidden: !!o.hidden,
        hp: o.hp || 0,
        grounded: !!o.grounded,
      })),
      logs: logs.slice(-20),
    };
  }

  if (live && typeof window !== "undefined" && canvas) {
    const listen = (el, n, fn) =>
      el.addEventListener(n, fn, { signal: events.signal });
    listen(window, "keydown", (e) => {
      if (ending && e.code === "KeyR") {
        const fresh = structuredClone(project);
        const orig =
          (Array.isArray(fresh.scenes) &&
            fresh.scenes.find((s) => s.id === activeId)) ||
          fresh;
        currentScene().objects = orig.objects || [];
        ending = "";
        score = 0;
        pressed.clear();
        clicks.clear();
        initScene(activeId);
      }
      if (!e.repeat) pressed.add(e.code);
      held.add(e.code);
      if (
        ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          e.code,
        )
      )
        e.preventDefault();
    });
    listen(window, "keyup", (e) => held.delete(e.code));
    listen(window, "blur", () => {
      held.clear();
      pressed.clear();
    });
    listen(canvas, "pointerdown", (e) => {
      const r = canvas.getBoundingClientRect(),
        x = ((e.clientX - r.left) * 960) / r.width,
        y = ((e.clientY - r.top) * 540) / r.height;
      for (const o of currentScene().objects)
        if (!o.hidden && hit(o, { x, y, w: 1, h: 1 })) clicks.add(o.id);
    });
    let last = performance.now(),
      lag = 0;
    function frame(now) {
      if (stopped) return;
      const delta = Math.max(0.0001, (now - last) / 1000);
      last = now;
      if (!paused) {
        frameMs = delta * 1000;
        fps = fps ? fps * 0.9 + (1 / delta) * 0.1 : 1 / delta;
        lag += Math.min(0.1, delta);
        while (lag >= dt) {
          tick();
          lag -= dt;
        }
      } else if (opts.onStats) opts.onStats(snapshot());
      draw();
      if (opts.onStats && !paused) opts.onStats(snapshot());
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
  }
  function reset() {
    const src =
      (Array.isArray(pristine.scenes) &&
        pristine.scenes.find((s) => s.id === activeId)) ||
      pristine;
    currentScene().objects = structuredClone(src.objects || []);
    score = 0;
    ending = "";
    elapsed = 0;
    vfx.length = 0;
    signals.clear();
    pressed.clear();
    clicks.clear();
    held.clear();
    first = true;
    initScene(activeId);
    draw();
    return snapshot();
  }

  if (ctx) draw();
  return {
    draw,
    stop,
    images,
    step,
    snapshot,
    reset,
    pause: (on) => {
      paused = !!on;
      return paused;
    },
    setKeys: (keys = []) => {
      held.clear();
      pressed.clear();
      for (const k of keys) {
        held.add(k);
        pressed.add(k);
      }
    },
    setDebug: (on) => {
      debugBoxes = !!on;
    },
  };
}
if (typeof module !== "undefined" && module.exports) module.exports = { player };
