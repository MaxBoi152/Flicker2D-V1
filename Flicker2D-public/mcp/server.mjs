#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";

const require = createRequire(import.meta.url);
const Core = require("../editor/project.js");
const { player } = require("../editor/runtime.js");

const args = process.argv.slice(2);
if (args[0] === "--project") args.shift();
if (args.length !== 1 || !/\.flicker$/i.test(args[0])) {
  console.error("Usage: node server.mjs /path/to/saved.flicker");
  process.exit(1);
}
const file = path.resolve(args[0]);
const check = (ok, message) => {
  if (!ok) throw new Error(message);
};
let directory;
function read() {
  check(
    fs.realpathSync(path.dirname(file)) === directory,
    "Project directory changed",
  );
  check(
    fs.lstatSync(file).isFile(),
    "Expected a regular project file, not a link",
  );
  return fs.readFileSync(file);
}
try {
  directory = fs.realpathSync(path.dirname(file));
  read();
} catch {
  console.error(
    "Select an existing, readable .flicker file (not a symbolic link).",
  );
  process.exit(1);
}

const string = { type: "string" },
  number = { type: "number" },
  boolean = { type: "boolean" };
const id = { ...string, minLength: 1 };
const color = { ...string, pattern: "^#[0-9a-fA-F]{6}$" };
const choice = (values) => ({ ...string, enum: values.split(" ") });
const array = (items) => ({ type: "array", items });
const loose = { type: "object" };
const object = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const block = object({
  event: choice("start tick key press click touch timer signal"),
  key: string,
  target: string,
  action: choice(Object.keys(Core.ACTIONS).join(" ")),
  value: number,
  interval: number,
  asset: string,
  scene: string,
  signal: string,
});
const animation = object(
  {
    fps: number,
    loop: boolean,
    frames: array(
      object({
        asset: string,
        x: number,
        y: number,
        angle: number,
        scale: number,
        opacity: number,
        color: string,
      }),
    ),
  },
  ["frames"],
);
const fields = {
  name: string,
  type: choice("rect circle text image"),
  x: number,
  y: number,
  w: number,
  h: number,
  angle: number,
  color,
  text: string,
  asset: string,
  font: string,
  hidden: boolean,
  locked: boolean,
  opacity: number,
  layer: string,
  tags: array(string),
  group: string,
  ui: boolean,
  anchor: choice(
    "top-left top-right bottom-left bottom-right center",
  ),
  hp: number,
  maxHp: number,
  glow: number,
  blocks: array(block),
  animation,
  particles: loose,
  tiles: loose,
  audio: loose,
};
const camera = object({
  x: number,
  y: number,
  zoom: number,
  follow: string,
  bounds: boolean,
});
const sceneChanges = object({
  name: string,
  bg: color,
  music: string,
  musicVolume: number,
  weather: choice("none rain snow fireflies"),
  ambient: number,
  camera,
});
const sceneArg = {
  ...string,
  description:
    "Scene ID or name. Omit to use the active scene; edits to other scenes leave the active scene unchanged.",
};

function validate(schema, v, label) {
  if (schema.type === "object") {
    check(
      v !== null && typeof v === "object" && !Array.isArray(v),
      `${label} must be an object`,
    );
    for (const k of schema.required || [])
      check(Object.hasOwn(v, k), `${label}.${k} required`);
    for (const [k, value] of Object.entries(v)) {
      if (schema.additionalProperties === false)
        check(
          Object.hasOwn(schema.properties, k),
          `Unknown field ${label}.${k}`,
        );
      if (schema.properties?.[k]) validate(schema.properties[k], value, `${label}.${k}`);
    }
  } else if (schema.type === "array") {
    check(Array.isArray(v), `${label} must be an array`);
    v.forEach((item, i) => validate(schema.items, item, `${label}[${i}]`));
  } else {
    check(typeof v === schema.type, `Invalid ${label}: expected ${schema.type}`);
    if (schema.type === "number") check(Number.isFinite(v), `Invalid ${label}`);
    if (schema.enum)
      check(schema.enum.includes(v), `${label}: expected ${schema.enum.join(", ")}`);
    if (schema.pattern)
      check(new RegExp(schema.pattern).test(v), `Invalid ${label}`);
    if (schema.minLength)
      check(v.length >= schema.minLength, `${label} cannot be empty`);
  }
}

