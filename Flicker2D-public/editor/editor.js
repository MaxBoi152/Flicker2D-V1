"use strict";
const $ = (id) => document.getElementById(id),
  canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
const paths = {
  plus: "M12 4v16M4 12h16",
  minus: "M4 12h16",
  scene: "M12 2 2 8l10 6 10-6zM2 12l10 6 10-6M2 16l10 6 10-6",
  blocks: "M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z",
  play: "M6 4l13 8-13 8z",
  stop: "M5 5h14v14H5z",
  save: "M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-7h10v7",
  export: "M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6",
  import: "M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6",
  help: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 3l-1 1v1m0 3h.01",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  sliders: "M3 7h5m4 0h9M3 17h9m4 0h5M8 4h4v6H8zM12 14h4v6h-4z",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
  folder: "M2 5h8l2 3h10v12H2z",
  screen: "M2 4h20v13H2zM12 17v4m-4 0h8",
  down: "M6 9l6 6 6-6",
  up: "M6 15l6-6 6 6",
  eye: "M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  off: "M3 3l18 18M3 12q5 8 12 6M9 6q7-2 12 6l-2 3",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3",
  unlock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0",
  move: "M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4",
  cursor: "M4 3l16 10-7 1-4 7z",
  rect: "M4 4h16v16H4z",
  circle: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  text: "M4 7V4h16v3M12 4v16m-4 0h8",
  image: "M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8h.1",
  undo: "M3 10h11a6 6 0 0 1 0 12M9 4l-6 6 6 6",
  redo: "M21 10H10a6 6 0 0 0 0 12M15 4l6 6-6 6",
  grid: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  x: "M6 6l12 12M6 18 18 6",
  audio:
    "M9 17V5l11-2v12M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  font: "M3 20 11 4l8 16M6 14h10",
  rotate: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  check: "M4 12l5 5 11-11",
};
const icon = (k) =>
  `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="${["play", "stop"].includes(k) ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k] || paths.rect}"/></svg>`;
