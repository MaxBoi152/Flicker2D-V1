"use strict";
// Shared Flicker2D project schema, normalization, validation, and auditing.
// Works in the browser (window.FlickerCore) and in Node.js (module.exports).
(function (root) {
  const EVENTS = [
    "start",
    "tick",
    "key",
    "press",
    "click",
    "touch",
    "timer",
    "signal",
  ];
  const ACTIONS = {
    controls: ["Arrow controls", 250],
    topdown: ["Top-down move", 220],
    gravity: ["Gravity", 1000],
    jump: ["Jump", 520],
    solid: ["Solid platform"],
    bounce: ["Bounce on landing"],
    patrol: ["Patrol X", 120],
    dx: ["Move X", 100],
    dy: ["Move Y", 100],
    rotate: ["Rotate", 90],
    score: ["Change score", 1],
    damage: ["Take damage", 1],
    heal: ["Heal", 1],
    shake: ["Screen shake", 8],
    particles: ["Burst particles", 14],
    hide: ["Hide"],
    show: ["Show"],
    sound: ["Play sound"],
    scene: ["Switch scene"],
    emit: ["Send signal"],
    checkpoint: ["Set checkpoint"],
    respawn: ["Respawn"],
    win: ["Win game"],
    lose: ["Game over"],
  };
  const OBJECT_TYPES = ["rect", "circle", "text", "image"];
  const ASSET_TYPES = ["image", "audio", "font"];
  const ANCHORS = [
    "top-left",
    "top-right",
    "bottom-left",
    "bottom-right",
    "center",
  ];
  const WEATHER = ["none", "rain", "snow", "fireflies"];
  const COLOR_RE = /^#[0-9a-f]{6}$/i;
  const DATA_URL_RE =
    /^data:(?:image|audio|font)\/[\w.+-]+;base64,[a-z0-9+/=]+$/i;

  const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const isId = (s) => typeof s === "string" && s.length > 0;
  const isColor = (c) => typeof c === "string" && COLOR_RE.test(c);

  function normalBlock(b) {
    const out = {
      event: "tick",
      action: "dx",
      value: 0,
      key: "",
      target: "",
      asset: "",
      ...(isObj(b) ? b : {}),
    };
    if (typeof out.signal !== "string") out.signal = "";
    if (typeof out.scene !== "string") out.scene = "";
    if (!Number.isFinite(out.value)) out.value = 0;
    if (out.interval !== undefined) {
      out.interval = Number.isFinite(out.interval)
        ? Math.max(0.05, Math.min(60, out.interval))
        : 1;
    }
    return out;
  }

  function normalAnimation(anim) {
    if (!isObj(anim) || !Array.isArray(anim.frames) || !anim.frames.length)
      return null;
    return {
      fps: Number.isFinite(anim.fps) ? Math.max(1, Math.min(60, anim.fps)) : 8,
      loop: anim.loop !== false,
      frames: anim.frames.map((f) => ({
        asset: typeof f?.asset === "string" ? f.asset : "",
        x: Number.isFinite(f?.x) ? f.x : 0,
        y: Number.isFinite(f?.y) ? f.y : 0,
        angle: Number.isFinite(f?.angle) ? f.angle : 0,
        scale: Number.isFinite(f?.scale) ? Math.max(0.05, f.scale) : 1,
        opacity: Number.isFinite(f?.opacity)
          ? Math.max(0, Math.min(1, f.opacity))
          : 1,
        color: isColor(f?.color) ? f.color : "",
      })),
    };
  }

  function normalParticles(pt) {
    if (!isObj(pt)) return null;
    return {
      active: pt.active !== false,
      rate: Number.isFinite(pt.rate) ? Math.max(0, Math.min(200, pt.rate)) : 18,
      life: Number.isFinite(pt.life)
        ? Math.max(0.05, Math.min(10, pt.life))
        : 0.7,
      speed: Number.isFinite(pt.speed) ? Math.max(0, pt.speed) : 90,
      spread: Number.isFinite(pt.spread) ? pt.spread : 360,
      gravity: Number.isFinite(pt.gravity) ? pt.gravity : 240,
      size: Number.isFinite(pt.size) ? Math.max(1, Math.min(48, pt.size)) : 5,
      color: isColor(pt.color) ? pt.color : "#ffd35c",
      colorEnd: isColor(pt.colorEnd) ? pt.colorEnd : "#ff5577",
      shape: pt.shape === "circle" ? "circle" : "square",
    };
  }

  function normalTiles(t) {
    if (!isObj(t) || !Array.isArray(t.cells)) return null;
    const size = Number.isFinite(t.size)
      ? Math.max(8, Math.min(128, Math.round(t.size)))
      : 32;
    const cols = Math.ceil(960 / size);
    const rows = Math.ceil(540 / size);
    const cells = Array.from({ length: cols * rows }, (_, i) =>
      typeof t.cells[i] === "string" ? t.cells[i] : "",
    );
    return { size, cols, rows, cells, solid: t.solid !== false };
  }

  function normalObject(o) {
    const out = {
      id: isId(o?.id) ? o.id : "obj-" + Math.random().toString(36).slice(2, 9),
      name: isId(o?.name) ? o.name : o?.type || "Object",
      type: OBJECT_TYPES.includes(o?.type) ? o.type : "rect",
      x: Number.isFinite(o?.x) ? o.x : 0,
      y: Number.isFinite(o?.y) ? o.y : 0,
      w: Number.isFinite(o?.w) && o.w > 0 ? o.w : 64,
      h: Number.isFinite(o?.h) && o.h > 0 ? o.h : 64,
      angle: Number.isFinite(o?.angle) ? o.angle : 0,
      color: isColor(o?.color) ? o.color : "#ffffff",
      text: typeof o?.text === "string" ? o.text : "",
      asset: typeof o?.asset === "string" ? o.asset : "",
      font: typeof o?.font === "string" ? o.font : "",
      hidden: !!o?.hidden,
      locked: !!o?.locked,
      opacity: Number.isFinite(o?.opacity)
        ? Math.max(0, Math.min(1, o.opacity))
        : 1,
      layer: isId(o?.layer) ? o.layer : "Main",
      tags: Array.isArray(o?.tags)
        ? o.tags.filter((x) => typeof x === "string" && x.trim())
        : [],
      group: typeof o?.group === "string" ? o.group : "",
      ui: !!o?.ui,
      anchor: ANCHORS.includes(o?.anchor) ? o.anchor : "top-left",
      hp: Number.isFinite(o?.hp) ? Math.max(0, o.hp) : 0,
      maxHp: Number.isFinite(o?.maxHp) ? Math.max(0, o.maxHp) : 0,
      glow: Number.isFinite(o?.glow) ? Math.max(0, Math.min(400, o.glow)) : 0,
      blocks: Array.isArray(o?.blocks) ? o.blocks.map(normalBlock) : [],
    };
    const anim = normalAnimation(o?.animation);
    if (anim) out.animation = anim;
    const pt = normalParticles(o?.particles);
    if (pt) out.particles = pt;
    const tiles = normalTiles(o?.tiles);
    if (tiles) out.tiles = tiles;
    if (isObj(o?.audio)) {
      out.audio = {
        volume: Number.isFinite(o.audio.volume)
          ? Math.max(0, Math.min(1, o.audio.volume))
          : 0.8,
        pitch: Number.isFinite(o.audio.pitch)
          ? Math.max(0.25, Math.min(3, o.audio.pitch))
          : 1,
        loop: !!o.audio.loop,
        spatial: !!o.audio.spatial,
        radius: Number.isFinite(o.audio.radius)
          ? Math.max(32, o.audio.radius)
          : 360,
      };
    }
    return out;
  }

  function normalScene(s, fallbackBg, fallbackObjects) {
    return {
      id: isId(s?.id) ? s.id : "main",
      name: isId(s?.name) ? s.name : "Main Scene",
      bg: isColor(s?.bg) ? s.bg : isColor(fallbackBg) ? fallbackBg : "#32364c",
      objects: Array.isArray(s?.objects)
        ? s.objects.map(normalObject)
        : Array.isArray(fallbackObjects)
          ? fallbackObjects.map(normalObject)
          : [],
      camera: {
        x: Number.isFinite(s?.camera?.x) ? s.camera.x : 0,
        y: Number.isFinite(s?.camera?.y) ? s.camera.y : 0,
        zoom: Number.isFinite(s?.camera?.zoom)
          ? Math.max(0.25, Math.min(4, s.camera.zoom))
          : 1,
        follow: typeof s?.camera?.follow === "string" ? s.camera.follow : "",
        bounds: !!s?.camera?.bounds,
      },
      music: typeof s?.music === "string" ? s.music : "",
      musicVolume: Number.isFinite(s?.musicVolume)
        ? Math.max(0, Math.min(1, s.musicVolume))
        : 0.5,
      weather: WEATHER.includes(s?.weather) ? s.weather : "none",
      ambient: Number.isFinite(s?.ambient)
        ? Math.max(0, Math.min(0.85, s.ambient))
        : 0,
    };
  }

  // Keep top-level bg/objects synced with the active scene for v1 compatibility.
  function syncActiveScene(p) {
    const active =
      p.scenes.find((s) => s.id === p.activeScene) || p.scenes[0];
    p.activeScene = active.id;
    p.bg = active.bg;
    p.objects = active.objects;
    return active;
  }

  function normalizeProject(raw) {
    if (!isObj(raw)) throw Error("Not a valid Flicker2D project");
    const scenes =
      Array.isArray(raw.scenes) && raw.scenes.length
        ? raw.scenes.map((s) => normalScene(s))
        : [normalScene({ id: "main", name: "Main Scene" }, raw.bg, raw.objects)];
    const p = {
      version: 1,
      name: isId(raw.name) ? raw.name : "Untitled Game",
      bg: isColor(raw.bg) ? raw.bg : scenes[0].bg,
      objects: scenes[0].objects,
      scenes,
      activeScene:
        typeof raw.activeScene === "string" &&
        scenes.some((s) => s.id === raw.activeScene)
          ? raw.activeScene
          : scenes[0].id,
      assets: Array.isArray(raw.assets)
        ? raw.assets.map((a) => ({
            id: a.id,
            name: a.name,
            type: a.type,
            src: a.src,
            folder: typeof a.folder === "string" ? a.folder : "",
            tags: Array.isArray(a.tags)
              ? a.tags.filter((x) => typeof x === "string")
              : [],
          }))
        : [],
      prefabs: Array.isArray(raw.prefabs)
        ? raw.prefabs
            .filter((pf) => isObj(pf) && isId(pf.id) && isObj(pf.template))
            .map((pf) => ({
              id: pf.id,
              name: isId(pf.name) ? pf.name : pf.template.name || "Prefab",
              template: normalObject(pf.template),
            }))
        : [],
      settings: {
        width: 960,
        height: 540,
        pixelPerfect: raw.settings?.pixelPerfect !== false,
        gridSize: Number.isFinite(raw.settings?.gridSize)
          ? Math.max(4, Math.min(128, Math.round(raw.settings.gridSize)))
          : 16,
        showRulers: !!raw.settings?.showRulers,
      },
    };
    syncActiveScene(p);
    return p;
  }

  function validateProject(data) {
    const ok = (test, msg) => {
      if (!test) throw Error(msg || "Not a valid Flicker2D project");
    };
    ok(isObj(data), "Project must be an object");
    ok(data.version === 1 || data.version === 2, "Unsupported project version");
    ok(isId(data.name), "Project name required");
    ok(Array.isArray(data.assets), "Assets array required");

    const assets = new Map();
    for (const a of data.assets) {
      ok(
        isObj(a) &&
          isId(a.id) &&
          isId(a.name) &&
          ASSET_TYPES.includes(a.type) &&
          typeof a.src === "string" &&
          DATA_URL_RE.test(a.src) &&
          a.src.startsWith("data:" + a.type + "/"),
        `Invalid asset ${a?.id || ""}`,
      );
      ok(!assets.has(a.id), `Duplicate asset ID ${a.id}`);
      assets.set(a.id, a.type);
    }

    const p = normalizeProject(data);
    const sceneIds = new Set();
    for (const s of p.scenes) {
      ok(isId(s.id) && !sceneIds.has(s.id), `Duplicate scene ID ${s.id}`);
      sceneIds.add(s.id);
    }
    for (const s of p.scenes) {
      ok(isColor(s.bg), `Invalid background color on scene ${s.id}`);
      if (s.music)
        ok(
          assets.get(s.music) === "audio",
          `Invalid music asset on scene ${s.id}`,
        );
      const ids = new Set();
      for (const o of s.objects) {
        ok(isId(o.id) && !ids.has(o.id), `Duplicate object ID ${o.id}`);
        ids.add(o.id);
      }
      if (s.camera.follow)
        ok(
          ids.has(s.camera.follow),
          `Camera follow target ${s.camera.follow} not found in scene ${s.id}`,
        );
      for (const o of s.objects) {
        ok(
          isId(o.name) &&
            OBJECT_TYPES.includes(o.type) &&
            [o.x, o.y, o.w, o.h, o.angle].every(Number.isFinite) &&
            o.w > 0 &&
            o.h > 0 &&
            isColor(o.color) &&
            Array.isArray(o.blocks) &&
            typeof o.text === "string",
          `Invalid object ${o.id}`,
        );
        ok(
          !o.asset || assets.get(o.asset) === "image",
          `Invalid image asset on ${o.id}`,
        );
        ok(
          !o.font || assets.get(o.font) === "font",
          `Invalid font asset on ${o.id}`,
        );
        if (o.animation) {
          for (const f of o.animation.frames) {
            ok(
              !f.asset || assets.get(f.asset) === "image",
              `Invalid animation frame asset on ${o.id}`,
            );
          }
        }
        if (o.tiles) {
          for (const cell of o.tiles.cells) {
            ok(
              !cell || assets.get(cell) === "image",
              `Invalid tile asset ${cell} on ${o.id}`,
            );
          }
        }
        for (const b of o.blocks) {
          ok(EVENTS.includes(b.event), `Invalid block event ${b.event}`);
          ok(
            Object.hasOwn(ACTIONS, b.action),
            `Invalid block action ${b.action}`,
          );
          ok(Number.isFinite(b.value), `Invalid block value on ${o.id}`);
          if (b.event === "touch")
            ok(
              ids.has(b.target),
              `Missing touch target ${b.target} on ${o.id}`,
            );
          if (["key", "press"].includes(b.event))
            ok(
              /^[A-Za-z][A-Za-z0-9]*$/.test(b.key),
              `Invalid KeyboardEvent.code ${b.key} on ${o.id}`,
            );
          if (b.action === "sound")
            ok(
              assets.get(b.asset) === "audio",
              `Missing audio asset on ${o.id}`,
            );
          if (b.action === "scene" && b.scene)
            ok(
              sceneIds.has(b.scene),
              `Missing target scene ${b.scene} on ${o.id}`,
            );
        }
      }
    }
    return p;
  }

  function auditProject(raw) {
    const p = normalizeProject(raw);
    const issues = [];
    const usedAssets = new Set();
    const assetMap = new Map(p.assets.map((a) => [a.id, a]));
    const sceneIds = new Set(p.scenes.map((s) => s.id));
    for (const s of p.scenes) {
      if (s.music) {
        usedAssets.add(s.music);
        if (assetMap.get(s.music)?.type !== "audio")
          issues.push({
            level: "error",
            scene: s.id,
            message: `Scene "${s.name}" music asset is missing.`,
          });
      }
      if (!s.objects.length)
        issues.push({
          level: "info",
          scene: s.id,
          message: `Scene "${s.name}" has no objects yet.`,
        });
      const objIds = new Set(s.objects.map((o) => o.id));
      for (const o of s.objects) {
        if (o.asset) usedAssets.add(o.asset);
        if (o.font) usedAssets.add(o.font);
        if (o.type === "image" && (!o.asset || !assetMap.has(o.asset)))
          issues.push({
            level: "error",
            scene: s.id,
            object: o.id,
            message: `Sprite "${o.name}" has no valid image asset.`,
          });
        if (o.animation)
          for (const f of o.animation.frames)
            if (f.asset) usedAssets.add(f.asset);
        if (o.tiles)
          for (const c of o.tiles.cells) if (c) usedAssets.add(c);
        for (const b of o.blocks) {
          if (b.asset) usedAssets.add(b.asset);
          if (b.event === "touch" && !objIds.has(b.target))
            issues.push({
              level: "error",
              scene: s.id,
              object: o.id,
              message: `"${o.name}" has a touch block targeting missing object ${b.target}.`,
            });
          if (b.action === "sound" && assetMap.get(b.asset)?.type !== "audio")
            issues.push({
              level: "error",
              scene: s.id,
              object: o.id,
              message: `"${o.name}" plays a missing audio asset.`,
            });
          if (b.action === "scene" && (!b.scene || !sceneIds.has(b.scene)))
            issues.push({
              level: "warning",
              scene: s.id,
              object: o.id,
              message: `"${o.name}" switches to an unset or missing scene.`,
            });
        }
      }
    }
    const unused = p.assets.filter((a) => !usedAssets.has(a.id));
    if (unused.length)
      issues.push({
        level: "info",
        message: `${unused.length} unused asset(s) in library (included in exports until removed).`,
      });
    return {
      ok: !issues.some((i) => i.level === "error"),
      summary: {
        scenes: p.scenes.length,
        objects: p.scenes.reduce((n, s) => n + s.objects.length, 0),
        assets: p.assets.length,
        prefabs: p.prefabs.length,
        errors: issues.filter((i) => i.level === "error").length,
        warnings: issues.filter((i) => i.level === "warning").length,
      },
      issues,
    };
  }

  const api = {
    EVENTS,
    ACTIONS,
    OBJECT_TYPES,
    ASSET_TYPES,
    ANCHORS,
    WEATHER,
    normalBlock,
    normalAnimation,
    normalParticles,
    normalTiles,
    normalObject,
    normalScene,
    syncActiveScene,
    normalizeProject,
    validateProject,
    auditProject,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.FlickerCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