function sceneOf(p, arg, required = true) {
  if (arg) {
    const s = p.scenes.find((x) => x.id === arg || x.name === arg);
    check(s, `Scene "${arg}" not found`);
    return s;
  }
  const s = p.scenes.find((x) => x.id === p.activeScene) || p.scenes[0];
  check(s || !required, "Project has no scenes");
  return s;
}
function find(scene, objId) {
  const o = scene.objects.find((x) => x.id === objId);
  check(o, `Object "${objId}" not found in scene "${scene.name}"`);
  return o;
}
function locate(p, objId, arg) {
  if (arg) {
    const s = sceneOf(p, arg);
    return { scene: s, object: find(s, objId) };
  }
  for (const s of p.scenes) {
    const o = s.objects.find((x) => x.id === objId);
    if (o) return { scene: s, object: o };
  }
  throw Error(`Object "${objId}" not found in any scene`);
}
function cleanRefs(scene, objId) {
  let removed = 0;
  for (const o of scene.objects) {
    const before = o.blocks.length;
    o.blocks = o.blocks.filter((b) => !(b.event === "touch" && b.target === objId));
    removed += before - o.blocks.length;
  }
  if (scene.camera.follow === objId) scene.camera.follow = "";
  return removed;
}
function uniqueId(prefix, taken) {
  const base =
    String(prefix || "item")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 26) || "item";
  let out = base,
    n = 2;
  while (taken.has(out)) out = `${base}-${n++}`;
  return out;
}
function commit(p, before, result) {
  Core.syncActiveScene(p);
  const checked = Core.validateProject(p);
  const suffix = `${Date.now()}-${randomUUID()}`;
  const backup = `${file}.${suffix}.bak`,
    temp = `${file}.${suffix}.tmp`;
  const next = JSON.stringify(checked, null, 2) + "\n";
  fs.writeFileSync(backup, before, { flag: "wx", mode: 0o600 });
  const fd = fs.openSync(temp, "wx", 0o600);
  try {
    try {
      fs.writeFileSync(fd, next);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    check(
      read().equals(before),
      "Project changed during edit. Inspect and retry.",
    );
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
  const audit = Core.auditProject(checked);
  return {
    result,
    backup: path.basename(backup),
    audit: {
      ok: audit.ok,
      summary: audit.summary,
      issues: audit.issues.filter((i) => i.level !== "info"),
    },
  };
}

const tools = [];
const handlers = new Map();
function tool(name, description, inputSchema, run) {
  tools.push({ name, description, inputSchema });
  handlers.set(name, run);
}

tool(
  "inspect_project",
  "Read the whole project: scenes, objects, components, prefabs and settings. Asset names and IDs are included; base64 data is omitted. Start here.",
  object({ scene: { ...string, description: "Optional scene to place first in the response" } }),
  (p, a) => {
    const scene = a.scene ? sceneOf(p, a.scene) : null;
    const scenes = scene
      ? [scene, ...p.scenes.filter((s) => s !== scene)]
      : p.scenes;
    return {
      version: p.version,
      name: p.name,
      activeScene: p.activeScene,
      settings: p.settings,
      scenes,
      prefabs: p.prefabs,
      assets: p.assets.map(({ id, name, type, folder, tags }) => ({
        id,
        name,
        type,
        folder,
        tags,
      })),
    };
  },
);

tool(
  "audit_project",
  "Validate references and report errors, warnings and unused assets with scene/object IDs. Run after changes.",
  object({}),
  (p) => Core.auditProject(p),
);

tool(
  "list_scenes",
  "List scenes with IDs, names, camera, music and object counts.",
  object({}),
  (p) => ({
    activeScene: p.activeScene,
    scenes: p.scenes.map((s) => ({
      id: s.id,
      name: s.name,
      bg: s.bg,
      music: s.music,
      musicVolume: s.musicVolume,
      camera: s.camera,
      objects: s.objects.length,
    })),
  }),
);

tool(
  "add_scene",
  "Add a scene. Returns its ID. Set makeActive to show it as the top-level scene.",
  object(
    {
      id: string,
      name: { ...string, minLength: 1 },
      bg: color,
      music: string,
      musicVolume: number,
      makeActive: boolean,
    },
    ["name"],
  ),
  (p, a) => {
    const scene = Core.normalScene({
      id: a.id || uniqueId(a.name, new Set(p.scenes.map((s) => s.id))),
      name: a.name,
      bg: a.bg,
      music: a.music,
      musicVolume: a.musicVolume,
      objects: [],
    });
    check(!p.scenes.some((s) => s.id === scene.id), `Duplicate scene ID ${scene.id}`);
    p.scenes.push(scene);
    if (a.makeActive) p.activeScene = scene.id;
    return scene;
  },
);

tool(
  "update_scene",
  "Patch a scene's name, background, music, volume or camera. Camera changes merge with current values.",
  object({ scene: sceneArg, changes: sceneChanges }, ["changes"]),
  (p, a) => {
    const scene = sceneOf(p, a.scene);
    check(Object.keys(a.changes).length, "Specify at least one change");
    if (a.changes.camera)
      scene.camera = { ...scene.camera, ...a.changes.camera };
    for (const k of ["name", "bg", "music", "musicVolume", "weather", "ambient"])
      if (Object.hasOwn(a.changes, k)) scene[k] = a.changes[k];
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return scene;
  },
);

tool(
  "set_active_scene",
  "Make a scene the active one used by top-level objects and Play.",
  object({ scene: { ...sceneArg, description: "Scene ID or name to activate" } }, [
    "scene",
  ]),
  (p, a) => {
    const scene = sceneOf(p, a.scene);
    p.activeScene = scene.id;
    Core.syncActiveScene(p);
    return { activeScene: scene.id, name: scene.name };
  },
);

tool(
  "remove_scene",
  "Delete a scene and its objects. Other scenes' switch-to-scene blocks pointing at it are cleared.",
  object({ scene: { ...sceneArg, description: "Scene ID or name to delete" } }, [
    "scene",
  ]),
  (p, a) => {
    const scene = sceneOf(p, a.scene);
    check(p.scenes.length > 1, "A project needs at least one scene");
    p.scenes = p.scenes.filter((s) => s !== scene);
    for (const s of p.scenes) {
      if (s.id === scene.id) continue;
      for (const o of s.objects)
        for (const b of o.blocks)
          if (b.action === "scene" && b.scene === scene.id) b.scene = "";
    }
    if (p.activeScene === scene.id) p.activeScene = p.scenes[0].id;
    Core.syncActiveScene(p);
    return { removed: scene.id, activeScene: p.activeScene };
  },
);

tool(
  "find_objects",
  "Find objects by name text, type, tag or layer. Searches every scene unless scene is set.",
  object({
    query: string,
    type: choice("rect circle text image"),
    tag: string,
    layer: string,
    scene: sceneArg,
  }),
  (p, a) => {
    const scenes = a.scene ? [sceneOf(p, a.scene)] : p.scenes;
    const q = (a.query || "").toLowerCase();
    const out = [];
    for (const s of scenes)
      for (const o of s.objects) {
        if (q && !o.name.toLowerCase().includes(q)) continue;
        if (a.type && o.type !== a.type) continue;
        if (a.tag && !(o.tags || []).includes(a.tag)) continue;
        if (a.layer && o.layer !== a.layer) continue;
        out.push({
          scene: s.id,
          sceneName: s.name,
          id: o.id,
          name: o.name,
          type: o.type,
          x: o.x,
          y: o.y,
          w: o.w,
          h: o.h,
          tags: o.tags,
          layer: o.layer,
        });
      }
    return { count: out.length, objects: out };
  },
);

tool(
  "add_object",
  "Add an object to a scene. ID is generated if omitted. Defaults: (0,0), 100x100, white, visible, unlocked. Components: opacity, layer, tags, group, ui, anchor, hp/maxHp, blocks, animation, particles, tiles, audio.",
  object({ ...fields, scene: sceneArg, id }, ["type"]),
  (p, a) => {
    const scene = sceneOf(p, a.scene);
    const o = Core.normalObject({
      id: a.id || uniqueId(a.type, new Set(scene.objects.map((x) => x.id))),
      name: a.name || a.type,
      ...a,
    });
    check(!scene.objects.some((x) => x.id === o.id), `Duplicate object ID ${o.id}`);
    scene.objects.push(o);
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return o;
  },
);

tool(
  "update_object",
  "Patch object fields or components without changing its ID. Use set_blocks to replace behaviors.",
  object({ id, scene: sceneArg, changes: object(fields) }, ["id", "changes"]),
  (p, a) => {
    check(Object.keys(a.changes).length, "Specify changes");
    const { object: o, scene } = locate(p, a.id, a.scene);
    for (const [k, v] of Object.entries(a.changes)) {
      if (k === "blocks" && !Array.isArray(v)) continue;
      o[k] = v;
    }
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return o;
  },
);

tool(
  "remove_object",
  "Remove an object and clean touch references and camera follow in its scene. Set clean=false to leave references (validation will then fail).",
  object({ id, scene: sceneArg, clean: boolean }, ["id"]),
  (p, a) => {
    const { object: o, scene } = locate(p, a.id, a.scene);
    const cleared = a.clean === false ? 0 : cleanRefs(scene, o.id);
    scene.objects.splice(scene.objects.indexOf(o), 1);
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return { removed: o.id, name: o.name, clearedTouchBlocks: cleared };
  },
);

tool(
  "duplicate_object",
  "Copy an object. Touch blocks that target the original are retargeted to the copy when copying one object.",
  object(
    {
      id,
      scene: sceneArg,
      offsetX: number,
      offsetY: number,
      name: string,
    },
    ["id"],
  ),
  (p, a) => {
    const { object: src, scene } = locate(p, a.id, a.scene);
    const o = structuredClone(src);
    o.id = uniqueId(src.id + "-copy", new Set(scene.objects.map((x) => x.id)));
    o.name = a.name || src.name + " copy";
    o.x += a.offsetX ?? 16;
    o.y += a.offsetY ?? 16;
    o.locked = false;
    for (const b of o.blocks)
      if (b.event === "touch" && b.target === src.id) b.target = o.id;
    scene.objects.push(o);
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return o;
  },
);

tool(
  "set_blocks",
  "Replace all behavior blocks on an object. Use [] to clear. Events: start, tick, key, press, click, touch, timer, signal. Actions come from the shared editor palette.",
  object({ id, scene: sceneArg, blocks: array(block) }, ["id", "blocks"]),
  (p, a) => {
    const { object: o, scene } = locate(p, a.id, a.scene);
    o.blocks = a.blocks;
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return { id: o.id, blocks: o.blocks };
  },
);

tool(
  "batch_update",
  "Apply the same changes to several objects in one scene and one backup. Existing fields not listed are preserved.",
  object(
    {
      scene: sceneArg,
      ids: { type: "array", items: id, minItems: 1 },
      changes: object(fields),
    },
    ["ids", "changes"],
  ),
  (p, a) => {
    check(Object.keys(a.changes).length, "Specify changes");
    const scene = sceneOf(p, a.scene);
    const found = a.ids.map((x) => find(scene, x));
    for (const o of found) Object.assign(o, structuredClone(a.changes));
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return { updated: found.map((o) => o.id) };
  },
);

tool(
  "create_prefab",
  "Save an object as a reusable prefab stored in the project.",
  object({ id, scene: sceneArg, name: string, prefabId: string }, ["id"]),
  (p, a) => {
    const { object: o } = locate(p, a.id, a.scene);
    const template = structuredClone(o);
    template.id = randomUUID();
    const prefab = {
      id: a.prefabId || uniqueId(a.name || o.name, new Set(p.prefabs.map((x) => x.id))),
      name: a.name || o.name,
      template: Core.normalObject(template),
    };
    check(!p.prefabs.some((x) => x.id === prefab.id), `Duplicate prefab ID ${prefab.id}`);
    p.prefabs.push(prefab);
    return prefab;
  },
);

tool(
  "instantiate_prefab",
  "Place a prefab in a scene at an optional position. Invalid touch targets are cleared.",
  object(
    {
      prefab: id,
      scene: sceneArg,
      x: number,
      y: number,
      name: string,
    },
    ["prefab"],
  ),
  (p, a) => {
    const pf = p.prefabs.find((x) => x.id === a.prefab);
    check(pf, `Prefab "${a.prefab}" not found`);
    const scene = sceneOf(p, a.scene);
    const o = structuredClone(pf.template);
    o.id = uniqueId(pf.id, new Set(scene.objects.map((x) => x.id)));
    o.name = a.name || pf.name;
    if (a.x !== undefined) o.x = a.x;
    if (a.y !== undefined) o.y = a.y;
    for (const b of o.blocks)
      if (b.event === "touch" && !scene.objects.some((x) => x.id === b.target))
        b.target = "";
    scene.objects.push(o);
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return o;
  },
);

tool(
  "remove_prefab",
  "Delete a prefab. Placed objects are unaffected.",
  object({ prefab: id }, ["prefab"]),
  (p, a) => {
    const pf = p.prefabs.find((x) => x.id === a.prefab);
    check(pf, `Prefab "${a.prefab}" not found`);
    p.prefabs = p.prefabs.filter((x) => x !== pf);
    return { removed: pf.id, name: pf.name };
  },
);

tool(
  "add_tilemap",
  "Add a locked 960x540 tilemap object. Optionally fill it with one image asset and set collision.",
  object(
    {
      scene: sceneArg,
      name: string,
      size: number,
      solid: boolean,
      fill: { ...string, description: "Image asset ID used for every cell" },
    },
    [],
  ),
  (p, a) => {
    const scene = sceneOf(p, a.scene);
    const size = a.size ?? 32;
    check(
      Number.isInteger(size) && size >= 8 && size <= 128,
      "size must be an integer from 8 to 128",
    );
    const cols = Math.ceil(960 / size),
      rows = Math.ceil(540 / size);
    if (a.fill) {
      const asset = p.assets.find((x) => x.id === a.fill);
      check(asset?.type === "image", `Image asset "${a.fill}" not found`);
    }
    const o = Core.normalObject({
      id: uniqueId(a.name || "tilemap", new Set(scene.objects.map((x) => x.id))),
      name: a.name || "Tilemap",
      type: "rect",
      x: 0,
      y: 0,
      w: 960,
      h: 540,
      locked: true,
      layer: "Tiles",
      tags: ["tilemap"],
      tiles: {
        size,
        cols,
        rows,
        solid: a.solid !== false,
        cells: new Array(cols * rows).fill(a.fill || ""),
      },
    });
    scene.objects.unshift(o);
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return { object: o, cols, rows };
  },
);

tool(
  "set_tilemap",
  "Paint or replace a tilemap. cells is row-major and must match cols*rows; fill paints every cell with one image asset; solid toggles collision.",
  object(
    {
      id,
      scene: sceneArg,
      size: number,
      solid: boolean,
      cells: array(string),
      fill: string,
    },
    ["id"],
  ),
  (p, a) => {
    const { object: o, scene } = locate(p, a.id, a.scene);
    check(o.tiles, `Object "${o.id}" is not a tilemap`);
    if (a.size !== undefined) {
      const size = a.size;
      check(
        Number.isInteger(size) && size >= 8 && size <= 128,
        "size must be an integer from 8 to 128",
      );
      const cols = Math.ceil(960 / size),
        rows = Math.ceil(540 / size);
      o.tiles = {
        size,
        cols,
        rows,
        solid: a.solid !== undefined ? a.solid : o.tiles.solid,
        cells: new Array(cols * rows).fill(a.fill || ""),
      };
    }
    if (a.fill !== undefined) {
      check(
        !a.fill ||
          p.assets.some((x) => x.id === a.fill && x.type === "image"),
        `Image asset "${a.fill}" not found`,
      );
      o.tiles.cells.fill(a.fill);
    }
    if (a.solid !== undefined) o.tiles.solid = a.solid;
    if (a.cells !== undefined) {
      check(
        a.cells.length === o.tiles.cells.length,
        `cells must contain ${o.tiles.cells.length} entries for ${o.tiles.cols}x${o.tiles.rows}`,
      );
      o.tiles.cells = a.cells;
    }
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return {
      id: o.id,
      size: o.tiles.size,
      cols: o.tiles.cols,
      rows: o.tiles.rows,
      solid: o.tiles.solid,
      painted: o.tiles.cells.filter(Boolean).length,
    };
  },
);

tool(
  "set_animation",
  "Set or clear an object's interpolated animation. An empty frames array removes it. Frames can override sprite, offset, angle, scale, opacity and color.",
  object({ id, scene: sceneArg, fps: number, loop: boolean, frames: array(loose) }, [
    "id",
    "frames",
  ]),
  (p, a) => {
    const { object: o, scene } = locate(p, a.id, a.scene);
    if (!a.frames.length) {
      delete o.animation;
      return { id: o.id, animation: null };
    }
    const anim = Core.normalAnimation({
      fps: a.fps,
      loop: a.loop,
      frames: a.frames,
    });
    check(anim, "Provide at least one valid frame");
    o.animation = anim;
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return { id: o.id, animation: o.animation };
  },
);

tool(
  "set_particles",
  "Configure an object's particle emitter, or clear it with null. The runtime emits while playing unless active is false.",
  object({ id, scene: sceneArg, particles: loose }, ["id"]),
  (p, a) => {
    const { object: o, scene } = locate(p, a.id, a.scene);
    if (a.particles === null) {
      delete o.particles;
      return { id: o.id, particles: null };
    }
    o.particles = Core.normalParticles(a.particles || {});
    check(o.particles, "particles must be an object");
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return { id: o.id, particles: o.particles };
  },
);

// Pure-Node RGBA PNG encoder (zero external dependencies) for AI sprite creation.
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 4, "ascii");
  const body = Buffer.concat([head.subarray(4), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head, data, crc]);
}
function encodePng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}
function synthWavBase64(preset, seed = 42) {
  const rate = 22050;
  const dur =
    preset === "explosion" ? 0.42 : preset === "powerup" ? 0.35 : preset === "click" ? 0.08 : 0.22;
  const n = Math.floor(rate * dur);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(n * 2, 40);
  let s = (seed || 1) >>> 0,
    phase = 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      u = i / n;
    const env = Math.max(0, 1 - u) * Math.min(1, t * 90);
    let freq = 440,
      sample = 0;
    if (preset === "jump") {
      freq = 240 + u * 520;
      phase += (2 * Math.PI * freq) / rate;
      sample = Math.sin(phase) >= 0 ? 0.65 : -0.65;
    } else if (preset === "coin") {
      freq = u < 0.35 ? 987.77 : 1318.51;
      phase += (2 * Math.PI * freq) / rate;
      sample = Math.sin(phase) * 0.7;
    } else if (preset === "laser") {
      freq = 920 - u * 720;
      phase += (2 * Math.PI * freq) / rate;
      sample = ((phase / Math.PI) % 2) - 1;
    } else if (preset === "hit") {
      freq = 180 - u * 110;
      phase += (2 * Math.PI * freq) / rate;
      sample = rnd() * 0.6 + Math.sin(phase) * 0.4;
    } else if (preset === "explosion") {
      sample = rnd() * (1 - u * 0.5);
    } else if (preset === "powerup") {
      freq = 330 * Math.pow(2, Math.floor(u * 6) / 6);
      phase += (2 * Math.PI * freq) / rate;
      sample = Math.sin(phase) >= 0 ? 0.6 : -0.6;
    } else {
      freq = 720;
      phase += (2 * Math.PI * freq) / rate;
      sample = Math.sin(phase) * 0.6;
    }
    buf.writeInt16LE(
      Math.max(-32767, Math.min(32767, Math.round(sample * env * 22000))),
      44 + i * 2,
    );
  }
  return "data:audio/wav;base64," + buf.toString("base64");
}

