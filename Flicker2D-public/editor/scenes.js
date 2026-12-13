"use strict";
// Scene, camera, music and world settings. Uses editor globals from editor.js.
function sceneBar() {
  const host = $("sceneBar");
  if (!host || !p || !p.scenes) return;
  host.innerHTML =
    `<select id="scenePick" aria-label="Active scene" title="Switch scene">` +
    p.scenes
      .map(
        (s) =>
          `<option value="${esc(s.id)}" ${s.id === p.activeScene ? "selected" : ""}>${esc(s.name)}</option>`,
      )
      .join("") +
    `</select>` +
    btn("sceneAdd", "plus", "Add scene") +
    btn("sceneGear", "scene", "Scenes, camera and music");
  $("scenePick").onchange = (e) => setScene(e.target.value);
  link("sceneAdd", () => addSceneDialog());
  link("sceneGear", openScenes);
}

function sceneOptions(selected) {
  return p.scenes
    .map(
      (s) =>
        `<option value="${esc(s.id)}" ${s.id === selected ? "selected" : ""}>${esc(s.name)}</option>`,
    )
    .join("");
}

function uniqueSceneId(name) {
  let base = String(name || "scene")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28) || "scene";
  let id = base,
    n = 2;
  while (p.scenes.some((s) => s.id === id)) id = base + "-" + n++;
  return id;
}

function addSceneDialog() {
  const name = prompt("New scene name", "Scene " + (p.scenes.length + 1));
  if (!name) return;
  change();
  const scene = {
    id: uniqueSceneId(name),
    name: String(name).slice(0, 60),
    bg: "#32364c",
    objects: [],
    camera: { x: 0, y: 0, zoom: 1, follow: "", bounds: false },
    music: "",
    musicVolume: 0.5,
  };
  p.scenes.push(scene);
  syncScene();
  setScene(scene.id, false);
  notice(`Added scene "${scene.name}"`);
  openScenes();
}

function duplicateScene(id) {
  const src = p.scenes.find((s) => s.id === id);
  if (!src) return;
  change();
  const copy = structuredClone(src);
  copy.id = uniqueSceneId(src.name + " copy");
  copy.name = src.name + " copy";
  const map = new Map();
  copy.objects = copy.objects.map((o) => {
    const id = uid();
    map.set(o.id, id);
    return { ...o, id };
  });
  for (const o of copy.objects)
    o.blocks.forEach((b) => (b.target = map.get(b.target) || ""));
  p.scenes.push(copy);
  setScene(copy.id, false);
  notice(`Duplicated scene as "${copy.name}"`);
  openScenes();
}

function moveScene(id, delta) {
  const i = p.scenes.findIndex((s) => s.id === id),
    j = i + delta;
  if (i < 0 || j < 0 || j >= p.scenes.length) return;
  change();
  const [s] = p.scenes.splice(i, 1);
  p.scenes.splice(j, 0, s);
  sceneBar();
  openScenes();
}

function removeScene(id) {
  if (p.scenes.length < 2) return notice("A project needs at least one scene");
  const scene = p.scenes.find((s) => s.id === id);
  if (!scene || !confirm(`Delete scene "${scene.name}" and its objects?`)) return;
  change();
  p.scenes = p.scenes.filter((s) => s.id !== id);
  for (const s of p.scenes)
    for (const o of s.objects)
      o.blocks = o.blocks.filter((b) => !(b.action === "scene" && b.scene === id));
  if (p.activeScene === id) {
    p.activeScene = p.scenes[0].id;
    syncScene();
  }
  sel = null;
  render();
  openScenes();
}

