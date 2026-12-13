"use strict";
// Animation timeline with frame interpolation, plus particle and audio tuning.
function animationPose(o, anim, seconds) {
  if (!anim?.frames?.length) return o;
  const n = anim.frames.length,
    raw = seconds * (anim.fps || 8);
  const idx = anim.loop ? Math.floor(raw) % n : Math.min(n - 1, Math.floor(raw));
  const next = anim.loop ? (idx + 1) % n : Math.min(n - 1, idx + 1);
  const frac = idx < n - 1 || anim.loop ? raw - Math.floor(raw) : 0;
  const a = anim.frames[idx],
    b = anim.frames[next];
  const lerp = (u, v) => u + (v - u) * frac;
  const scale = lerp(a.scale ?? 1, b.scale ?? 1),
    w = o.w * scale,
    h = o.h * scale;
  return {
    ...o,
    asset: a.asset || o.asset,
    x: o.x + lerp(a.x || 0, b.x || 0) + (o.w - w) / 2,
    y: o.y + lerp(a.y || 0, b.y || 0) + (o.h - h) / 2,
    w,
    h,
    angle: o.angle + lerp(a.angle || 0, b.angle || 0),
    opacity: (o.opacity ?? 1) * lerp(a.opacity ?? 1, b.opacity ?? 1),
    color: a.color || o.color,
  };
}