tool(
  "run_game",
  "Deterministically simulate the game in the shared runtime (120 ticks/sec) with optional input steps, returning the final snapshot, score, ending, and logs.",
  object({
    scene: sceneArg,
    steps: array(
      object(
        {
          ticks: number,
          keys: array(string),
        },
        ["ticks"],
      ),
    ),
    ticks: number,
    keys: array(string),
  }),
  (p, a) => {
    const copy = structuredClone(p);
    if (a.scene) copy.activeScene = sceneOf(copy, a.scene).id;
    const game = player(null, copy, false);
    const schedule =
      Array.isArray(a.steps) && a.steps.length
        ? a.steps
        : [{ ticks: Math.min(2400, Math.max(1, Math.round(a.ticks || 120))), keys: a.keys || [] }];
    let total = 0;
    for (const s of schedule) {
      const n = Math.min(2400 - total, Math.max(0, Math.round(s.ticks || 0)));
      if (n <= 0) break;
      game.step(n, s.keys || []);
      total += n;
    }
    const snap = game.snapshot();
    game.stop();
    return { simulatedTicks: total, snapshot: snap };
  },
);

tool(
  "generate_sprite",
  "Create a real pixel-art PNG image asset in the project from ASCII pixel rows + palette (#rrggbb), or a procedural texture preset (grass, stone, brick, wood).",
  object(
    {
      id: string,
      name: { ...string, minLength: 1 },
      rows: array(string),
      palette: loose,
      preset: choice("grass stone brick wood"),
      size: number,
      seed: number,
      folder: string,
    },
    ["name"],
  ),
  (p, a) => {
    let w, h, rgba;
    if (Array.isArray(a.rows) && a.rows.length) {
      h = Math.min(64, a.rows.length);
      w = Math.min(64, Math.max(...a.rows.map((r) => r.length)));
      check(w > 0 && h > 0, "rows must be non-empty");
      rgba = Buffer.alloc(w * h * 4);
      const pal = a.palette || {};
      for (let y = 0; y < h; y++) {
        const row = a.rows[y] || "";
        for (let x = 0; x < w; x++) {
          const hex = pal[row[x]];
          if (typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex)) {
            const idx = (y * w + x) * 4;
            rgba[idx] = parseInt(hex.slice(1, 3), 16);
            rgba[idx + 1] = parseInt(hex.slice(3, 5), 16);
            rgba[idx + 2] = parseInt(hex.slice(5, 7), 16);
            rgba[idx + 3] = 255;
          }
        }
      }
    } else {
      const size = Math.max(8, Math.min(64, Math.round(a.size || 16)));
      w = h = size;
      rgba = Buffer.alloc(w * h * 4);
      let s = (a.seed || 42) >>> 0;
      const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      const sets = {
        grass: ["#24543b", "#469a33", "#86d737", "#d2f657"],
        stone: ["#4a4d5c", "#666a7d", "#84899e", "#373945"],
        brick: ["#8a3b3b", "#a64b42", "#6e2e33", "#c46350"],
        wood: ["#6a3d29", "#8a5236", "#542e1f", "#a86b45"],
      };
      const kind = a.preset || "grass";
      const pal = sets[kind] || sets.stone;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let hex;
          if (kind === "brick" && (y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 0))
            hex = "#38243b";
          else if (kind === "wood") hex = pal[Math.floor(y / 2 + rnd() * 1.3) % pal.length];
          else hex = pal[Math.floor(rnd() * pal.length)];
          const idx = (y * w + x) * 4;
          rgba[idx] = parseInt(hex.slice(1, 3), 16);
          rgba[idx + 1] = parseInt(hex.slice(3, 5), 16);
          rgba[idx + 2] = parseInt(hex.slice(5, 7), 16);
          rgba[idx + 3] = 255;
        }
      }
    }
    const assetId = a.id || uniqueId(a.name, new Set(p.assets.map((x) => x.id)));
    check(!p.assets.some((x) => x.id === assetId), `Duplicate asset ID ${assetId}`);
    const src = "data:image/png;base64," + encodePng(w, h, rgba).toString("base64");
    const entry = {
      id: assetId,
      name: a.name,
      type: "image",
      src,
      folder: a.folder || "AI Art",
      tags: ["generated", a.preset || "pixel"],
    };
    p.assets.unshift(entry);
    return { id: entry.id, name: entry.name, type: entry.type, width: w, height: h };
  },
);