function openScenes() {
  flushScene();
  const scene = activeScene();
  if (!scene) return;
  const follow = p.scenes
    .find((s) => s.id === scene.id)
    .objects.map(
      (o) =>
        `<option value="${esc(o.id)}" ${scene.camera.follow === o.id ? "selected" : ""}>${esc(o.name)}</option>`,
    )
    .join("");
  const music = p.assets
    .filter((a) => a.type === "audio")
    .map(
      (a) =>
        `<option value="${esc(a.id)}" ${scene.music === a.id ? "selected" : ""}>${esc(a.name)}</option>`,
    )
    .join("");
  modal(
    "Scenes, Camera & Music",
    `<div class="tool-grid">
      <div class="tool-col">
        <h3>Scenes</h3>
        <div class="scene-list">${p.scenes
          .map(
            (s) =>
              `<div class="scene-row ${s.id === scene.id ? "active" : ""}">
                <button class="accent" data-use="${esc(s.id)}">${s.id === scene.id ? "Active" : "Open"}</button>
                <span class="ellipsis stretch"><b>${esc(s.name)}</b><br><small>${s.objects.length} objects</small></span>
                <button title="Rename" data-ren="${esc(s.id)}">Rename</button>
                <button title="Duplicate" data-dup="${esc(s.id)}">Copy</button>
                <button title="Move up" data-up="${esc(s.id)}">↑</button>
                <button title="Move down" data-down="${esc(s.id)}">↓</button>
                <button title="Delete" data-del="${esc(s.id)}">✕</button>
              </div>`,
          )
          .join("")}</div>
        <div class="row">${btn("sceneNew", "plus", "Add a scene", "Add scene", "outline wide")}</div>
        <p class="muted">Each scene keeps its own objects, camera and background. Use the Scene action in Blocks to switch at runtime.</p>
      </div>
      <div class="tool-col">
        <h3>${esc(scene.name)}</h3>
        <div class="row"><label>Background</label><input id="sceneBg" type="color" value="${esc(scene.bg)}"><input id="sceneBgHex" value="${esc(scene.bg)}" maxlength="7"></div>
        <div class="row"><label>Camera follow</label><select id="camFollow"><option value="">None</option>${follow}</select></div>
        <div class="row"><label>Zoom</label><input id="camZoom" type="number" min="0.25" max="4" step="0.05" value="${scene.camera.zoom}"><label>Bounds</label><input id="camBounds" type="checkbox" ${scene.camera.bounds ? "checked" : ""}></div>
        <div class="row"><label>Camera X</label><input id="camX" type="number" value="${scene.camera.x}"><label>Y</label><input id="camY" type="number" value="${scene.camera.y}"></div>
        <div class="row"><label>Music</label><select id="sceneMusic"><option value="">No music</option>${music}</select></div>
        <div class="row"><label>Volume</label><input id="sceneVol" type="range" min="0" max="1" step="0.05" value="${scene.musicVolume}"></div>
        <div class="row"><label>Weather</label><select id="sceneWeather">${(FlickerCore.WEATHER || ["none", "rain", "snow", "fireflies"])
          .map(
            (w) =>
              `<option value="${w}" ${(scene.weather || "none") === w ? "selected" : ""}>${w[0].toUpperCase() + w.slice(1)}</option>`,
          )
          .join("")}</select></div>
        <div class="row"><label>Darkness</label><input id="sceneAmbient" type="range" min="0" max="0.85" step="0.05" value="${scene.ambient || 0}"></div>
        <div class="row">${btn("sceneApply", "save", "Apply scene settings", "Apply settings", "accent wide")}</div>
      </div>
    </div>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => $("modal").classList.remove("wide-modal"), { once: true });
  link("sceneNew", addSceneDialog);
  document.querySelectorAll("[data-use]").forEach((b) => (b.onclick = () => setScene(b.dataset.use)));
  document.querySelectorAll("[data-ren]").forEach(
    (b) =>
      (b.onclick = () => {
        const s = p.scenes.find((x) => x.id === b.dataset.ren);
        const name = prompt("Rename scene", s.name);
        if (!name?.trim()) return;
        change();
        s.name = name.trim().slice(0, 60);
        render();
        openScenes();
      }),
  );
  document.querySelectorAll("[data-dup]").forEach((b) => (b.onclick = () => duplicateScene(b.dataset.dup)));
  document.querySelectorAll("[data-up]").forEach((b) => (b.onclick = () => moveScene(b.dataset.up, -1)));
  document.querySelectorAll("[data-down]").forEach((b) => (b.onclick = () => moveScene(b.dataset.down, 1)));
  document.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => removeScene(b.dataset.del)));
  const setBg = (v) => {
    if (!/^#[0-9a-f]{6}$/i.test(v)) return;
    $("sceneBg").value = v;
    $("sceneBgHex").value = v;
  };
  $("sceneBg").oninput = (e) => setBg(e.target.value);
  $("sceneBgHex").onchange = (e) => setBg(e.target.value);
  $("sceneApply").onclick = () => {
    change();
    scene.bg = $("sceneBg").value;
    if (p.activeScene === scene.id) p.bg = scene.bg;
    scene.music = $("sceneMusic").value;
    scene.musicVolume = clamp(Number($("sceneVol").value) || 0, 0, 1);
    scene.weather = $("sceneWeather").value;
    scene.ambient = clamp(Number($("sceneAmbient").value) || 0, 0, 0.85);
    scene.camera = {
      follow: $("camFollow").value,
      zoom: clamp(Number($("camZoom").value) || 1, 0.25, 4),
      bounds: $("camBounds").checked,
      x: Number($("camX").value) || 0,
      y: Number($("camY").value) || 0,
    };
    $("modal").close();
    render();
    notice("Scene settings applied");
  };
}

function openWorld() {
  flushScene();
  modal(
    "World & Project Settings",
    `<div class="row"><label>Project name</label><input id="worldName" value="${esc(p.name)}" maxlength="60"></div>
    <div class="row"><label>Stage</label><span>960 × 540 px · top-left origin</span></div>
    <div class="row"><label>Grid size</label><input id="worldGrid" type="number" min="4" max="128" value="${p.settings.gridSize}"></div>
    <div class="row"><label>Pixel-perfect scaling</label><input id="worldPixel" type="checkbox" ${p.settings.pixelPerfect ? "checked" : ""}></div>
    <div class="row"><label>Show rulers</label><input id="worldRulers" type="checkbox" ${p.settings.showRulers ? "checked" : ""}></div>
    <p class="muted">${p.scenes.length} scene(s), ${p.scenes.reduce((n, s) => n + s.objects.length, 0)} object(s), ${p.assets.length} asset(s), ${p.prefabs.length} prefab(s).</p>
    <div class="row">${btn("worldApply", "save", "Apply settings", "Apply settings", "accent wide")}</div>`,
  );
  link("worldApply", () => {
    change();
    p.name = $("worldName").value.trim() || p.name;
    p.settings.gridSize = clamp(Number($("worldGrid").value) || 16, 4, 128);
    p.settings.pixelPerfect = $("worldPixel").checked;
    p.settings.showRulers = $("worldRulers").checked;
    $("modal").close();
    render();
    notice("World settings applied");
  });
}
