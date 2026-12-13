"use strict";
// Tools hub, batch editing, prefabs, live playtesting and export auditing.
function openTools() {
  modal(
    "Flicker2D Tools",
    `<p class="muted">Every tool edits the same project the player, HTML export and MCP server use.</p>
    <div class="tool-grid">
      <div class="tool-col"><h3>Create</h3>
        <div class="row">${btn("tPixels", "image", "Pixel art studio", "Pixel Art Studio", "wide")}${btn("tTiles", "grid", "Paint tilemaps", "Tilemap Editor", "wide")}</div>
        <div class="row">${btn("tAnim", "play", "Animation timeline", "Animation", "wide")}${btn("tFx", "screen", "Particles and audio", "Effects", "wide")}</div>
        <div class="row">${btn("tUi", "text", "HUD and menu elements", "UI Designer", "wide")}${btn("tSfx", "audio", "Generate retro sound effects", "Retro SFX Synth", "wide")}</div>
        <div class="row">${btn("tImport", "import", "Import files", "Import Assets", "wide")}</div>
      </div>
      <div class="tool-col"><h3>Organize</h3>
        <div class="row">${btn("tScenes", "scene", "Scenes, camera and music", "Scenes & Camera", "wide")}</div>
        <div class="row">${btn("tWorld", "sliders", "Project settings", "World Settings", "wide")}</div>
        <div class="row">${btn("tBatch", "copy", "Batch edits and prefabs", "Batch & Prefabs", "wide")}</div>
      </div>
      <div class="tool-col"><h3>Verify &amp; ship</h3>
        <div class="row">${btn("tDebug", "help", "Test and debug", "Test & Debug", "wide")}</div>
        <div class="row">${btn("tAudit", "check", "Audit the project", "Audit & Export", "wide")}</div>
        <div class="row">${btn("tSave", "save", "Download .flicker", "Save Project", "wide")}${btn("tExport", "export", "Standalone HTML", "Export HTML", "wide")}</div>
      </div>
    </div>
    <p class="muted">AI agents can edit the same file with <code>mcp/server.mjs</code>: scenes, objects, tilemaps, animation, prefabs, batch changes and audits.</p>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => $("modal").classList.remove("wide-modal"), { once: true });
  const run = (id, fn) => {
    if (!$(id)) return;
    link(id, () => {
      $("modal").close();
      fn();
    });
  };
  run("tPixels", () => openPixels());
  run("tTiles", () => openTiles());
  run("tAnim", () => openAnimation());
  run("tFx", () => openEffects());
  run("tUi", () => openUI());
  run("tSfx", () => openSfx());
  run("tImport", () => $("files").click());
  run("tScenes", () => openScenes());
  run("tWorld", () => openWorld());
  run("tBatch", () => openBatch());
  run("tDebug", () => openDebug());
  run("tAudit", () => openAudit());
  run("tSave", save);
  run("tExport", exportGame);
}

function openBatch() {
  flushScene();
  const checked = new Set(sel ? [sel] : []);
  modal(
    "Batch & Prefabs",
    `<div class="tool-grid">
      <div class="tool-col">
        <h3>Objects in “${esc(activeScene()?.name || "Scene")}”</h3>
        <div class="row"><button id="batchAll">Select all</button><button id="batchNone">None</button><span class="stretch"></span><span id="batchCount" class="muted"></span></div>
        <div class="batch-list" id="batchList">${p.objects
          .slice()
          .reverse()
          .map(
            (o) =>
              `<label class="batch-row"><input type="checkbox" data-id="${esc(o.id)}" ${checked.has(o.id) ? "checked" : ""}><span class="ellipsis stretch">${esc(o.name)} <small>(${o.type}${o.tiles ? " · tilemap" : ""})</small></span><small>${Math.round(o.x)},${Math.round(o.y)}</small></label>`,
          )
          .join("") || '<p class="muted">No objects yet.</p>'}</div>
      </div>
      <div class="tool-col">
        <h3>Bulk edit</h3>
        <div class="row"><label>Move X</label><input id="bDx" type="number" value="0"><label>Y</label><input id="bDy" type="number" value="0"></div>
        <div class="row"><label>Color</label><input id="bColor" type="color" value="#aa89ff"><label><input id="bUseColor" type="checkbox"> Apply color</label></div>
        <div class="row"><label>Layer</label><input id="bLayer" placeholder="Leave blank to keep"><label>Tag</label><input id="bTag" placeholder="Add tag"></div>
        <div class="row"><label><input id="bHide" type="checkbox"> Hide</label><label><input id="bLock" type="checkbox"> Lock</label></div>
        <div class="row"><button id="bApply" class="accent">Apply to selected</button><button id="bDup">Duplicate</button><button id="bDel">Delete</button></div>
        <h3>Prefabs</h3>
        <div class="row"><button id="pfSave">Save selected as prefab</button></div>
        <div class="scene-list">${p.prefabs
          .map(
            (pf) =>
              `<div class="scene-row"><span class="ellipsis stretch"><b>${esc(pf.name)}</b><br><small>${esc(pf.template.type)}</small></span><button data-pf="${esc(pf.id)}">Place</button><button data-pfdel="${esc(pf.id)}">✕</button></div>`,
          )
          .join("") || '<p class="muted">No prefabs yet. Select an object and save it as a reusable prefab.</p>'}</div>
        <p class="muted">Prefabs are stored in the project and available to MCP through <code>inspect_project</code>.</p>
      </div>
    </div>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => $("modal").classList.remove("wide-modal"), { once: true });
  const boxes = [...document.querySelectorAll("[data-id]")];
  const chosen = () => boxes.filter((b) => b.checked).map((b) => b.dataset.id);
  const count = () => ($("batchCount").textContent = `${chosen().length} selected`);
  boxes.forEach((b) => (b.onchange = count));
  count();
  link("batchAll", () => {
    boxes.forEach((b) => (b.checked = true));
    count();
  });
  link("batchNone", () => {
    boxes.forEach((b) => (b.checked = false));
    count();
  });
  const after = (msg) => {
    $("modal").close();
    render();
    notice(msg);
    openBatch();
  };
  link("bApply", () => {
    const ids = chosen();
    if (!ids.length) return notice("Select at least one object");
    change();
    const dx = Number($("bDx").value) || 0,
      dy = Number($("bDy").value) || 0,
      color = $("bColor").value,
      layer = $("bLayer").value.trim(),
      tag = $("bTag").value.trim(),
      useColor = $("bUseColor").checked,
      hide = $("bHide").checked,
      lock = $("bLock").checked;
    for (const o of p.objects.filter((x) => ids.includes(x.id))) {
      o.x += dx;
      o.y += dy;
      if (useColor) o.color = color;
      if (layer) o.layer = layer;
      if (tag) o.tags = [...new Set([...(o.tags || []), tag])];
      if (hide) o.hidden = true;
      if (lock) o.locked = true;
    }
    after(`Updated ${ids.length} object(s)`);
  });
  link("bDup", () => {
    const ids = chosen();
    if (!ids.length) return notice("Select at least one object");
    change();
    const map = new Map();
    const copies = p.objects.filter((o) => ids.includes(o.id)).map((o) => {
      const n = structuredClone(o);
      n.id = uid();
      n.name = o.name + " copy";
      n.x += 12;
      n.y += 12;
      n.locked = false;
      map.set(o.id, n.id);
      return n;
    });
    for (const o of copies)
      o.blocks.forEach((b) => {
        if (b.target) b.target = map.get(b.target) || "";
      });
    p.objects.push(...copies);
    render();
    $("modal").close();
    notice(`Duplicated ${copies.length} object(s)`);
    openBatch();
  });
  link("bDel", () => {
    const ids = chosen();
    if (!ids.length) return notice("Select at least one object");
    if (!confirm(`Delete ${ids.length} object(s)?`)) return;
    change();
    p.objects = p.objects.filter((o) => !ids.includes(o.id));
    for (const o of p.objects)
      o.blocks = o.blocks.filter((b) => !(b.event === "touch" && ids.includes(b.target)));
    sel = null;
    flushScene();
    after(`Deleted ${ids.length} object(s)`);
  });
  link("pfSave", () => {
    const ids = chosen();
    if (!ids.length) return notice("Select one object to save as a prefab");
    const name = prompt("Prefab name", p.objects.find((o) => o.id === ids[0])?.name || "Prefab");
    if (!name?.trim()) return;
    change();
    const template = structuredClone(p.objects.find((o) => o.id === ids[0]));
    template.id = uid();
    p.prefabs.push({
      id: uid(),
      name: name.trim().slice(0, 60),
      template: FlickerCore.normalObject(template),
    });
    $("modal").close();
    render();
    notice(`Saved prefab "${name.trim()}"`);
    openBatch();
  });
  document.querySelectorAll("[data-pf]").forEach(
    (b) =>
      (b.onclick = () => {
        const pf = p.prefabs.find((x) => x.id === b.dataset.pf);
        if (!pf) return;
        change();
        const o = structuredClone(pf.template);
        o.id = uid();
        o.name = pf.name;
        o.x = 480 - o.w / 2;
        o.y = 270 - o.h / 2;
        o.locked = false;
        for (const block of o.blocks || [])
          if (block.event === "touch" && !p.objects.some((x) => x.id === block.target))
            block.target = "";
        p.objects.push(o);
        sel = o.id;
        $("modal").close();
        render();
        notice(`Placed prefab "${pf.name}"`);
        openBatch();
      }),
  );
  document.querySelectorAll("[data-pfdel]").forEach(
    (b) =>
      (b.onclick = () => {
        if (!confirm("Delete this prefab?")) return;
        change();
        p.prefabs = p.prefabs.filter((x) => x.id !== b.dataset.pfdel);
        $("modal").close();
        render();
        openBatch();
      }),
  );
}