tool(
  "generate_sfx",
  "Synthesize a retro WAV audio asset (coin, jump, laser, hit, explosion, powerup, click) and store it in the project.",
  object(
    {
      id: string,
      name: { ...string, minLength: 1 },
      preset: choice("coin jump laser hit explosion powerup click"),
      seed: number,
    },
    ["name", "preset"],
  ),
  (p, a) => {
    const assetId = a.id || uniqueId(a.name, new Set(p.assets.map((x) => x.id)));
    check(!p.assets.some((x) => x.id === assetId), `Duplicate asset ID ${assetId}`);
    const entry = {
      id: assetId,
      name: a.name,
      type: "audio",
      src: synthWavBase64(a.preset, a.seed || 42),
      folder: "SFX",
      tags: ["sfx", a.preset],
    };
    p.assets.unshift(entry);
    return { id: entry.id, name: entry.name, type: entry.type, preset: a.preset };
  },
);

tool(
  "add_ui_element",
  "Add a fixed HUD text (supports {score}, {hp}, {maxHp}, {time}, {scene}) or clickable UI button.",
  object(
    {
      scene: sceneArg,
      kind: choice("text button"),
      name: string,
      text: { ...string, minLength: 1 },
      anchor: choice("top-left top-right bottom-left bottom-right center"),
      color,
      action: choice("scene emit respawn"),
      targetScene: string,
      signal: string,
    },
    ["kind", "text"],
  ),
  (p, a) => {
    const scene = sceneOf(p, a.scene);
    const pos = {
      "top-left": [24, 20],
      "top-right": [736, 20],
      "bottom-left": [24, 474],
      "bottom-right": [736, 474],
      center: [380, 245],
    }[a.anchor || "top-left"];
    const taken = new Set(scene.objects.map((x) => x.id));
    if (a.kind === "text") {
      const o = Core.normalObject({
        id: uniqueId(a.name || "hud", taken),
        name: a.name || "HUD Text",
        type: "text",
        x: pos[0],
        y: pos[1],
        w: 220,
        h: 38,
        color: a.color || "#ffffff",
        text: a.text,
        ui: true,
        anchor: a.anchor || "top-left",
        layer: "UI",
        tags: ["hud"],
      });
      scene.objects.push(o);
      if (scene.id === p.activeScene) Core.syncActiveScene(p);
      return o;
    }
    const blk =
      a.action === "emit"
        ? { event: "click", action: "emit", signal: a.signal || "click" }
        : a.action === "respawn"
          ? { event: "click", action: "respawn" }
          : { event: "click", action: "scene", scene: a.targetScene || p.scenes[0].id };
    const bg = Core.normalObject({
      id: uniqueId((a.name || a.text) + "-box", taken),
      name: (a.name || a.text) + " Box",
      type: "rect",
      x: pos[0],
      y: pos[1],
      w: 200,
      h: 50,
      color: a.color || "#7856e7",
      ui: true,
      anchor: a.anchor || "center",
      layer: "UI",
      tags: ["ui", "button"],
      blocks: [blk],
    });
    taken.add(bg.id);
    const lbl = Core.normalObject({
      id: uniqueId((a.name || a.text) + "-label", taken),
      name: (a.name || a.text) + " Label",
      type: "text",
      x: pos[0],
      y: pos[1] + 8,
      w: 200,
      h: 34,
      color: "#ffffff",
      text: a.text,
      ui: true,
      anchor: a.anchor || "center",
      layer: "UI",
      tags: ["ui", "button"],
      blocks: [blk],
    });
    scene.objects.push(bg, lbl);
    if (scene.id === p.activeScene) Core.syncActiveScene(p);
    return { button: bg, label: lbl };
  },
);