document
  .querySelectorAll("[data-i]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.i)));
const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`),
  uid = () =>
    crypto.randomUUID?.() || "a" + Math.random().toString(36).slice(2),
  clamp = (v, l, h) => Math.min(h, Math.max(l, v));
const btn = (id, i, title, label = "", cls = "") =>
  `<button id="${id}" title="${title}" aria-label="${title}" class="${cls}">${i ? icon(i) : ""}${label}</button>`;
const link = (id, fn) => ($(id).onclick = fn);
let p,
  sel,
  preview,
  dirty = false,
  playing = false,
  mode = "scene",
  tool = "cursor",
  zoom = 1,
  grid = false,
  historyList = [],
  future = [],
  drag,
  cat = "All",
  timer,
  collapsed = false;
const selected = () => p.objects.find((o) => o.id === sel),
  asset = (id) => p.assets.find((a) => a.id === id);
const blank = (name) =>
  FlickerCore.normalizeProject({
    version: 1,
    name,
    bg: "#32364c",
    objects: [],
    assets: starterAssets(),
  });
function activeScene() {
  return p?.scenes?.find((s) => s.id === p.activeScene) || p?.scenes?.[0];
}
// Keep the compatibility fields (top-level bg/objects) pointing at the active scene.
function flushScene() {
  const scene = activeScene();
  if (!scene) return;
  scene.objects = p.objects;
  scene.bg = p.bg;
}
function syncScene() {
  const scene = activeScene();
  if (!scene) return;
  p.objects = scene.objects;
  p.bg = scene.bg;
}
function setScene(id, flush = true) {
  if (!p?.scenes) return;
  if (flush) flushScene();
  const scene = p.scenes.find((s) => s.id === id);
  if (!scene) return;
  p.activeScene = scene.id;
  syncScene();
  sel = null;
  dirty = true;
  render();
}
function notice(msg) {
  $("toast").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").textContent = ""), 3200);
}
function modal(title, html) {
  $("modal").innerHTML =
    `<div class="bar"><h2>${esc(title)}</h2><span class="stretch"></span>${btn("close", "x", "Close")}</div>` +
    html;
  link("close", () => $("modal").close());
  $("modal").showModal();
}
function change() {
  flushScene();
  historyList.push([structuredClone(p), sel]);
  if (historyList.length > 45) historyList.shift();
  future = [];
  dirty = true;
  $("state").textContent = "Unsaved changes";
}
function undo(from, to) {
  if (!from.length) return;
  flushScene();
  to.push([structuredClone(p), sel]);
  [p, sel] = from.pop();
  syncScene();
  dirty = true;
  render();
}
function load(data) {
  p = FlickerCore.validateProject(data);
  syncScene();
  sel = p.objects.find((o) => o.asset === "fox")?.id || p.objects.at(-1)?.id;
  dirty = false;
  historyList = [];
  future = [];
  zoom = 1;
  mode = "scene";
  tool = "cursor";
  cat = "All";
  collapsed = false;
  $("filter").value = "";
  $("modal").close();
  render();
}
function replace(data) {
  if (
    !dirty ||
    confirm(
      "Discard unsaved changes? Save a .flicker file first if you want to keep them.",
    )
  )
    load(data);
}
function newProject() {
  modal(
    "New Project",
    `<p>Start with a blank scene and an optional shelf of sprites.</p><form><input id="name" aria-label="Project name" value="Untitled Game" required maxlength="60"><div class="row"><button class="accent wide">${icon("plus")} Create blank project</button></div></form><button class="wide outline" id="example">${icon("play")} Open Forest Run example</button>`,
  );
  $("name").select();
  $("modal").querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    replace(blank($("name").value.trim() || "Untitled Game"));
  };
  link("example", () => replace(sampleProject()));
}
function menu() {
  modal(
    "Project",
    `<input id="rename" value="${esc(p.name)}" maxlength="60" aria-label="Project name"><div class="row">${btn("renameBtn", null, "Rename project", "Rename")}</div>${btn("blank", "plus", "New Project", "New Project", "wide")}${btn("browse", "folder", "Open project", "Open .flicker project", "wide")}${btn("demo", "play", "Forest Run", "Open Forest Run example", "wide")}${btn("guide", "help", "Guide", "Quick guide & MCP", "wide")}`,
  );
  link("blank", newProject);
  link("browse", () => $("open").click());
  link("demo", () => replace(sampleProject()));
  link("guide", help);
  link("renameBtn", () => {
    change();
    p.name = $("rename").value.trim() || p.name;
    $("modal").close();
    render();
  });
}
function help() {
  modal(
    "Quick guide",
    `<p><b>Start fresh</b> in New Project. Drag a sprite from Assets or choose a shape in the toolbar and draw it. Select objects on the canvas or in Hierarchy. Use the corner handles to resize.</p><p><b>Give it behavior:</b> open Blocks and add Arrow controls. Press Play. In Forest Run use A/D or arrows and Space to jump. Esc stops play.</p><p><b>Keep your work:</b> Save downloads a .flicker project. Reopen it from the project menu. Export makes a standalone browser game.</p><p>Ctrl+Z / Y undo and redo; Ctrl+D duplicates. Delete removes a selection. Grid snaps to 16 pixels.</p><p><b>MCP:</b> point a local AI client at mcp/server.mjs and the saved .flicker file. Reopen after edits. See mcp/README.md in your download.</p>`,
  );
}
function saveFile(name, body, type) {
  let a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function save() {
  flushScene();
  saveFile(p.name + ".flicker", JSON.stringify(FlickerCore.normalizeProject(p)), "application/json");
  dirty = false;
  $("state").textContent = "Project downloaded";
  notice("Reopen your .flicker file from the project menu");
}
function exportGame() {
  flushScene();
  const checked = FlickerCore.validateProject(p);
  const audit = FlickerCore.auditProject(checked);
  if (!audit.ok) {
    modal(
      "Export blocked",
      `<p>Fix these errors before exporting:</p><ul>${audit.issues
        .filter((i) => i.level === "error")
        .map((i) => `<li>${esc(i.message)}</li>`)
        .join("")}</ul>`,
    );
    return;
  }
  const data = JSON.stringify(checked).replaceAll("<", "\\u003c");
  saveFile(
    p.name + ".html",
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(p.name)}</title><style>body{margin:0;display:grid;place-items:center;height:100dvh;background:#101118}canvas{width:min(100vw,177.77vh);touch-action:none}</style><canvas width="960" height="540"></canvas><script>(${player.toString()})(document.querySelector('canvas'),${data},true)</script>`,
    "text/html",
  );
  notice(
    audit.issues.some((i) => i.level === "warning")
      ? "Game exported with warnings. Open the HTML file to play."
      : "Game exported. Open the HTML file to play.",
  );
}
function make(type, x = 480, y = 270, a) {
  let img = preview.images.get(a?.id),
    w = type === "text" ? 200 : 90,
    h = type === "text" ? 42 : 90;
  if (img?.naturalWidth) {
    w = Math.min(300, img.naturalWidth * 3);
    h = (w * img.naturalHeight) / img.naturalWidth;
  }
  return {
    id: uid(),
    type,
    name:
      a?.name || { rect: "Rectangle", circle: "Circle", text: "Text" }[type],
    x: Math.round(x - w / 2),
    y: Math.round(y - h / 2),
    w,
    h: Math.round(h) || 1,
    angle: 0,
    color: type === "text" ? "#ffffff" : "#aa89ff",
    text: "Hello!",
    asset: a?.id || "",
    font: "",
    hidden: false,
    locked: false,
    blocks: [],
  };
}
function add(o) {
  change();
  p.objects.push(o);
  sel = o.id;
  collapsed = false;
  tool = "cursor";
  $("filter").value = "";
  render();
}
function remove() {
  if (!selected() || selected().locked) return;
  change();
  p.objects = p.objects.filter((o) => o.id !== sel);
  for (const o of p.objects)
    o.blocks = o.blocks.filter((b) => b.target !== sel);
  sel = null;
  render();
}
function copy() {
  const o = selected();
  if (o)
    add({
      ...structuredClone(o),
      name: o.name + " copy",
      id: uid(),
      x: o.x + 15,
      y: o.y + 15,
      locked: false,
    });
}
function pick(id) {
  sel = id;
  tool = "cursor";
  render();
}
function thumb(o) {
  return o.asset && asset(o.asset)
    ? `<img class="mini" alt="" src="${esc(asset(o.asset).src)}">`
    : `<i style="color:${esc(o.color)}">${icon(o.type)}</i>`;
}
function tree() {
  const term = $("filter").value.toLowerCase(),
    list = p.objects
      .slice()
      .reverse()
      .filter((o) => o.name.toLowerCase().includes(term));
  $("tree").innerHTML =
    `<div class="item root" id="root">${icon(collapsed ? "plus" : "down")}${icon("scene")} ${esc(activeScene()?.name || "Scene")} <span class="stretch"></span><span class="count">${p.objects.length}</span></div><div class="branch" ${collapsed ? "hidden" : ""}>${list.map((o, i) => `<div class="item ${o.id === sel ? "active" : ""} ${o.hidden ? "dim" : ""}" data-row="${i}">${thumb(o)}<span class="ellipsis stretch" title="${esc(o.name)}">${esc(o.name)}</span><button class="${o.locked ? "" : "lock"}" title="${o.locked ? "Unlock" : "Lock"}">${icon(o.locked ? "lock" : "unlock")}</button><button title="${o.hidden ? "Show" : "Hide"}">${icon(o.hidden ? "off" : "eye")}</button></div>`).join("") || '<div class="empty">' + (term ? "No matches" : "Use + to add an object") + "</div>"}</div>`;
  link("root", (e) => {
    if (e.target.closest("svg")) {
      collapsed = !collapsed;
      tree();
    } else pick(null);
  });
  document.querySelectorAll("[data-row]").forEach((el) => {
    let o = list[+el.dataset.row];
    el.onclick = (e) => {
      let b = e.target.closest("button");
      if (b) {
        change();
        const k = b === el.lastElementChild ? "hidden" : "locked";
        o[k] = !o[k];
        render();
      } else pick(o.id);
    };
  });
}
function tools() {
  const buttons = [
    ["undo", "Undo"],
    ["redo", "Redo"],
    null,
    ["cursor", "Select / move"],
    ["rect", "Draw rectangle"],
    ["circle", "Draw ellipse"],
    ["text", "Add text"],
    null,
    ["grid", "Snap to grid"],
  ];
  $("tools").innerHTML =
    buttons
      .map((t) =>
        t
          ? btn(
              t[0],
              t[0],
              t[1],
              "",
              tool === t[0] || (grid && t[0] === "grid") ? "active" : "",
            )
          : '<span class="sep"></span>',
      )
      .join("") +
    '<span class="stretch"></span>' +
    (mode === "scene"
      ? btn("minus", "minus", "Zoom out") +
        btn("zoom", null, "Reset zoom", Math.round(zoom * 100) + "%") +
        btn("plus", "plus", "Zoom in") +
        btn("fit", "fit", "Fit scene")
      : btn("rule", "plus", "Add block", "Add block", "accent"));
  link("undo", () => undo(historyList, future));
  link("redo", () => undo(future, historyList));
  $("undo").disabled = !historyList.length;
  $("redo").disabled = !future.length;
  for (let k of ["cursor", "rect", "circle", "text"])
    link(k, () => {
      mode = "scene";
      tool = k;
      render();
    });
  link("grid", () => {
    grid = !grid;
    render();
  });
  if (mode === "scene") {
    for (let k of ["minus", "plus", "fit", "zoom"])
      link(k, () => {
        zoom =
          k === "plus"
            ? Math.min(3, zoom + 0.25)
            : k === "minus"
              ? Math.max(0.5, zoom - 0.25)
              : 1;
        tools();
      });
  } else link("rule", palette);
  $("frame").style.scale = "";
  $("frame").style.width =
    zoom === 1
      ? ""
      : `min(calc((100cqw - 34px)*${zoom}),calc((100cqh - 34px)*${(zoom * 16) / 9}))`;
  canvas.style.cursor = tool === "cursor" ? "default" : "crosshair";
}
function options(items, v) {
  return items
    .map(
      ([k, t]) =>
        `<option value="${esc(k)}" ${v === k ? "selected" : ""}>${esc(t)}</option>`,
    )
    .join("");
}
function fields() {
  let o = selected(),
    t = o || p;
  $("copy").disabled = !o;
  $("del").disabled = !o || o.locked;
  const input = (k, type = "text") =>
      `<input aria-label="${k}" data-prop="${k}" type="${type}" value="${esc(t[k])}">`,
    select = (k, type) =>
      `<select aria-label="${k}" data-prop="${k}">${options([...(type === "font" ? [["", "System font"]] : []), ...p.assets.filter((a) => a.type === type).map((a) => [a.id, a.name])], t[k])}</select>`,
    row = (l, f) => `<div class="row"><label>${l}</label>${f}</div>`,
    section = (i, l, f) =>
      `<div class="section"><h3>${icon(i)}${l}</h3>${f}</div>`,
    pair = (a, b) =>
      `<div class="row">${[a, b].map((k) => `<label class="pair"><span>${k.toUpperCase()}</span>${input(k, "number")}</label>`).join("")}</div>`,
    color = (k) => input(k, "color") + input(k);
  $("fields").innerHTML = !o
    ? section(
        "scene",
        "Scene settings",
        row("Project", input("name")) +
          row("Backdrop", color("bg")) +
          `<div class="row"><label>Scene</label><span class="ellipsis">${esc(activeScene()?.name || "Main Scene")}</span></div>` +
          `<div class="row">${btn("editscene", "scene", "Scenes, camera and music", "Scenes", "outline")}${btn("editworld", "sliders", "World and project settings", "World", "outline")}</div>` +
          "<p>960 × 540 px · " +
          p.scenes.length +
          " scene" +
          (p.scenes.length === 1 ? "" : "s") +
          "</p>",
      ) +
      section(
        "plus",
        "Add an object",
        btn("insert", "plus", "Add object", "Add object", "outline wide") +
          "<p>Drag a sprite from Assets or draw a shape in the scene.</p>",
      ) +
      section(
        "blocks",
        "Create",
        `<div class="row">${btn("editpixels", "image", "Pixel art studio", "Pixel Art", "outline")}${btn("edittiles", "grid", "Tilemap editor", "Tilemap", "outline")}</div>` +
          `<div class="row">${btn("editanim", "play", "Animation timeline", "Animation", "outline")}${btn("editeffects", "screen", "Particles and audio", "Effects", "outline")}</div>` +
          `<div class="row">${btn("editbatch", "copy", "Batch edits and prefabs", "Batch & Prefabs", "outline")}${btn("editdebug", "help", "Test and debug", "Test & Debug", "outline")}</div>`,
      )
    : `<div class="section identity">${thumb(o)}${input("name")}</div>` +
      section(
        "move",
        "Transform",
        pair("x", "y") +
          pair("w", "h") +
          row("Rotation", input("angle", "number") + "°"),
      ) +
      section(
        o.type === "image" ? "image" : "sliders",
        "Appearance",
        (o.type === "image"
          ? row("Sprite", select("asset", "image"))
          : row("Fill", color("color"))) +
          (o.type === "text"
            ? row("Text", input("text")) + row("Font", select("font", "font"))
            : "") +
          row("Opacity", `<input aria-label="opacity" data-prop="opacity" type="number" min="0" max="1" step="0.05" value="${esc(o.opacity ?? 1)}">`) +
          row("Glow", `<input aria-label="glow" data-prop="glow" type="number" min="0" max="400" step="10" value="${esc(o.glow || 0)}">`) +
          row(
            "Order",
            btn("front", "up", "Bring forward", "Forward", "outline") +
              btn("back", "down", "Send backward", "Back", "outline"),
          ) +
          `<div class="row"><label><input type="checkbox" id="visible" ${o.hidden ? "" : "checked"}> Visible</label><label><input id="locked" type="checkbox" ${o.locked ? "checked" : ""}> Locked</label></div>`,
      ) +
      section(
        "scene",
        "Gameplay & HUD",
        row("Layer", input("layer")) +
          row("Tags", `<input aria-label="tags" id="objTags" placeholder="player, enemy" value="${esc((o.tags || []).join(", "))}">`) +
          pair("hp", "maxHp") +
          `<div class="row"><label><input type="checkbox" id="objUi" ${o.ui ? "checked" : ""}> Fixed UI / HUD</label></div>` +
          `<div class="row">${btn("objAnim", "play", "Edit animation", o.animation ? "Animation (" + o.animation.frames.length + ")" : "Animation", "outline")}${btn("objFx", "screen", "Edit particles and audio", "Effects", "outline")}</div>` +
          (o.tiles
            ? `<div class="row">${btn("objTiles", "grid", "Paint tilemap", "Paint Tilemap", "outline wide")}</div>`
            : o.type === "image" && asset(o.asset)
              ? `<div class="row">${btn("objPix", "image", "Edit sprite in Pixel Studio", "Edit Sprite Pixels", "outline wide")}</div>`
              : ""),
      ) +
      section(
        "blocks",
        "Behaviors",
        o.blocks
          .map(
            (b) =>
              `<div class="row">${icon("blocks")} ${esc(actions[b.action]?.[0] || b.action)}</div>`,
          )
          .join("") +
          `<div class="row">${btn("logic", "plus", "Edit blocks", o.blocks.length ? "Edit blocks" : "Add behavior", "wide active")}</div>`,
      );
  if (o) {
    for (let [k, v] of [
      ["front", 1],
      ["back", -1],
    ]) {
      let i = p.objects.indexOf(o);
      $(k).disabled = !p.objects[i + v];
      link(k, () => {
        change();
        p.objects.splice(i, 1);
        p.objects.splice(i + v, 0, o);
        render();
      });
    }
    for (let [id, k] of [
      ["visible", "hidden"],
      ["locked", "locked"],
      ["objUi", "ui"],
    ])
      link(id, () => {
        change();
        o[k] = !o[k];
        render();
      });
    $("objTags").onchange = (e) => {
      change();
      o.tags = e.target.value
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      render();
    };
    if ($("objAnim") && typeof window.openAnimation === "function")
      link("objAnim", openAnimation);
    if ($("objFx") && typeof window.openEffects === "function")
      link("objFx", openEffects);
    if ($("objTiles") && typeof window.openTiles === "function")
      link("objTiles", () => openTiles(o.id));
    if ($("objPix") && typeof window.openPixels === "function")
      link("objPix", () => openPixels(asset(o.asset)));
    link("logic", () => {
      mode = "blocks";
      render();
      if (!o.blocks.length) palette();
    });
  } else {
    link("insert", addMenu);
    for (const [id, fn] of [
      ["editscene", "openScenes"],
      ["editworld", "openWorld"],
      ["editpixels", "openPixels"],
      ["edittiles", "openTiles"],
      ["editanim", "openAnimation"],
      ["editeffects", "openEffects"],
      ["editbatch", "openBatch"],
      ["editdebug", "openDebug"],
    ]) {
      const target = window[fn];
      if ($(id) && typeof target === "function") link(id, target);
      else if ($(id)) $(id).disabled = true;
    }
  }
  document.querySelectorAll("[data-prop]").forEach(
    (el) =>
      (el.onchange = () => {
        let k = el.dataset.prop,
          v = el.value;
        if (el.type === "number")
          v =
            k === "opacity"
              ? clamp(Number(v), 0, 1)
              : k === "glow"
                ? clamp(Number(v) || 0, 0, 400)
                : ["hp", "maxHp"].includes(k)
                  ? clamp(Number(v) || 0, 0, 9999)
                  : clamp(
                      Number(v) || 0,
                      ["w", "h"].includes(k) ? 1 : -9999,
                      9999,
                    );
        if (["color", "bg"].includes(k) && !/^#[0-9a-f]{6}$/i.test(v)) {
          fields();
          return;
        }
        change();
        t[k] = k === "name" ? v.trim() || t[k] : v;
        render();
      }),
  );
}
function paint() {
  if (playing || !preview) return;
  preview.draw();
  ctx.save();
  if (grid) {
    ctx.strokeStyle = "#c6d1ff55";
    const g = p.settings?.gridSize || 16;
    ctx.beginPath();
    for (let i = 0; i < 960; i += g) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 540);
      ctx.moveTo(0, i);
      ctx.lineTo(960, i);
    }
    ctx.stroke();
  }
  const o = selected();
  if (o && !o.hidden) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#6d38f4";
    ctx.fillStyle = "white";
    ctx.strokeRect(o.x - 3, o.y - 3, o.w + 6, o.h + 6);
    for (const x of [o.x - 3, o.x + o.w + 3])
      for (const y of [o.y - 3, o.y + o.h + 3]) {
        ctx.fillRect(x - 5, y - 5, 10, 10);
        ctx.strokeRect(x - 5, y - 5, 10, 10);
      }
  }
  ctx.restore();
}
function render() {
  flushScene();
  preview?.stop();
  preview = player(canvas, p);
  for (const img of preview.images.values()) img.onload = paint;
  document.fonts.ready.then(paint);
  $("project").innerHTML = "<span>" + esc(p.name) + "</span>" + icon("down");
  $("state").textContent = dirty ? "Unsaved changes" : "Ready";
  $("stage").hidden = mode !== "scene";
  $("scripts").hidden = mode === "scene";
  for (const k of ["scene", "blocks"])
    $(k).classList.toggle("active", mode === k);
  tree();
  fields();
  shelf();
  tools();
  if (mode === "blocks") scripts();
  if (typeof sceneBar === "function") sceneBar();
  paint();
}
function point(e) {
  let r = canvas.getBoundingClientRect(),
    g = p.settings?.gridSize || 16,
    snap = (v) => (grid ? Math.round(v / g) * g : Math.round(v));
  return [
    snap(((e.clientX - r.left) / r.width) * 960),
    snap(((e.clientY - r.top) / r.height) * 540),
  ];
}
canvas.onpointerdown = (e) => {
  if (playing) return;
  let [x, y] = point(e),
    o = selected(),
    handle;
  if (tool !== "cursor") {
    let n = make(tool, x, y);
    add(n);
    if (n.type === "text") return;
    drag = { o: n, x, y, handle: [x, y], saved: true };
  } else {
    if (o && !o.locked && !o.hidden)
      for (let a of [o.x, o.x + o.w])
        for (let b of [o.y, o.y + o.h])
          if (Math.abs(a - x) < 13 && Math.abs(b - y) < 13)
            handle = [2 * o.x + o.w - a, 2 * o.y + o.h - b];
    if (!handle)
      o = p.objects.findLast(
        (n) =>
          !n.locked &&
          !n.hidden &&
          x >= n.x &&
          x <= n.x + n.w &&
          y >= n.y &&
          y <= n.y + n.h,
      );
    pick(o?.id);
    if (!o) return;
    drag = { o, x, y, ox: o.x, oy: o.y, handle };
  }
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (!drag || playing) return;
  let [x, y] = point(e),
    d = drag,
    o = d.o;
  if (!d.saved) {
    change();
    d.saved = true;
  }
  if (d.handle) {
    const [a, b] = d.handle;
    Object.assign(o, {
      x: Math.min(a, x),
      y: Math.min(b, y),
      w: Math.max(1, Math.abs(x - a)),
      h: Math.max(1, Math.abs(y - b)),
    });
  } else {
    o.x = d.ox + x - d.x;
    o.y = d.oy + y - d.y;
  }
  paint();
};
canvas.onlostpointercapture = canvas.onpointerup = () => {
  if (drag) {
    drag = null;
    fields();
    tools();
    paint();
  }
};
function addMenu() {
  modal(
    "Add object",
    [
      ["rect", "Rectangle"],
      ["circle", "Circle"],
      ["text", "Text"],
      ["image", "Import a sprite"],
    ]
      .map(([k, l]) => btn("add" + k, k, l, l, "wide"))
      .join(""),
  );
  for (let k of ["rect", "circle", "text", "image"])
    link("add" + k, () => {
      $("modal").close();
      if (k === "image") $("files").click();
      else add(make(k));
    });
}
function play() {
  playing = !playing;
  document.body.classList.toggle("playing", playing);
  $("play").innerHTML = playing ? icon("stop") + "Stop" : icon("play") + "Play";
  $("play").classList.toggle("stop", playing);
  $("tip").textContent = playing
    ? "Esc to stop · A/D to move · Space to jump"
    : "Drag an asset onto the scene";
  if (playing) {
    flushScene();
    preview.stop();
    mode = "scene";
    $("scripts").hidden = true;
    $("stage").hidden = false;
    $("frame").style.width = "";
    preview = player(canvas, p, true);
    canvas.focus();
    $("state").textContent = "Playing";
  } else render();
}
function shelf() {
  const list = p.assets.filter(
    (a) => cat === "All" || a.type === cat.toLowerCase(),
  );
  $("categories").innerHTML = ["All", "Image", "Audio", "Font"]
    .map((c) =>
      btn(
        "cat" + c,
        null,
        c,
        c === "Image" ? "Sprites" : c === "Font" ? "Fonts" : c,
        c === cat ? "active" : "",
      ),
    )
    .join("");
  for (let c of ["All", "Image", "Audio", "Font"])
    link("cat" + c, () => {
      cat = c;
      shelf();
    });
  $("shelf").innerHTML =
    list
      .map(
        (a, i) =>
          `<div class="asset" tabindex="0" draggable="true" title="${esc(a.name)}"><div>${a.type === "image" ? `<img draggable="false" src="${esc(a.src)}" alt="">` : icon(a.type)}</div><span class="ellipsis">${esc(a.name)}</span>${btn("rm" + i, "x", "Remove asset")}</div>`,
      )
      .join("") ||
    '<div class="empty">Import ' +
      cat.toLowerCase() +
      " files to use them in your game.</div>";
  document.querySelectorAll(".asset").forEach((el, i) => {
    let a = list[i];
    el.ondragstart = (e) => e.dataTransfer.setData("asset", a.id);
    el.onclick = () => useAsset(a);
    el.onkeydown = (e) => {
      if (e.key === "Enter") useAsset(a);
    };
    link("rm" + i, (e) => {
      e.stopPropagation();
      if (
        p.scenes.some((s) =>
          s.objects.some(
            (o) =>
              [o.asset, o.font].includes(a.id) ||
              o.blocks.some((b) => b.asset === a.id) ||
              o.animation?.frames?.some((f) => f.asset === a.id) ||
              o.tiles?.cells?.includes(a.id),
          ),
        ) ||
        p.scenes.some((s) => s.music === a.id) ||
        p.prefabs.some((pf) => pf.template.asset === a.id)
      )
        return notice("Remove this asset from objects first");
      change();
      p.assets = p.assets.filter((n) => n !== a);
      render();
    });
  });
}
function useAsset(a, x, y) {
  if (a.type === "image") add(make("image", x, y, a));
  if (a.type === "font") {
    if (selected()?.type === "text") {
      change();
      selected().font = a.id;
      render();
    } else add({ ...make("text", x, y), font: a.id });
  }
  if (a.type === "audio") {
    modal(
      a.name,
      `<audio controls src="${esc(a.src)}"></audio><p>Select an object and use Play sound in Blocks to trigger this audio.</p>`,
    );
  }
}
canvas.ondragover = (e) => e.preventDefault();
canvas.ondrop = (e) => {
  e.preventDefault();
  let a = asset(e.dataTransfer.getData("asset"));
  if (a && !playing) useAsset(a, ...point(e));
};
const actions = FlickerCore.ACTIONS;
function boot() {
  for (const [k, f] of Object.entries({
    new: newProject,
    project: menu,
    help,
    save,
    export: exportGame,
    play,
    add: addMenu,
    copy,
    del: remove,
    import: () => $("files").click(),
    scene: () => {
      mode = "scene";
      render();
    },
    blocks: () => {
      mode = "blocks";
      render();
    },
  }))
    link(k, f);
  $("filter").oninput = tree;
  window.onbeforeunload = (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = "";
    }
  };
  window.onkeydown = (e) => {
    if ($("modal").open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))
      return;
    if (playing) {
      if (e.key === "Escape") play();
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      let f = {
        s: save,
        d: copy,
        z: () => undo(historyList, future),
        y: () => undo(future, historyList),
      }[e.key.toLowerCase()];
      if (f) {
        e.preventDefault();
        f();
      }
    } else if (e.key === "Delete") remove();
    else if (e.key === "Escape") pick(null);
  };
  let project =
    location.hash === "#new" ? blank("Untitled Game") : sampleProject();
  load(project);
}
function normalBlock(b) {
  return {
    event: "tick",
    action: "dx",
    value: 0,
    key: "",
    target: "",
    asset: "",
    ...b,
  };
}
function palette() {
  const o = selected();
  if (!o) {
    notice("Select an object first");
    return;
  }
  modal(
    "Add a block",
    `<p>Choose an action for ${esc(o.name)}. You can change its trigger afterward.</p><div class="row">${Object.entries(
      actions,
    )
      .map(([k, [l]]) => btn("act" + k, "blocks", l, l, "active"))
      .join("")}</div>`,
  );
  for (const k in actions)
    link("act" + k, () => {
      let b = defaultBlock(k);
      if (!b) {
        $("modal").close();
        notice("Import a sound file first");
        return;
      }
      change();
      o.blocks.push(b);
      $("modal").close();
      render();
      $("scripts").scrollTop = $("scripts").scrollHeight;
    });
}
function defaultBlock(action) {
  let b = normalBlock({ action, value: actions[action][1] || 0 });
  if (action === "jump") {
    b.event = "press";
    b.key = "Space";
  }
  if (
    ["score", "sound", "win", "lose", "hide", "show", "scene", "respawn"].includes(
      action,
    )
  )
    b.event = "click";
  if (action === "scene") b.scene = p.scenes[0]?.id || "";
  if (action === "emit") {
    b.event = "tick";
    b.signal = "ping";
  }
  if (action === "sound") {
    b.asset = p.assets.find((a) => a.type === "audio")?.id;
    if (!b.asset) return null;
  }
  return b;
}
function scripts() {
  const o = selected();
  if (!o) {
    $("scripts").innerHTML =
      '<p class="empty">Choose an object in Hierarchy to edit its blocks.</p>';
    return;
  }
  const events = [
    ["start", "When game starts"],
    ["tick", "Every tick"],
    ["key", "While key held"],
    ["press", "When key pressed"],
    ["click", "When clicked"],
    ["touch", "When touching"],
    ["timer", "Every N seconds"],
    ["signal", "When signal received"],
  ];
  const signals = [
    ...new Set(
      p.objects.flatMap((n) =>
        (n.blocks || []).filter((b) => b.action === "emit").map((b) => b.signal),
      ),
    ),
  ].filter(Boolean);
  const keys = [
    "Space",
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Enter",
    "ShiftLeft",
    ...Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ", (l) => "Key" + l),
    ...Array.from("0123456789", (l) => "Digit" + l),
  ];
  const targets = p.objects
    .filter((n) => n !== o)
    .map((n) => [n.id, n.name + " (" + n.x + ", " + n.y + ")"]);
  const choice = (k, list, v) =>
    `<select aria-label="${k}" data-k="${k}">${options(list, v)}</select>`;
  $("scripts").innerHTML =
    `<div class="bar">${icon("blocks")}<b>${esc(o.name)}</b></div><p class="muted">Choose a trigger and action. Drag pairs to reorder.</p>` +
    o.blocks
      .map(
        (b, i) =>
          `<div class="rule" draggable="true"><div class="block event">${choice("event", events, b.event)}${
            ["key", "press"].includes(b.event)
              ? choice(
                  "key",
                  [...new Set([...keys, b.key])].map((k) => [k, k]),
                  b.key,
                )
              : b.event === "touch"
                ? choice("target", targets, b.target)
                : b.event === "timer"
                  ? `<input type="number" step="0.1" min="0.05" data-k="interval" aria-label="Timer seconds" title="Seconds" value="${esc(b.interval ?? 1)}">s`
                  : b.event === "signal"
                    ? `<input data-k="signal" aria-label="Signal name" placeholder="signal" value="${esc(b.signal || "")}">`
                    : ""
          }<span class="stretch"></span>${btn("remove" + i, "x", "Delete block")}</div><div class="block action">${choice(
            "action",
            Object.entries(actions).map(([k, [l]]) => [k, l]),
            b.action,
          )}${
            b.action === "sound"
              ? choice(
                  "asset",
                  p.assets
                    .filter((a) => a.type === "audio")
                    .map((a) => [a.id, a.name]),
                  b.asset,
                )
              : b.action === "scene"
                ? choice(
                    "scene",
                    p.scenes.map((s) => [s.id, s.name]),
                    b.scene || "",
                  )
                : b.action === "emit"
                  ? `<input data-k="signal" aria-label="Signal name" placeholder="signal" value="${esc(b.signal || "")}">`
                  : actions[b.action]?.length === 2
                    ? `<input type="number" data-k="value" aria-label="Block value" value="${esc(b.value)}">`
                    : ""
          }</div></div>`,
      )
      .join("") +
    btn("more", "plus", "Add behavior block", "Add block", "accent") +
    '<p class="muted">Try Arrow controls + Gravity + Jump for a platform character. Use Solid platform on floors. Move and rotate values are per second on continuous triggers.</p>';
  link("more", palette);
  document.querySelectorAll(".rule").forEach((el, i) => {
    const b = o.blocks[i];
    link("remove" + i, () => {
      change();
      o.blocks.splice(i, 1);
      render();
    });
    el.ondragstart = (e) => e.dataTransfer.setData("rule", String(i));
    el.ondragover = (e) => e.preventDefault();
    el.ondrop = (e) => {
      e.preventDefault();
      const s = e.dataTransfer.getData("rule");
      if (!s) return;
      change();
      o.blocks.splice(i, 0, ...o.blocks.splice(+s, 1));
      render();
    };
    el.querySelectorAll("[data-k]").forEach(
      (input) =>
        (input.onchange = () => {
          const k = input.dataset.k,
            v = input.value;
          if (k === "event" && v === "touch" && !targets.length) {
            notice("Add a second object first");
            scripts();
            return;
          }
          if (k === "action" && !defaultBlock(v)) {
            notice("Import audio first");
            scripts();
            return;
          }
          change();
          if (k === "action") {
            let d = defaultBlock(v);
            b.value = d.value;
            b.asset = d.asset;
            b.scene = d.scene || "";
            b.signal = d.signal || "";
          }
          if (k === "event") {
            b.target = v === "touch" ? targets[0][0] : "";
            b.key = ["key", "press"].includes(v) ? "Space" : "";
            b.signal = v === "signal" ? signals[0] || "signal" : b.signal || "";
            if (v === "timer" && !Number.isFinite(b.interval)) b.interval = 1;
          }
          b[k] =
            k === "value"
              ? Number(v) || 0
              : k === "interval"
                ? clamp(Number(v) || 1, 0.05, 60)
                : k === "signal"
                  ? v.trim()
                  : v;
          render();
        }),
    );
  });
}
function validated(data) {
  return FlickerCore.validateProject(data);
}

