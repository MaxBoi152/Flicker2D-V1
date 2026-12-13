"use strict";
// Tilemap painting, multiple tile layers, and deterministic procedural worlds.
function drawTiles(ctx, object, images) {
  const t = object.tiles;
  if (!t || !Array.isArray(t.cells)) return;
  const size = t.size || 32,
    cols = t.cols || Math.ceil((object.w || 960) / size);
  for (let i = 0; i < t.cells.length; i++) {
    const id = t.cells[i];
    if (!id) continue;
    const img = images.get ? images.get(id) : images[id];
    const x = -object.w / 2 + (i % cols) * size,
      y = -object.h / 2 + Math.floor(i / cols) * size;
    if (img?.naturalWidth) ctx.drawImage(img, x, y, size, size);
    else {
      ctx.fillStyle = "#5c607a";
      ctx.fillRect(x, y, size, size);
    }
  }
}

function tileAssets() {
  const images = p.assets.filter((a) => a.type === "image");
  if (images.length) return images;
  // A blank project still needs something to paint with.
  const make = (name, dark, light) => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const g = c.getContext("2d");
    g.fillStyle = dark;
    g.fillRect(0, 0, 32, 32);
    let seed = name.length * 97;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = light;
      g.globalAlpha = 0.25 + rand() * 0.45;
      g.fillRect(Math.floor(rand() * 30), Math.floor(rand() * 30), 2 + Math.floor(rand() * 3), 2);
    }
    g.globalAlpha = 1;
    return {
      id: "tile-" + uid(),
      type: "image",
      name,
      src: c.toDataURL("image/png"),
      folder: "Tiles",
      tags: ["tile", "procedural"],
    };
  };
  change();
  p.assets.push(make("Grass Tile", "#24543b", "#86d737"), make("Stone Tile", "#4a4d5c", "#aeb4c8"));
  return p.assets.filter((a) => a.type === "image");
}

function newTilemap(name = "Tilemap") {
  const size = p.settings?.gridSize === 16 || p.settings?.gridSize === 32 ? p.settings.gridSize : 32;
  const cols = Math.ceil(960 / size),
    rows = Math.ceil(540 / size);
  return {
    id: uid(),
    name,
    type: "rect",
    x: 0,
    y: 0,
    w: 960,
    h: 540,
    angle: 0,
    color: "#ffffff",
    text: "",
    asset: "",
    font: "",
    hidden: false,
    locked: true,
    opacity: 1,
    layer: "Tiles",
    tags: ["tilemap"],
    group: "",
    ui: false,
    anchor: "top-left",
    hp: 0,
    maxHp: 0,
    blocks: [],
    tiles: { size, cols, rows, cells: new Array(cols * rows).fill(""), solid: true },
  };
}

function openTiles(id = null) {
  flushScene();
  const mapObjects = p.objects.filter((o) => o.tiles);
  if (!mapObjects.length) {
    modal(
      "Tilemap Editor",
      `<p>No tilemap in this scene yet. A tilemap is a locked 960 × 540 layer you paint under the actors.</p>
      <div class="row"><label>Tile size</label><select id="tmSize"><option value="16">16 px</option><option value="32" selected>32 px</option><option value="48">48 px</option><option value="64">64 px</option></select></div>
      <div class="row">${btn("tmCreate", "plus", "Create tilemap layer", "Create tilemap", "accent wide")}</div>
      <p class="muted">Use several tilemaps for parallax or separate collision layers.</p>`,
    );
    link("tmCreate", () => {
      change();
      if (!p.assets.some((a) => a.type === "image")) tileAssets();
      const tm = newTilemap();
      tm.tiles.size = Number($("tmSize").value) || 32;
      tm.tiles.cols = Math.ceil(960 / tm.tiles.size);
      tm.tiles.rows = Math.ceil(540 / tm.tiles.size);
      tm.tiles.cells = new Array(tm.tiles.cols * tm.tiles.rows).fill("");
      p.objects.unshift(tm);
      flushScene();
      sel = tm.id;
      $("modal").close();
      render();
      openTiles(tm.id);
    });
    return;
  }
  const current =
    mapObjects.find((o) => o.id === id) ||
    (selected()?.tiles ? selected() : null) ||
    mapObjects[0];
  editTilemap(current.id);
}