tool(
  "update_settings",
  "Update project name or world settings (gridSize, pixelPerfect, showRulers).",
  object({
    name: string,
    gridSize: number,
    pixelPerfect: boolean,
    showRulers: boolean,
  }),
  (p, a) => {
    if (a.name && a.name.trim()) p.name = a.name.trim().slice(0, 60);
    if (a.gridSize !== undefined)
      p.settings.gridSize = Math.max(4, Math.min(128, Math.round(a.gridSize)));
    if (a.pixelPerfect !== undefined) p.settings.pixelPerfect = a.pixelPerfect;
    if (a.showRulers !== undefined) p.settings.showRulers = a.showRulers;
    return { name: p.name, settings: p.settings };
  },
);

tool(
  "rollback_backup",
  "List available .bak backups beside the project file, or restore a specific backup filename (creating a safety backup first).",
  object({
    backup: { ...string, description: "Exact backup filename to restore; omit to list backups." },
  }),
  (_p, a) => {
    const base = path.basename(file) + ".";
    const backups = fs
      .readdirSync(directory)
      .filter((n) => n.startsWith(base) && n.endsWith(".bak"))
      .sort()
      .reverse();
    if (!a.backup) return { backups: backups.slice(0, 20) };
    check(
      backups.includes(a.backup) && !a.backup.includes("/") && !a.backup.includes("\\"),
      `Backup "${a.backup}" not found`,
    );
    const bakPath = path.join(directory, a.backup);
    check(fs.lstatSync(bakPath).isFile(), "Backup must be a regular file");
    const restored = Core.validateProject(
      JSON.parse(fs.readFileSync(bakPath, "utf8").replace(/^\uFEFF/, "")),
    );
    return { restoredFrom: a.backup, project: restored };
  },
);