function openAudit() {
  flushScene();
  let audit;
  try {
    audit = FlickerCore.auditProject(p);
  } catch (e) {
    return modal("Project Audit", `<p class="error">${esc(e.message)}</p>`);
  }
  const iconFor = (l) => (l === "error" ? "✕" : l === "warning" ? "!" : "i");
  modal(
    "Audit & Export",
    `<div class="row">
      <span class="badge ${audit.ok ? "good" : "bad"}">${audit.ok ? "Ready to export" : "Fix errors first"}</span>
      <span class="muted">${audit.summary.scenes} scenes · ${audit.summary.objects} objects · ${audit.summary.assets} assets · ${audit.summary.prefabs} prefabs</span>
    </div>
    <div class="row"><button id="auScene" class="outline">Scenes & Camera</button><button id="auWorld" class="outline">World settings</button><span class="stretch"></span><button id="auSave">Save project</button><button id="auExport" class="accent">Export HTML</button></div>
    <div class="audit-list">${audit.issues
      .map(
        (i) =>
          `<div class="audit-row ${i.level}"><b>${iconFor(i.level)}</b><span class="stretch">${esc(i.message)}</span>${i.object ? `<button data-goto="${esc(i.scene || "")}|${esc(i.object)}">Select</button>` : i.scene ? `<button data-scene="${esc(i.scene)}">Open scene</button>` : ""}</div>`,
      )
      .join("") || '<p class="muted">No issues found. This project is ready to export.</p>'}</div>
    <h3>Scene summary</h3>
    <div class="audit-list">${p.scenes
      .map(
        (s) =>
          `<div class="audit-row"><b>${esc(s.name)}</b><span class="stretch">${s.objects.length} objects · ${s.camera.follow ? "camera follows " + esc(s.objects.find((o) => o.id === s.camera.follow)?.name || s.camera.follow) : "fixed camera"}${s.music ? " · music" : ""}</span><button data-scene="${esc(s.id)}">Open</button></div>`,
      )
      .join("")}</div>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => $("modal").classList.remove("wide-modal"), { once: true });
  link("auScene", () => {
    $("modal").close();
    openScenes();
  });
  link("auWorld", () => {
    $("modal").close();
    openWorld();
  });
  link("auSave", save);
  link("auExport", () => {
    $("modal").close();
    exportGame();
  });
  document.querySelectorAll("[data-scene]").forEach(
    (b) =>
      (b.onclick = () => {
        $("modal").close();
        setScene(b.dataset.scene);
      }),
  );
  document.querySelectorAll("[data-goto]").forEach(
    (b) =>
      (b.onclick = () => {
        const [scene, object] = b.dataset.goto.split("|");
        $("modal").close();
        if (scene) setScene(scene, true);
        sel = object;
        render();
        const o = selected();
        if (o) notice(`Selected "${o.name}"`);
      }),
  );
}

function openDebug() {
  flushScene();
  const data = structuredClone(p);
  let test = null,
    boxes = false,
    paused = false,
    lastUI = 0;
  modal(
    "Test & Debug",
    `<div class="debug-layout">
      <canvas id="dbCanvas" width="960" height="540"></canvas>
      <div class="debug-side">
        <div class="row"><button id="dbPause" class="accent">Pause</button><button id="dbStep">Step</button><button id="dbStep10">Step 10</button></div>
        <div class="row"><button id="dbReset">Reset</button><label><input id="dbBoxes" type="checkbox"> Hitboxes</label></div>
        <div class="row"><label>Keys</label><input id="dbKeys" value="ArrowRight" placeholder="ArrowRight,Space"></div>
        <div class="row"><button id="dbApplyKeys">Send keys once</button></div>
        <h3>Snapshot</h3>
        <pre id="dbSnapshot">Starting…</pre>
        <h3>Log</h3>
        <pre id="dbLog"></pre>
        <p class="muted">Play mode runs a copy of the project. Editing still happens in the main editor behind this dialog.</p>
      </div>
    </div>`,
  );
  $("modal").classList.add("debug-modal");
  $("modal").addEventListener("close", () => {
    test?.stop();
    $("modal").classList.remove("debug-modal");
  }, { once: true });
  const board = $("dbCanvas");
  const show = (snap) => {
    $("dbSnapshot").textContent = JSON.stringify(snap, null, 2).slice(0, 5000);
    $("dbLog").textContent = snap.logs.map((l) => `${l.t}s  ${l.msg}`).join("\n");
  };
  try {
    test = player(board, data, true, {
      debugBoxes: false,
      onStats: (snap) => {
        const now = performance.now();
        if (now - lastUI < 140) return;
        lastUI = now;
        show(snap);
      },
    });
  } catch (e) {
    $("dbSnapshot").textContent = "Runtime error: " + e.message;
    return;
  }
  link("dbPause", () => {
    paused = !paused;
    test.pause(paused);
    $("dbPause").textContent = paused ? "Play" : "Pause";
  });
  const keys = () =>
    $("dbKeys").value
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  link("dbStep", () => {
    test.pause(true);
    paused = true;
    $("dbPause").textContent = "Play";
    show(test.step(1, keys()));
  });
  link("dbStep10", () => {
    test.pause(true);
    paused = true;
    $("dbPause").textContent = "Play";
    show(test.step(10, keys()));
  });
  link("dbReset", () => {
    test.pause(false);
    paused = false;
    $("dbPause").textContent = "Pause";
    show(test.reset());
  });
  $("dbBoxes").onchange = (e) => {
    boxes = e.target.checked;
    test.setDebug(boxes);
    test.draw();
  };
  link("dbApplyKeys", () => {
    test.setKeys(keys());
    show(test.snapshot());
  });
  show(test.snapshot());
}

// ---- UI / HUD Designer ----
function openUI() {
  flushScene();
  const anchorPos = {
    "top-left": [24, 20],
    "top-right": [736, 20],
    "bottom-left": [24, 474],
    "bottom-right": [736, 474],
    center: [380, 245],
  };
  const sceneOpts = p.scenes
    .map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`)
    .join("");
  modal(
    "UI & HUD Designer",
    `<p class="muted">UI objects stay pinned to the screen regardless of camera movement. Text supports live tokens: <code>{score}</code>, <code>{hp}</code>, <code>{maxHp}</code>, <code>{time}</code>, <code>{scene}</code>.</p>
    <div class="tool-grid">
      <div class="tool-col">
        <h3>Quick HUD Presets</h3>
        <div class="row"><button id="uiScore" class="outline wide">Score Counter ({score})</button></div>
        <div class="row"><button id="uiHealth" class="outline wide">Health Display (HP {hp}/{maxHp})</button></div>
        <div class="row"><button id="uiTimer" class="outline wide">Timer Display ({time}s)</button></div>
        <div class="row"><button id="uiTitle" class="outline wide">Title Banner</button></div>
      </div>
      <div class="tool-col">
        <h3>Clickable Menu Button</h3>
        <div class="row"><label>Label</label><input id="uiBtnText" value="Start Game" maxlength="40"></div>
        <div class="row"><label>Anchor</label><select id="uiAnchor">${FlickerCore.ANCHORS.map((a) => `<option value="${a}" ${a === "center" ? "selected" : ""}>${a}</option>`).join("")}</select></div>
        <div class="row"><label>On click</label><select id="uiAction"><option value="scene">Switch scene</option><option value="emit">Send signal</option><option value="respawn">Respawn</option></select></div>
        <div class="row"><label>Scene</label><select id="uiScene">${sceneOpts}</select></div>
        <div class="row"><label>Signal</label><input id="uiSig" value="start_game" maxlength="32"></div>
        <div class="row"><button id="uiAddBtn" class="accent wide">Add Menu Button</button></div>
      </div>
    </div>`,
  );
  $("modal").classList.add("wide-modal");
  $("modal").addEventListener("close", () => $("modal").classList.remove("wide-modal"), { once: true });

  const addHudText = (name, text, anchor, color = "#ffffff", w = 220, h = 38) => {
    const [x, y] = anchorPos[anchor] || [24, 20];
    change();
    const o = FlickerCore.normalObject({
      id: uid(),
      name,
      type: "text",
      x,
      y,
      w,
      h,
      color,
      text,
      ui: true,
      anchor,
      layer: "UI",
      tags: ["hud"],
    });
    p.objects.push(o);
    sel = o.id;
    $("modal").close();
    render();
    notice(`Added HUD "${name}"`);
  };
  link("uiScore", () => addHudText("Score HUD", "Score: {score}", "top-left", "#ffd35c"));
  link("uiHealth", () => addHudText("Health HUD", "HP: {hp}/{maxHp}", "top-right", "#66e3b1"));
  link("uiTimer", () => addHudText("Timer HUD", "Time: {time}s", "bottom-left", "#c4b6ff"));
  link("uiTitle", () => addHudText("Title Banner", p.name, "center", "#ffffff", 460, 64));
  link("uiAddBtn", () => {
    const label = $("uiBtnText").value.trim() || "Button";
    const anchor = $("uiAnchor").value;
    const act = $("uiAction").value;
    const [x, y] = anchorPos[anchor] || [380, 245];
    const block =
      act === "scene"
        ? { event: "click", action: "scene", scene: $("uiScene").value }
        : act === "emit"
          ? { event: "click", action: "emit", signal: $("uiSig").value.trim() || "click" }
          : { event: "click", action: "respawn" };
    change();
    const bg = FlickerCore.normalObject({
      id: uid(),
      name: label + " Box",
      type: "rect",
      x,
      y,
      w: 200,
      h: 50,
      color: "#7856e7",
      ui: true,
      anchor,
      layer: "UI",
      tags: ["ui", "button"],
      blocks: [block],
    });
    const txt = FlickerCore.normalObject({
      id: uid(),
      name: label + " Label",
      type: "text",
      x,
      y: y + 8,
      w: 200,
      h: 34,
      color: "#ffffff",
      text: label,
      ui: true,
      anchor,
      layer: "UI",
      tags: ["ui", "button"],
      blocks: [block],
    });
    p.objects.push(bg, txt);
    sel = bg.id;
    $("modal").close();
    render();
    notice(`Added clickable UI button "${label}"`);
  });
}