function openAnimation() {
  const o = selected();
  if (!o) return notice("Select an object to animate");
  let anim = structuredClone(
    o.animation || {
      fps: 8,
      loop: true,
      frames: [
        { asset: "", x: 0, y: 0, angle: 0, scale: 1, opacity: 1, color: "" },
        { asset: "", x: 0, y: -6, angle: 0, scale: 1, opacity: 1, color: "" },
      ],
    },
  );
  let frameIndex = 0,
    playing = true,
    onion = false,
    started = performance.now(),
    raf = 0;
  const assets = p.assets.filter((a) => a.type === "image");
  const images = new Map();
  for (const a of assets) {
    const img = new Image();
    img.src = a.src;
    images.set(a.id, img);
  }
  modal(
    `Animation — ${esc(o.name)}`,
    `<div class="anim-layout">
      <div class="anim-main">
        <canvas id="animCanvas" width="420" height="300"></canvas>
        <div class="row">
          <button id="animPlay" class="accent">Pause</button>
          <label>FPS <input id="animFps" type="number" min="1" max="60" value="${anim.fps}" style="width:64px"></label>
          <label><input id="animLoop" type="checkbox" ${anim.loop ? "checked" : ""}> Loop</label>
          <label><input id="animOnion" type="checkbox"> Onion skin</label>
          <span class="stretch"></span><span id="animTime" class="muted">0.00s</span>
        </div>
        <div id="animStrip" class="anim-strip"></div>
        <div class="row"><button id="animAdd">+ Frame</button><button id="animDup">Duplicate</button><button id="animDel">Delete</button><button id="animLeft">←</button><button id="animRight">→</button></div>
        <h3>Presets</h3>
        <div class="row"><button data-preset="bob">Bob</button><button data-preset="spin">Spin</button><button data-preset="pulse">Pulse</button><button data-preset="fade">Fade</button><button data-preset="shake">Shake</button></div>
      </div>
      <div class="anim-side">
        <h3>Frame ${frameIndex + 1}</h3>
        <div class="row"><label>Sprite</label><select id="afAsset"><option value="">Base sprite</option>${assets
          .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`)
          .join("")}</select></div>
        <div class="row"><label>X</label><input id="afX" type="number" value="0"><label>Y</label><input id="afY" type="number" value="0"></div>
        <div class="row"><label>Angle</label><input id="afAngle" type="number" value="0"><label>Scale</label><input id="afScale" type="number" step="0.05" min="0.05" value="1"></div>
        <div class="row"><label>Opacity</label><input id="afOpacity" type="range" min="0" max="1" step="0.05" value="1"></div>
        <div class="row"><label>Color</label><input id="afColor" type="color" value="#ffffff"><button id="afColorClear">Use sprite color</button></div>
        <div class="row">${btn("animApply", "save", "Save animation", "Save animation", "accent wide")}</div>
        <p class="muted">Frames interpolate position, angle, scale, opacity and color. Leave Sprite on “Base sprite” to keep the object's own image.</p>
      </div>
    </div>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => {
    cancelAnimationFrame(raf);
    $("modal").classList.remove("wide-modal");
  }, { once: true });

  const board = $("animCanvas"),
    g = board.getContext("2d");
  const frame = () => anim.frames[frameIndex] || anim.frames[0];
  function setFields() {
    const f = frame();
    $("afAsset").value = f.asset || "";
    $("afX").value = f.x;
    $("afY").value = f.y;
    $("afAngle").value = f.angle;
    $("afScale").value = f.scale;
    $("afOpacity").value = f.opacity;
    $("afColor").value = f.color || "#ffffff";
  }
  function strip() {
    $("animStrip").innerHTML = anim.frames
      .map((f, i) => {
        const src = f.asset ? p.assets.find((a) => a.id === f.asset)?.src : o.asset ? asset(o.asset)?.src : "";
        return `<button data-frame="${i}" class="${i === frameIndex ? "active" : ""}">${src ? `<img src="${esc(src)}" alt="">` : `<span>${i + 1}</span>`}<small>${i + 1}</small></button>`;
      })
      .join("");
    document.querySelectorAll("[data-frame]").forEach(
      (b) =>
        (b.onclick = () => {
          frameIndex = +b.dataset.frame;
          strip();
          setFields();
          draw();
        }),
    );
  }
  function draw() {
    const t = playing ? (performance.now() - started) / 1000 : frameIndex / (anim.fps || 8);
    const pose = animationPose(o, anim, t);
    g.clearRect(0, 0, 420, 300);
    g.fillStyle = "#171925";
    g.fillRect(0, 0, 420, 300);
    g.strokeStyle = "#2a2e40";
    for (let i = 0; i < 420; i += 30) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 300);
      g.stroke();
    }
    for (let i = 0; i < 300; i += 30) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(420, i);
      g.stroke();
    }
    const drawPose = (pr, alphaMult) => {
      const scale = Math.min(3, 260 / Math.max(pr.w, 1), 200 / Math.max(pr.h, 1));
      g.save();
      g.translate(210 + (pr.x - o.x), 150 + (pr.y - o.y));
      g.rotate((pr.angle * Math.PI) / 180);
      g.globalAlpha = Math.max(0, Math.min(1, (pr.opacity ?? 1) * alphaMult));
      g.scale(scale, scale);
      g.fillStyle = pr.color || o.color;
      const img = images.get(pr.asset);
      if (o.type === "image" && img?.naturalWidth) g.drawImage(img, -pr.w / 2, -pr.h / 2, pr.w, pr.h);
      else if (o.type === "circle") {
        g.beginPath();
        g.ellipse(0, 0, pr.w / 2, pr.h / 2, 0, 0, Math.PI * 2);
        g.fill();
      } else if (o.type === "text") {
        g.fillStyle = pr.color || "#fff";
        g.font = `${pr.h * 0.8}px sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(o.text || "Text", 0, 0);
      } else g.fillRect(-pr.w / 2, -pr.h / 2, pr.w, pr.h);
      g.restore();
    };
    if (onion && anim.frames.length > 1) {
      const prevIdx = (frameIndex - 1 + anim.frames.length) % anim.frames.length;
      drawPose(animationPose(o, anim, prevIdx / (anim.fps || 8)), 0.28);
    }
    drawPose(pose, 1);
    $("animTime").textContent = t.toFixed(2) + "s";
  }
  function loop() {
    draw();
    raf = requestAnimationFrame(loop);
  }
  function updateFrame(patch) {
    Object.assign(anim.frames[frameIndex], patch);
    strip();
    draw();
  }
  link("animPlay", () => {
    playing = !playing;
    started = performance.now();
    $("animPlay").textContent = playing ? "Pause" : "Play";
  });
  $("animFps").onchange = (e) => {
    anim.fps = clamp(Number(e.target.value) || 8, 1, 60);
    draw();
  };
  $("animLoop").onchange = (e) => (anim.loop = e.target.checked);
  $("animOnion").onchange = (e) => {
    onion = e.target.checked;
    draw();
  };
  link("animAdd", () => {
    anim.frames.push({ asset: "", x: 0, y: 0, angle: 0, scale: 1, opacity: 1, color: "" });
    frameIndex = anim.frames.length - 1;
    strip();
    setFields();
    draw();
  });
  link("animDup", () => {
    anim.frames.splice(frameIndex + 1, 0, structuredClone(frame()));
    frameIndex++;
    strip();
    setFields();
    draw();
  });
  link("animDel", () => {
    if (anim.frames.length < 2) return notice("An animation needs at least two frames");
    anim.frames.splice(frameIndex, 1);
    frameIndex = Math.min(frameIndex, anim.frames.length - 1);
    strip();
    setFields();
    draw();
  });
  link("animLeft", () => {
    frameIndex = (frameIndex - 1 + anim.frames.length) % anim.frames.length;
    strip();
    setFields();
    draw();
  });
  link("animRight", () => {
    frameIndex = (frameIndex + 1) % anim.frames.length;
    strip();
    setFields();
    draw();
  });
  for (const [id, key] of [["afAsset", "asset"], ["afX", "x"], ["afY", "y"], ["afAngle", "angle"], ["afScale", "scale"], ["afOpacity", "opacity"]])
    $(id).onchange = (e) =>
      updateFrame({
        [key]:
          key === "asset"
            ? e.target.value
            : key === "opacity"
              ? clamp(Number(e.target.value), 0, 1)
              : Number(e.target.value) || 0,
      });
  $("afColor").onchange = (e) => updateFrame({ color: e.target.value });
  link("afColorClear", () => updateFrame({ color: "" }));
  document.querySelectorAll("[data-preset]").forEach((b) => {
    b.onclick = () => {
      const base = { asset: "", x: 0, y: 0, angle: 0, scale: 1, opacity: 1, color: "" };
      const kind = b.dataset.preset;
      anim.frames =
        kind === "bob"
          ? [base, { ...base, y: -8 }, base, { ...base, y: -3 }]
          : kind === "spin"
            ? [base, { ...base, angle: 12 }, { ...base, angle: 0 }, { ...base, angle: -12 }]
            : kind === "pulse"
              ? [base, { ...base, scale: 1.12 }, base, { ...base, scale: 1.06 }]
              : kind === "fade"
                ? [base, { ...base, opacity: 0.65 }, { ...base, opacity: 0.35 }, { ...base, opacity: 0.65 }]
                : [base, { ...base, x: -6 }, { ...base, x: 6 }, { ...base, x: -3 }];
      anim.fps = kind === "spin" ? 10 : 8;
      frameIndex = 0;
      strip();
      setFields();
      draw();
      notice("Preset " + kind + " · review, then save");
    };
  });
  link("animApply", () => {
    change();
    o.animation = FlickerCore.normalAnimation(anim);
    $("modal").close();
    render();
    notice(`Animation saved with ${o.animation.frames.length} frames`);
  });
  setFields();
  strip();
  loop();
}

function openEffects() {
  const o = selected();
  if (!o) return notice("Select an object to tune effects");
  const cfg = structuredClone(
    o.particles || {
      active: true,
      rate: 18,
      life: 0.7,
      speed: 90,
      spread: 360,
      gravity: 240,
      size: 5,
      color: "#ffd35c",
      colorEnd: "#ff5577",
      shape: "square",
    },
  );
  const audio = structuredClone(
    o.audio || { volume: 0.8, pitch: 1, loop: false, spatial: false, radius: 360 },
  );
  const sounds = p.assets.filter((a) => a.type === "audio");
  let playing = true,
    raf = 0,
    parts = [],
    started = performance.now(),
    last = started;
  modal(
    `Effects — ${esc(o.name)}`,
    `<div class="anim-layout">
      <div class="anim-main">
        <canvas id="fxCanvas" width="420" height="300"></canvas>
        <div class="row"><button id="fxBurst" class="accent">Burst</button><button id="fxToggle">Pause</button><span class="stretch"></span><button id="fxClear">Clear particles</button></div>
        <p class="muted">Emitters follow this object in play. The preview uses the same settings as the runtime.</p>
        <h3>Particles</h3>
        <div class="row"><label>Rate</label><input id="fxRate" type="number" min="0" max="200" value="${cfg.rate}"><label>Life</label><input id="fxLife" type="number" min="0.05" max="10" step="0.05" value="${cfg.life}"></div>
        <div class="row"><label>Speed</label><input id="fxSpeed" type="number" min="0" value="${cfg.speed}"><label>Spread</label><input id="fxSpread" type="number" value="${cfg.spread}"></div>
        <div class="row"><label>Gravity</label><input id="fxGravity" type="number" value="${cfg.gravity}"><label>Size</label><input id="fxSize" type="number" min="1" max="48" value="${cfg.size}"></div>
        <div class="row"><label>Start</label><input id="fxColor" type="color" value="${cfg.color}"><label>End</label><input id="fxColorEnd" type="color" value="${cfg.colorEnd}"><select id="fxShape"><option value="square" ${cfg.shape === "square" ? "selected" : ""}>Square</option><option value="circle" ${cfg.shape === "circle" ? "selected" : ""}>Circle</option></select></div>
        <div class="row"><label><input id="fxActive" type="checkbox" ${cfg.active ? "checked" : ""}> Emit in play</label></div>
      </div>
      <div class="anim-side">
        <h3>Audio</h3>
        <div class="row"><label>Test sound</label><select id="fxSound"><option value="">Choose audio</option>${sounds
          .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`)
          .join("")}</select></div>
        <div class="row"><label>Volume</label><input id="axVol" type="range" min="0" max="1" step="0.05" value="${audio.volume}"></div>
        <div class="row"><label>Pitch</label><input id="axPitch" type="number" min="0.25" max="3" step="0.05" value="${audio.pitch}"></div>
        <div class="row"><label><input id="axLoop" type="checkbox" ${audio.loop ? "checked" : ""}> Loop</label><label><input id="axSpatial" type="checkbox" ${audio.spatial ? "checked" : ""}> Spatial</label></div>
        <div class="row"><label>Radius</label><input id="axRadius" type="number" min="32" value="${audio.radius}"></div>
        <div class="row"><button id="fxPlaySound">Test audio</button></div>
        <div class="row">${btn("fxApply", "save", "Save effects", "Save effects", "accent wide")}</div>
        <p class="muted">Add a Play sound block in Blocks to trigger this audio. Import sounds from Assets first.</p>
      </div>
    </div>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => {
    cancelAnimationFrame(raf);
    $("modal").classList.remove("wide-modal");
  }, { once: true });
  const board = $("fxCanvas"),
    g = board.getContext("2d");
  function read() {
    cfg.rate = clamp(Number($("fxRate").value) || 0, 0, 200);
    cfg.life = clamp(Number($("fxLife").value) || 0.7, 0.05, 10);
    cfg.speed = Math.max(0, Number($("fxSpeed").value) || 0);
    cfg.spread = Number($("fxSpread").value) || 360;
    cfg.gravity = Number($("fxGravity").value) || 0;
    cfg.size = clamp(Number($("fxSize").value) || 5, 1, 48);
    cfg.color = $("fxColor").value;
    cfg.colorEnd = $("fxColorEnd").value;
    cfg.shape = $("fxShape").value;
    cfg.active = $("fxActive").checked;
    audio.volume = Number($("axVol").value);
    audio.pitch = clamp(Number($("axPitch").value) || 1, 0.25, 3);
    audio.loop = $("axLoop").checked;
    audio.spatial = $("axSpatial").checked;
    audio.radius = Math.max(32, Number($("axRadius").value) || 360);
  }
  function burst(n = 26) {
    for (let i = 0; i < n; i++) {
      const ang = ((Math.random() - 0.5) * cfg.spread - 90) * (Math.PI / 180),
        spd = cfg.speed * (0.4 + Math.random() * 0.8);
      parts.push({
        x: 210,
        y: 150,
        vx: Math.cos(ang) * spd * 0.9,
        vy: Math.sin(ang) * spd * 0.9,
        life: cfg.life,
        max: cfg.life,
      });
    }
  }
  function frame(now) {
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (playing) {
      const rate = cfg.active ? cfg.rate : 0;
      cfg.emit = (cfg.emit || 0) + rate * delta;
      while (cfg.emit >= 1) {
        cfg.emit -= 1;
        burst(1);
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= delta;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.vy += cfg.gravity * delta;
        p.x += p.vx * delta;
        p.y += p.vy * delta;
      }
    }
    g.fillStyle = "#171925";
    g.fillRect(0, 0, 420, 300);
    g.strokeStyle = "#2a2e40";
    g.strokeRect(0.5, 0.5, 419, 299);
    g.fillStyle = o.color;
    g.beginPath();
    g.arc(210, 150, 16, 0, Math.PI * 2);
    g.fill();
    for (const p of parts) {
      const ratio = 1 - p.life / p.max;
      g.fillStyle = ratio > 0.5 ? cfg.colorEnd : cfg.color;
      g.globalAlpha = Math.max(0, p.life / p.max);
      if (cfg.shape === "circle") {
        g.beginPath();
        g.arc(p.x, p.y, cfg.size / 2, 0, Math.PI * 2);
        g.fill();
      } else g.fillRect(p.x - cfg.size / 2, p.y - cfg.size / 2, cfg.size, cfg.size);
    }
    g.globalAlpha = 1;
    g.fillStyle = "#fff";
    g.font = "14px sans-serif";
    g.fillText(`${parts.length} particles · ${cfg.active ? cfg.rate + "/s" : "paused emitter"}`, 12, 22);
    raf = requestAnimationFrame(frame);
  }
  link("fxBurst", () => {
    read();
    burst(40);
  });
  link("fxToggle", () => {
    playing = !playing;
    $("fxToggle").textContent = playing ? "Pause" : "Play";
  });
  link("fxClear", () => (parts = []));
  link("fxPlaySound", () => {
    const a = p.assets.find((x) => x.id === $("fxSound").value);
    if (!a) return notice("Import or choose an audio asset");
    const s = new Audio(a.src);
    read();
    s.volume = audio.volume;
    s.playbackRate = audio.pitch;
    s.play().catch(() => notice("Browser blocked audio playback"));
  });
  link("fxApply", () => {
    read();
    change();
    o.particles = { ...cfg };
    delete o.particles.emit;
    o.audio = { ...audio };
    $("modal").close();
    render();
    notice("Effects saved");
  });
  burst(18);
  frame(started);
}