tool(
  "summary",
  "Quick counts plus audit errors/warnings for planning a batch of edits.",
  object({}),
  (p) => {
    const audit = Core.auditProject(p);
    return {
      name: p.name,
      activeScene: p.activeScene,
      scenes: p.scenes.map((s) => ({
        id: s.id,
        name: s.name,
        objects: s.objects.length,
      })),
      objects: p.scenes.reduce((n, s) => n + s.objects.length, 0),
      assets: p.assets.reduce((m, a) => ((m[a.type] = (m[a.type] || 0) + 1), m), {}),
      prefabs: p.prefabs.length,
      audit: audit.summary,
    };
  },
);

function call(params) {
  const t = tools.find((x) => x.name === params?.name);
  check(t, `Unknown tool "${params?.name || ""}"`);
  const input = params.arguments === undefined ? {} : params.arguments;
  validate(t.inputSchema, input, "arguments");
  const before = read();
  const p = Core.validateProject(JSON.parse(before.toString("utf8").replace(/^\uFEFF/, "")));
  const result = handlers.get(t.name)(p, input);
  if (t.name === "inspect_project") {
    const audit = Core.auditProject(p);
    return { ...result, audit: audit.summary };
  }
  if (t.name === "rollback_backup") {
    if (!input.backup) return result;
    return commit(result.project, before, { restoredFrom: result.restoredFrom });
  }
  const readOnly = [
    "audit_project",
    "list_scenes",
    "find_objects",
    "summary",
    "inspect_project",
    "run_game",
  ].includes(t.name);
  if (readOnly) return result;
  return commit(p, before, result);
}

