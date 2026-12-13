"use strict";
// Built-in Pixel Art Editor, Procedural Texture Generator, and Sprite-Sheet Slicer.
function openPixels(editAsset = null) {
  const PALETTE = [
    "#181425", "#38243b", "#6a3540", "#c44826", "#ff7524", "#ffb238",
    "#ffdb20", "#fff8de", "#24543b", "#469a33", "#86d737", "#48e4c3",
    "#49aff5", "#4168c5", "#987eff", "#ff5577",
  ];
  let size = 16,
    color = "#ff7524",
    mode = "draw",
    mirror = false,
    activeLayer = 0,
    drawing = false;
  let layers = [
    { name: "Layer 1", visible: true, data: new Array(size * size).fill("") },
  ];
  const undoStack = [];

  const pushUndo = () => {
    undoStack.push(layers.map((l) => ({ ...l, data: [...l.data] })));
    if (undoStack.length > 30) undoStack.shift();
  };

  modal(
    editAsset ? `Pixel Studio — ${editAsset.name}` : "Pixel Art Studio",
    `<div class="studio-grid">
      <div class="studio-side">
        <div class="row"><label>Size</label><select id="pxSize">${[16, 24, 32].map((n) => `<option value="${n}">${n}×${n}</option>`).join("")}</select></div>
        <div class="row">
          <button id="pxDraw" class="active">Pencil</button>
          <button id="pxErase">Eraser</button>
          <button id="pxFill">Fill</button>
          <button id="pxPick">Pick</button>
        </div>
        <div class="row">
          <button id="pxMirror">Mirror X</button>
          <button id="pxFlip">Flip H</button>
          <button id="pxRot">Rot 90°</button>
          <button id="pxUndo">Undo</button>
        </div>
        <div class="row"><label>Color</label><input id="pxColor" type="color" value="${color}"></div>
        <div id="pxPal" class="swatch-grid">${PALETTE.map((c) => `<button class="swatch" data-c="${c}" style="background:${c}" title="${c}"></button>`).join("")}</div>
        <div class="row"><label>Texture</label><select id="pxTex"><option value="grass">Grass</option><option value="stone">Stone</option><option value="brick">Brick</option><option value="wood">Wood</option></select><input id="pxSeed" type="number" value="42" title="Seed" style="width:62px"><button id="pxGen">Gen</button></div>
        <div class="row"><label>Layers</label><button id="pxAddL">+ Layer</button><button id="pxToggleL">Hide/Show</button><button id="pxMergeL">Merge</button></div>
        <div id="pxLayers" class="mini-list"></div>
      </div>
      <div class="studio-main">
        <canvas id="pxCanvas" width="320" height="320" class="px-board"></canvas>
        <div class="row" style="margin-top:10px">
          <input id="pxName" value="${esc(editAsset ? editAsset.name : "Custom Sprite")}" maxlength="40" aria-label="Sprite name">
          <button id="pxSave" class="accent">Save to Assets</button>
          ${editAsset ? `<button id="pxSlice" class="outline">Slice Sheet…</button>` : ""}
        </div>
      </div>
    </div>`,
  );
  $("modal").classList.add("wide-modal");

  const board = $("pxCanvas"),
    bctx = board.getContext("2d");

  function paintBoard() {
    const cell = board.width / size;
    bctx.clearRect(0, 0, board.width, board.height);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        bctx.fillStyle = (x + y) % 2 ? "#1e2029" : "#262834";
        bctx.fillRect(x * cell, y * cell, cell, cell);
      }
    for (const l of layers) {
      if (!l.visible) continue;
      for (let i = 0; i < l.data.length; i++) {
        if (!l.data[i]) continue;
        bctx.fillStyle = l.data[i];
        bctx.fillRect((i % size) * cell, Math.floor(i / size) * cell, cell, cell);
      }
    }
    bctx.strokeStyle = "#ffffff18";
    bctx.beginPath();
    for (let i = 0; i <= size; i++) {
      bctx.moveTo(i * cell, 0);
      bctx.lineTo(i * cell, board.height);
      bctx.moveTo(0, i * cell);
      bctx.lineTo(board.width, i * cell);
    }
    bctx.stroke();
    $("pxLayers").innerHTML = layers
      .map(
        (l, i) =>
          `<button data-li="${i}" class="${i === activeLayer ? "active" : ""}">${esc(l.name)} ${l.visible ? "" : "(hidden)"}</button>`,
      )
      .join("");
    $("pxLayers")
      .querySelectorAll("[data-li]")
      .forEach((b) => (b.onclick = () => { activeLayer = +b.dataset.li; paintBoard(); }));
  }

  function loadFromAsset(a) {
    const img = new Image();
    img.onload = () => {
      size = img.width <= 16 && img.height <= 16 ? 16 : img.width <= 24 ? 24 : 32;
      $("pxSize").value = String(size);
      const tmp = document.createElement("canvas");
      tmp.width = size;
      tmp.height = size;
      const tctx = tmp.getContext("2d");
      tctx.imageSmoothingEnabled = false;
      tctx.drawImage(img, 0, 0, size, size);
      const px = tctx.getImageData(0, 0, size, size).data;
      const arr = new Array(size * size).fill("");
      for (let i = 0; i < size * size; i++) {
        if (px[i * 4 + 3] > 30) {
          arr[i] =
            "#" +
            [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]
              .map((v) => v.toString(16).padStart(2, "0"))
              .join("");
        }
      }
      layers = [{ name: "Layer 1", visible: true, data: arr }];
      activeLayer = 0;
      paintBoard();
    };
    img.src = a.src;
  }

  function flood(data, x, y, target, rep) {
    if (target === rep) return;
    const q = [[x, y]];
    while (q.length) {
      const [cx, cy] = q.pop();
      if (cx < 0 || cy < 0 || cx >= size || cy >= size) continue;
      const idx = cy * size + cx;
      if (data[idx] !== target) continue;
      data[idx] = rep;
      q.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
  }

  function applyAt(e) {
    const r = board.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * size);
    const y = Math.floor(((e.clientY - r.top) / r.height) * size);
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const data = layers[activeLayer].data;
    if (mode === "pick") {
      if (data[y * size + x]) {
        color = data[y * size + x];
        $("pxColor").value = color;
        mode = "draw";
        syncToolBtns();
      }
      return;
    }
    if (mode === "fill") {
      flood(data, x, y, data[y * size + x], color);
      paintBoard();
      return;
    }
    const val = mode === "erase" ? "" : color;
    data[y * size + x] = val;
    if (mirror) data[y * size + (size - 1 - x)] = val;
    paintBoard();
  }

  function syncToolBtns() {
    for (const [id, m] of [["pxDraw", "draw"], ["pxErase", "erase"], ["pxFill", "fill"], ["pxPick", "pick"]])
      $(id).classList.toggle("active", mode === m);
    $("pxMirror").classList.toggle("active", mirror);
  }

  board.onpointerdown = (e) => {
    pushUndo();
    drawing = true;
    applyAt(e);
    board.setPointerCapture(e.pointerId);
  };
  board.onpointermove = (e) => { if (drawing && mode !== "fill") applyAt(e); };
  board.onpointerup = board.onlostpointercapture = () => (drawing = false);

  link("pxDraw", () => { mode = "draw"; syncToolBtns(); });
  link("pxErase", () => { mode = "erase"; syncToolBtns(); });
  link("pxFill", () => { mode = "fill"; syncToolBtns(); });
  link("pxPick", () => { mode = "pick"; syncToolBtns(); });
  link("pxMirror", () => { mirror = !mirror; syncToolBtns(); });
  link("pxUndo", () => { if (undoStack.length) { layers = undoStack.pop(); activeLayer = Math.min(activeLayer, layers.length - 1); paintBoard(); } });
  link("pxFlip", () => {
    pushUndo();
    const d = layers[activeLayer].data, next = [...d];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) next[y * size + (size - 1 - x)] = d[y * size + x];
    layers[activeLayer].data = next;
    paintBoard();
  });
  link("pxRot", () => {
    pushUndo();
    const d = layers[activeLayer].data, next = new Array(size * size).fill("");
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) next[x * size + (size - 1 - y)] = d[y * size + x];
    layers[activeLayer].data = next;
    paintBoard();
  });
  $("pxColor").oninput = (e) => { color = e.target.value; };
  $("pxPal").querySelectorAll(".swatch").forEach((b) => (b.onclick = () => { color = b.dataset.c; $("pxColor").value = color; }));
  $("pxSize").onchange = (e) => {
    pushUndo();
    size = +e.target.value;
    layers = [{ name: "Layer 1", visible: true, data: new Array(size * size).fill("") }];
    activeLayer = 0;
    paintBoard();
  };
  link("pxAddL", () => {
    pushUndo();
    layers.push({ name: "Layer " + (layers.length + 1), visible: true, data: new Array(size * size).fill("") });
    activeLayer = layers.length - 1;
    paintBoard();
  });
  link("pxToggleL", () => { layers[activeLayer].visible = !layers[activeLayer].visible; paintBoard(); });
  link("pxMergeL", () => {
    if (layers.length < 2) return;
    pushUndo();
    const merged = new Array(size * size).fill("");
    for (const l of layers) if (l.visible) l.data.forEach((c, i) => { if (c) merged[i] = c; });
    layers = [{ name: "Merged", visible: true, data: merged }];
    activeLayer = 0;
    paintBoard();
  });
  link("pxGen", () => {
    pushUndo();
    let s = (Number($("pxSeed").value) || 42) >>> 0;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const kind = $("pxTex").value, d = layers[activeLayer].data;
    const sets = {
      grass: ["#24543b", "#469a33", "#86d737", "#d2f657"],
      stone: ["#4a4d5c", "#666a7d", "#84899e", "#373945"],
      brick: ["#8a3b3b", "#a64b42", "#6e2e33", "#c46350"],
      wood: ["#6a3d29", "#8a5236", "#542e1f", "#a86b45"],
    };
    const pal = sets[kind] || sets.stone;
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (kind === "brick" && (y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 0))
          d[y * size + x] = "#38243b";
        else if (kind === "wood") d[y * size + x] = pal[(Math.floor(y / 2 + rnd() * 1.3)) % pal.length];
        else d[y * size + x] = pal[Math.floor(rnd() * pal.length)];
      }
    paintBoard();
  });
  link("pxSave", () => {
    const out = document.createElement("canvas");
    out.width = size;
    out.height = size;
    const octx = out.getContext("2d");
    for (const l of layers) {
      if (!l.visible) continue;
      for (let i = 0; i < l.data.length; i++)
        if (l.data[i]) {
          octx.fillStyle = l.data[i];
          octx.fillRect(i % size, Math.floor(i / size), 1, 1);
        }
    }
    const src = out.toDataURL("image/png"),
      name = $("pxName").value.trim() || "Custom Sprite";
    change();
    if (editAsset) {
      editAsset.name = name;
      editAsset.src = src;
    } else {
      p.assets.unshift({ id: uid(), type: "image", name, src, folder: "Pixel Art", tags: ["pixel"] });
    }
    $("modal").classList.remove("wide-modal");
    $("modal").close();
    render();
    notice(`Saved "${name}" to Assets`);
  });

  if (editAsset && $("pxSlice")) {
    link("pxSlice", () => {
      const cols = Math.max(1, Math.min(16, Number(prompt("Columns to slice?", "2")) || 2));
      const rows = Math.max(1, Math.min(16, Number(prompt("Rows to slice?", "1")) || 1));
      const img = new Image();
      img.onload = () => {
        const fw = Math.floor(img.width / cols), fh = Math.floor(img.height / rows);
        if (fw < 1 || fh < 1) return notice("Sheet too small for that grid");
        change();
        let n = 0;
        for (let r = 0; r < rows; r++)
          for (let c = 0; c < cols; c++) {
            const tile = document.createElement("canvas");
            tile.width = fw;
            tile.height = fh;
            tile.getContext("2d").drawImage(img, c * fw, r * fh, fw, fh, 0, 0, fw, fh);
            p.assets.unshift({
              id: uid(),
              type: "image",
              name: `${editAsset.name} ${++n}`,
              src: tile.toDataURL("image/png"),
              folder: "Slices",
              tags: ["slice"],
            });
          }
        $("modal").classList.remove("wide-modal");
        $("modal").close();
        render();
        notice(`Sliced ${n} sprites into Assets`);
      };
      img.src = editAsset.src;
    });
  }

  $("modal").addEventListener("close", () => $("modal").classList.remove("wide-modal"), { once: true });
  if (editAsset) loadFromAsset(editAsset);
  else paintBoard();
}