async function ingest(file, projectOnly) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (["json", "flicker"].includes(ext)) {
    const data = validated(JSON.parse(await file.text()));
    replace(data);
    return;
  }
  if (projectOnly) throw Error("Choose a .flicker project");
  if (ext === "txt") {
    let txt = (await file.text()).slice(0, 500).replace(/\s+/g, " ");
    add({ ...make("text"), name: file.name, text: txt, w: 520 });
    return;
  }
  const types = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    bmp: "image/bmp",
    gif: "image/gif",
    svg: "image/svg+xml",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    flac: "audio/flac",
    m4a: "audio/mp4",
    ttf: "font/ttf",
    otf: "font/otf",
    woff: "font/woff",
    woff2: "font/woff2",
  };
  const mime = types[ext];
  if (!mime || typeof mime !== "string")
    throw Error("Unsupported file type: " + ext);
  const type = mime.split("/")[0],
    src = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () =>
        resolve("data:" + mime + ";base64," + r.result.split(",")[1]);
      r.onerror = () => reject(Error("Unable to read file"));
      r.readAsDataURL(file);
    });
  if (type === "image") {
    const img = new Image();
    img.src = src;
    await img.decode();
  }
  if (type === "font") await new FontFace("test", `url(${src})`).load();
  if (type === "audio" && !new Audio().canPlayType(mime))
    throw Error("Browser cannot play " + ext);
  change();
  p.assets.unshift({ id: uid(), type, name: file.name, src });
  cat = "All";
  render();
  $("shelf").scrollLeft = 0;
  notice("Added " + file.name + " to Assets");
}
async function readFiles(files, projectOnly = false) {
  if (playing) return;
  for (const f of files)
    try {
      await ingest(f, projectOnly);
    } catch (e) {
      notice(f.name + ": " + e.message);
    }
}
for (const k of ["open", "files"])
  $(k).onchange = (e) => {
    const files = Array.from(e.target.files);
    e.target.value = "";
    readFiles(files, k === "open");
  };
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => {
  e.preventDefault();
  if (e.dataTransfer.files.length) readFiles(Array.from(e.dataTransfer.files));
});

boot();