const versions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const send = (message) => process.stdout.write(JSON.stringify(message) + "\n");
function handle(msg) {
  const reqId = msg?.id ?? null;
  const reply = (result) => send({ jsonrpc: "2.0", id: reqId, result });
  const error = (code, message) =>
    send({ jsonrpc: "2.0", id: reqId, error: { code, message } });
  if (
    !(msg && typeof msg === "object" && !Array.isArray(msg)) ||
    msg.jsonrpc !== "2.0" ||
    typeof msg.method !== "string" ||
    (reqId !== null && !["string", "number"].includes(typeof reqId))
  )
    return error(-32600, "Invalid request");
  if (!Object.hasOwn(msg, "id")) return;
  switch (msg.method) {
    case "initialize": {
      const v = msg.params?.protocolVersion;
      return reply({
        protocolVersion: versions.includes(v) ? v : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: "flicker2d", version: "2.0.0" },
        instructions:
          "Use inspect_project or summary first. Edits are atomic, validated, backed up, and return an audit. Coordinates are 960x540 with a top-left origin.",
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools });
    case "tools/call":
      try {
        return reply({
          content: [{ type: "text", text: JSON.stringify(call(msg.params)) }],
        });
      } catch (e) {
        return reply({
          isError: true,
          content: [{ type: "text", text: `${e.message}` }],
        });
      }
    default:
      return error(-32601, "Method not found");
  }
}

for await (const line of createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
})) {
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    send({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error" },
    });
    continue;
  }
  handle(msg);
}