function editTilemap(id) {
  const objects = p.objects.filter((o) => o.tiles);
  const obj = objects.find((o) => o.id === id) || objects[0];
  if (!obj) return;
  const t = obj.tiles;
  const assets = tileAssets();
  let brush = t.cells.find(Boolean) || assets[0]?.id || "";
  let mode = "paint",
    drawing = false,
    hover = null;
  const images = new Map();
  let pending = 0;
  for (const a of assets) {
    const img = new Image();
    img.onload = () => {
      pending = Math.max(0, pending - 1);
      draw();
    };
    img.src = a.src;
    images.set(a.id, img);
    if (!img.complete) pending++;
  }

  modal(
    `Tilemap — ${esc(obj.name)}`,
    `<div class="tile-layout">
      <div class="tile-side">
        <h3>Paint</h3>
        <div class="row">
          <button id="tmPaint" class="active">Paint</button>
          <button id="tmErase">Erase</button>
          <button id="tmFill">Fill</button>
          <button id="tmPick">Pick</button>
        </div>
        <div class="row"><label>Solid</label><input id="tmSolid" type="checkbox" ${t.solid ? "checked" : ""}><span class="muted">collides in play</span></div>
        <h3>Tile palette</h3>
        <div id="tmPalette" class="tile-palette">${assets
          .map(
            (a) =>
              `<button data-tile="${esc(a.id)}" class="${a.id === brush ? "active" : ""}" title="${esc(a.name)}"><img src="${esc(a.src)}" alt=""><span>${esc(a.name)}</span></button>`,
          )
          .join("") || '<p class="muted">Import images to paint tiles.</p>'}</div>
        <h3>Procedural</h3>
        <div class="row"><select id="tmKind"><option value="grass">Grass field</option><option value="dungeon">Dungeon rooms</option><option value="cave">Cave</option></select><input id="tmSeed" type="number" value="42" title="Seed"></div>
        <div class="row"><button id="tmGen" class="accent">Generate</button><button id="tmClear">Clear</button></div>
        <h3>Layers</h3>
        <div class="scene-list">${objects
          .map(
            (o) =>
              `<div class="scene-row ${o.id === obj.id ? "active" : ""}"><button data-layer="${esc(o.id)}">${o.id === obj.id ? "Edit" : "Open"}</button><span class="ellipsis stretch">${esc(o.name)}<br><small>${o.tiles.size}px · ${o.tiles.cells.filter(Boolean).length} tiles</small></span><button data-ldel="${esc(o.id)}">✕</button></div>`,
          )
          .join("")}</div>
        <div class="row">${btn("tmAdd", "plus", "Add another tilemap layer", "Add layer", "outline")}</div>
      </div>
      <div class="tile-main">
        <canvas id="tmCanvas" width="960" height="540"></canvas>
        <div class="row"><span class="muted">Left-drag paints · right-drag erases · ${t.cols} × ${t.rows} cells</span><span class="stretch"></span>${btn("tmApply", "save", "Finish editing", "Done", "accent")}</div>
      </div>
    </div>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => $("modal").classList.remove("wide-modal"), { once: true });

  const board = $("tmCanvas"),
    g = board.getContext("2d");
  function draw() {
    g.imageSmoothingEnabled = false;
    g.fillStyle = "#171925";
    g.fillRect(0, 0, 960, 540);
    for (let y = 0; y < t.rows; y++)
      for (let x = 0; x < t.cols; x++) {
        if ((x + y) % 2) {
          g.fillStyle = "#1e2130";
          g.fillRect(x * t.size, y * t.size, t.size, t.size);
        }
      }
    for (let i = 0; i < t.cells.length; i++) {
      const a = t.cells[i];
      if (!a) continue;
      const img = images.get(a);
      const x = (i % t.cols) * t.size,
        y = Math.floor(i / t.cols) * t.size;
      if (img?.naturalWidth) g.drawImage(img, x, y, t.size, t.size);
      else {
        g.fillStyle = "#535873";
        g.fillRect(x, y, t.size, t.size);
      }
    }
    if (t.size >= 16) {
      g.strokeStyle = "#ffffff12";
      g.lineWidth = 1;
      g.beginPath();
      for (let x = 0; x <= t.cols; x++) {
        g.moveTo(x * t.size + 0.5, 0);
        g.lineTo(x * t.size + 0.5, 540);
      }
      for (let y = 0; y <= t.rows; y++) {
        g.moveTo(0, y * t.size + 0.5);
        g.lineTo(960, y * t.size + 0.5);
      }
      g.stroke();
    }
    if (hover) {
      g.strokeStyle = "#c2afff";
      g.lineWidth = 3;
      g.strokeRect(hover.x * t.size + 1, hover.y * t.size + 1, t.size - 2, t.size - 2);
    }
    g.fillStyle = "#141533cc";
    g.fillRect(12, 12, 210, 28);
    g.fillStyle = "#fff8de";
    g.font = "16px sans-serif";
    g.fillText(`${mode} · ${brush ? assets.find((a) => a.id === brush)?.name || "tile" : "empty"}`, 20, 31);
  }

  function cellAt(e) {
    const r = board.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * t.cols);
    const y = Math.floor(((e.clientY - r.top) / r.height) * t.rows);
    if (x < 0 || y < 0 || x >= t.cols || y >= t.rows) return null;
    return { x, y, i: y * t.cols + x };
  }
  function flood(start, target) {
    if (target === brush) return;
    const q = [start],
      seen = new Set();
    while (q.length) {
      const i = q.pop();
      if (seen.has(i) || t.cells[i] !== target) continue;
      seen.add(i);
      t.cells[i] = brush;
      const x = i % t.cols,
        y = Math.floor(i / t.cols);
      if (x > 0) q.push(i - 1);
      if (x < t.cols - 1) q.push(i + 1);
      if (y > 0) q.push(i - t.cols);
      if (y < t.rows - 1) q.push(i + t.cols);
    }
  }
  function paintAt(e, erase = false) {
    const c = cellAt(e);
    if (!c) return;
    if (mode === "pick" && !erase) {
      brush = t.cells[c.i] || brush;
      document.querySelectorAll("[data-tile]").forEach((b) => b.classList.toggle("active", b.dataset.tile === brush));
      draw();
      return;
    }
    if (mode === "fill" && !erase) {
      flood(c.i, t.cells[c.i]);
    } else {
      t.cells[c.i] = erase || mode === "erase" ? "" : brush;
    }
    draw();
  }
  board.oncontextmenu = (e) => e.preventDefault();
  board.onpointerdown = (e) => {
    if (!brush && mode === "paint") return notice("Pick a tile from the palette");
    change();
    drawing = true;
    board.setPointerCapture(e.pointerId);
    paintAt(e, e.button === 2);
  };
  board.onpointermove = (e) => {
    hover = cellAt(e);
    if (drawing) paintAt(e, e.buttons === 2);
    else draw();
  };
  board.onpointerleave = () => {
    hover = null;
    draw();
  };
  board.onpointerup = board.onlostpointercapture = () => (drawing = false);

  const setMode = (m) => {
    mode = m;
    for (const [id, key] of [["tmPaint", "paint"], ["tmErase", "erase"], ["tmFill", "fill"], ["tmPick", "pick"]])
      $(id).classList.toggle("active", mode === key);
    draw();
  };
  link("tmPaint", () => setMode("paint"));
  link("tmErase", () => setMode("erase"));
  link("tmFill", () => setMode("fill"));
  link("tmPick", () => setMode("pick"));
  $("tmSolid").onchange = (e) => {
    change();
    t.solid = e.target.checked;
    obj.tags = [...new Set([...(obj.tags || []), "tilemap"])];
  };
  document.querySelectorAll("[data-tile]").forEach(
    (b) =>
      (b.onclick = () => {
        brush = b.dataset.tile;
        document.querySelectorAll("[data-tile]").forEach((x) => x.classList.toggle("active", x === b));
        setMode("paint");
      }),
  );
  link("tmClear", () => {
    if (!confirm("Clear every tile in this layer?")) return;
    change();
    t.cells.fill("");
    draw();
    notice("Tilemap cleared");
  });
  link("tmGen", () => {
    const kind = $("tmKind").value;
    let seed = (Number($("tmSeed").value) || 42) >>> 0;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const pick = (words) =>
      assets.find((a) => words.some((w) => a.name.toLowerCase().includes(w)))?.id ||
      assets[Math.floor(rnd() * assets.length)]?.id ||
      "";
    const grass = pick(["grass", "ground", "tile"]);
    const stone = pick(["stone", "wall", "brick", "rock"]);
    const floor = pick(["floor", "dirt", "sand", "path"]) || grass;
    change();
    if (kind === "grass") {
      for (let i = 0; i < t.cells.length; i++)
        t.cells[i] = rnd() > 0.08 ? (rnd() > 0.22 ? grass : floor) : "";
    } else if (kind === "cave") {
      for (let y = 0; y < t.rows; y++)
        for (let x = 0; x < t.cols; x++) {
          const edge = x < 2 || y < 2 || x > t.cols - 3 || y > t.rows - 3;
          t.cells[y * t.cols + x] = edge || rnd() < 0.13 ? stone : floor;
        }
      for (let r = 0; r < 6; r++) {
        const cx = 3 + Math.floor(rnd() * (t.cols - 6)),
          cy = 3 + Math.floor(rnd() * (t.rows - 6)),
          rad = 2 + Math.floor(rnd() * 4);
        for (let y = -rad; y <= rad; y++)
          for (let x = -rad; x <= rad; x++)
            if (x * x + y * y <= rad * rad)
              t.cells[(cy + y) * t.cols + (cx + x)] = floor;
      }
    } else {
      t.cells.fill(stone);
      const rooms = [];
      for (let r = 0; r < 7; r++) {
        const w = 4 + Math.floor(rnd() * 8),
          h = 3 + Math.floor(rnd() * 6),
          x = 2 + Math.floor(rnd() * (t.cols - w - 4)),
          y = 2 + Math.floor(rnd() * (t.rows - h - 4));
        rooms.push({ x, y, w, h });
        for (let yy = y; yy < y + h; yy++)
          for (let xx = x; xx < x + w; xx++) t.cells[yy * t.cols + xx] = floor;
      }
      for (let i = 1; i < rooms.length; i++) {
        const a = rooms[i - 1],
          b = rooms[i];
        const ax = Math.floor(a.x + a.w / 2),
          ay = Math.floor(a.y + a.h / 2),
          bx = Math.floor(b.x + b.w / 2),
          by = Math.floor(b.y + b.h / 2);
        for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) t.cells[ay * t.cols + x] = floor;
        for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) t.cells[y * t.cols + bx] = floor;
      }
    }
    draw();
    notice("Generated " + kind + " · seed " + seed);
  });
  document.querySelectorAll("[data-layer]").forEach(
    (b) =>
      (b.onclick = () => {
        flushScene();
        editTilemap(b.dataset.layer);
      }),
  );
  document.querySelectorAll("[data-ldel]").forEach(
    (b) =>
      (b.onclick = () => {
        if (objects.length === 1) return notice("Keep at least one tilemap layer");
        if (!confirm("Delete this tilemap layer?")) return;
        change();
        p.objects = p.objects.filter((o) => o.id !== b.dataset.ldel);
        flushScene();
        $("modal").close();
        render();
        openTiles();
      }),
  );
  link("tmAdd", () => {
    change();
    const tm = newTilemap("Tilemap " + (objects.length + 1));
    tm.tiles.size = t.size;
    tm.tiles.cols = t.cols;
    tm.tiles.rows = t.rows;
    tm.tiles.cells = new Array(t.cols * t.rows).fill("");
    p.objects.unshift(tm);
    flushScene();
    editTilemap(tm.id);
  });
  link("tmApply", () => {
    obj.tiles.cols = t.cols;
    obj.tiles.rows = t.rows;
    $("modal").close();
    render();
    notice("Tilemap saved");
  });
  draw();
}