// ---- Retro SFX Synthesizer (pure PCM WAV data URL) ----
function synthWavDataUrl(preset, seed = 1) {
  const rate = 22050;
  const dur =
    preset === "explosion" ? 0.42 : preset === "powerup" ? 0.35 : preset === "click" ? 0.08 : 0.22;
  const n = Math.floor(rate * dur);
  const pcm = new Int16Array(n);
  let s = (seed || 1) >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  let phase = 0;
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
    pcm[i] = Math.max(-32767, Math.min(32767, Math.round(sample * env * 22000)));
  }
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (off, txt) => {
    for (let i = 0; i < txt.length; i++) v.setUint8(off + i, txt.charCodeAt(i));
  };
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, pcm[i], true);
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return "data:audio/wav;base64," + btoa(bin);
}

function openSfx() {
  let preset = "coin",
    seed = 42,
    src = synthWavDataUrl(preset, seed);
  modal(
    "Retro SFX Synthesizer",
    `<p class="muted">Generate zero-dependency WAV sound effects and save them directly to Assets.</p>
    <div class="row"><label>Preset</label><select id="sfxPreset">
      <option value="coin">Coin / Pickup</option>
      <option value="jump">Jump</option>
      <option value="laser">Laser / Shoot</option>
      <option value="hit">Hit / Hurt</option>
      <option value="explosion">Explosion</option>
      <option value="powerup">Power-up</option>
      <option value="click">UI Click</option>
    </select></div>
    <div class="row"><label>Variation seed</label><input id="sfxSeed" type="number" value="42"><button id="sfxRand">Randomize</button></div>
    <div class="row"><label>Asset name</label><input id="sfxName" value="Coin SFX" maxlength="40"></div>
    <div class="row"><audio id="sfxAudio" controls src="${src}" style="width:100%"></audio></div>
    <div class="row"><button id="sfxPreview" class="outline">Play</button><span class="stretch"></span><button id="sfxSave" class="accent">Save to Assets</button></div>`,
  );
  const rebuild = () => {
    preset = $("sfxPreset").value;
    seed = Number($("sfxSeed").value) || 1;
    src = synthWavDataUrl(preset, seed);
    $("sfxAudio").src = src;
  };
  $("sfxPreset").onchange = () => {
    $("sfxName").value =
      $("sfxPreset").value[0].toUpperCase() + $("sfxPreset").value.slice(1) + " SFX";
    rebuild();
  };
  $("sfxSeed").onchange = rebuild;
  link("sfxRand", () => {
    $("sfxSeed").value = String(Math.floor(Math.random() * 9999) + 1);
    rebuild();
  });
  link("sfxPreview", () => {
    rebuild();
    $("sfxAudio").currentTime = 0;
    $("sfxAudio").play().catch(() => {});
  });
  link("sfxSave", () => {
    rebuild();
    const name = $("sfxName").value.trim() || "Retro SFX";
    change();
    p.assets.unshift({
      id: uid(),
      type: "audio",
      name,
      src,
      folder: "SFX",
      tags: ["sfx", preset],
    });
    cat = "Audio";
    $("modal").close();
    render();
    notice(`Saved "${name}" to Assets`);
  });
}

// Re-render once after all optional tool modules have loaded, so tool buttons enable.
if (typeof p !== "undefined" && p) render();
