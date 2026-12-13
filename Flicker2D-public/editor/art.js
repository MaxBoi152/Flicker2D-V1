function starterAssets() {
  const assets = [];
  let ctx,
    seed = 7246;
  const rand = (n) => (seed = (seed * 16807) % 2147483647) % n;
  function sprite(id, name, w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    ctx = c.getContext("2d");
    draw(w, h);
    assets.push({ id, name, type: "image", src: c.toDataURL("image/png") });
  }
  function box(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
  }
  function oval(x, y, w, h, color) {
    for (let i = -h; i <= h; i++) {
      const r = Math.round(w * Math.sqrt(1 - (i * i) / (h + 0.35) ** 2));
      box(x - r, y + i, 2 * r + 1, 1, color);
    }
  }
  function pixels(rows, palette) {
    rows.forEach((row, y) =>
      [...row].forEach((key, x) => {
        if (palette[key]) box(x, y, 1, 1, palette[key]);
      }),
    );
  }
  sprite("fox", "Ember the Fox", 26, 21, () =>
    pixels(
      [
        "..........kk........kk",
        "..........kok......kok",
        "..........kook....kook",
        "..........kopokkkkopok",
        "..kkkk....koppohhoopok",
        ".kwwwkk..koohhhhhhoooak",
        "kwwwwwok.koohhhooooooak",
        "kwwwwoookkohhooooookook",
        "kwwowooookooooowookwkok",
        "kwhoooooakooowwwwookkowkk",
        ".kohooookkaowwwwwwwwwwkk",
        ".koooookaoaawwwwwwwwwwk",
        "..kaookohhooawwwwwwwkk",
        "...kaaoohhoooaaawwwk",
        "....kkhoooooooowwwk",
        ".....koooaoooaowwwk",
        ".....kaaaawwwaawwk",
        ".....kaakkwwkaakk",
        ".....kddk.kkkddk",
        ".....kdddk..kdddk",
        ".....kkkkk..kkkkk",
      ],
      {
        k: "#38243b",
        a: "#c44826",
        d: "#6a3540",
        o: "#ff7524",
        h: "#ffb238",
        p: "#ffad88",
        w: "#fff8de",
      },
    ),
  );

  function terrain(w, h) {
    for (let x = 0; x < w; x++) {
      const edge = Math.min(x, w - x - 1),
        top = edge < 2 ? 2 - edge : 0;
      const end = edge < 5 ? h - 6 + edge : h - 1 - rand(2);
      box(x, top, 1, end - top + 1, "#512e43");
      if (edge > 0) box(x, top + 1, 1, end - top - 2, "#995034");
    }
    for (let y = 6; y < h - 3; y += 4)
      for (let x = 2 + rand(4); x < w - 5; x += 4 + rand(4)) {
        if (y > h - 8 && (x < 5 || x > w - 9)) continue;
        const c = ["#733941", "#b9673e", "#864039", "#693541"][rand(4)];
        box(x, y, 3, 2, c);
        box(x + 1, y - 1, 2, 4, c);
        if (rand(3) === 0) box(x + 1, y - 1, 2, 1, "#d9874d");
      }
    for (let x = 1; x < w - 1; x++) {
      const d = 5 + Math.round(Math.sin(x * 0.66)) + rand(2);
      box(x, 1, 1, d + 3, "#603436");
      box(x, 1, 1, d + 1, "#24543b");
      box(x, 1, 1, d - 1, "#469a33");
      box(x, 1, 1, 2 + rand(2), "#86d737");
      if (x > 1 && x < w - 2) box(x, 0, 1, 1 + rand(2), "#d2f657");
    }
    for (let x = 4; x < w - 4; x += 6 + rand(8)) {
      box(x, 2, 2, 1, "#e8fb74");
      box(x - 1, 4, 1, 2, "#71ce32");
      box(x + 1, 5, 1, 2, "#71ce32");
    }
  }
  sprite("island", "Mossy Island", 48, 18, terrain);
  sprite("coin", "Sun Coin", 12, 14, () =>
    pixels(
      [
        "....kkkk....",
        "..kkyyyykk..",
        ".kyywwwwyyk.",
        ".kywooootyk.",
        "kywoyyyyooyk",
        "kywoywwyooyk",
        "kywoywwyooyk",
        "kyyoywwyooyk",
        "ktyoywwyooyk",
        "ktyoyyyyooyk",
        ".ktyooooytk.",
        ".kttyyyyttk.",
        "..kkttttkk..",
        "....kkkk....",
      ],
      { k: "#a9501b", t: "#f2920d", o: "#e98204", y: "#ffdb20", w: "#fffdaa" },
    ),
  );
  sprite("pine", "Emerald Pine", 43, 72, () => {
    box(17, 41, 9, 31, "#503341");
    box(18, 48, 6, 24, "#8a4938");
    box(19, 52, 2, 18, "#bf7042");
    for (let i = 3; i >= 0; i--) {
      const y = i * 11,
        h = 20 + i * 2,
        w = 9 + i * 4;
      for (let dx = -w; dx <= w; dx++) {
        const a = Math.abs(dx) / w,
          t = y + Math.floor(a * (h - 6));
        const b =
          y + h - Math.floor(a * 5) + Math.round(1.4 * Math.cos(dx * 1.2));
        box(21 + dx, t, 1, b - t + 1, "#11525a");
        box(21 + dx, t + 1, 1, Math.max(1, b - t - 3), "#117767");
        if (dx < w * 0.53)
          box(21 + dx, t + 1, 1, Math.max(1, b - t - 6 + rand(3)), "#1b9c69");
        if (dx < 1)
          box(21 + dx, t + 1, 1, 1 + rand(4), i ? "#53c96a" : "#8ade5a");
      }
    }
  });
  sprite("mushroom", "Rosecap", 16, 16, () => {
    oval(7, 11, 4, 4, "#793950");
    box(5, 10, 6, 5, "#ffc58f");
    box(6, 11, 3, 4, "#fff1c4");
    oval(7, 5, 7, 5, "#882654");
    box(0, 6, 15, 4, "#882654");
    oval(7, 5, 6, 4, "#ed365f");
    box(1, 6, 13, 3, "#ed365f");
    oval(6, 4, 4, 2, "#ff7891");
    box(4, 3, 3, 3, "#fff6ce");
    box(10, 5, 2, 2, "#fff6ce");
    box(2, 7, 2, 1, "#fff6ce");
    box(4, 10, 8, 2, "#de836d");
    box(5, 12, 6, 2, "#ffdea2");
    box(6, 12, 3, 3, "#fff1c4");
  });
  sprite("cloud", "Puff Cloud", 54, 21, () => {
    for (const [off, c] of [
      [3, "#a4e1ff"],
      [1, "#d9f6ff"],
      [0, "#fffef3"],
    ]) {
      oval(26, 15 + off, 26, 2, c);
      oval(12, 12 + off, 8, 5, c);
      oval(23, 9 + off, 10, 9, c);
      oval(34, 11 + off, 8, 6, c);
      oval(43, 14 + off, 6, 3, c);
    }
  });
  sprite("crate", "Oak Crate", 20, 20, () => {
    box(0, 0, 20, 20, "#592e32");
    box(1, 1, 18, 18, "#d68037");
    box(3, 3, 14, 14, "#713331");
    for (let x = 4; x < 16; x += 4) box(x, 4, 3, 12, "#ad522b");
    for (let i = 3; i < 16; i++) {
      box(i, i, 2, 3, "#ffb44e");
      box(i, 17 - i, 2, 3, "#ffb44e");
    }
    box(1, 1, 18, 1, "#ffdb78");
    box(1, 17, 18, 1, "#ffbe53");
    for (let x of [2, 17]) for (let y of [2, 17]) box(x, y, 1, 1, "#653339");
  });
  sprite("flowers", "Meadow Flowers", 24, 9, () => {
    for (let x = 1; x < 23; x += 2) {
      const h = 2 + rand(4);
      box(x, 9 - h, 1, h, "#429737");
      box(x - 1, 8 - h, 1, 2, "#91d73c");
    }
    for (const [x, y, c] of [
      [6, 3, "#fffdea"],
      [17, 2, "#ffe14d"],
      [12, 6, "#ffabb6"],
    ]) {
      box(x, y, 1, 9 - y, "#429737");
      box(x - 2, y, 5, 1, c);
      box(x, y - 2, 1, 5, c);
      box(x, y, 1, 1, "#ff922d");
    }
  });
  sprite("ground", "Forest Floor", 320, 30, terrain);
  sprite("valley", "Daybreak Valley", 320, 180, (w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 124);
    sky.addColorStop(0, "#49aff5");
    sky.addColorStop(0.64, "#90e1ff");
    sky.addColorStop(1, "#fff2c6");
    box(0, 0, w, h, sky);
    for (const [r, c] of [
      [25, "#fff9ad22"],
      [20, "#fff9ad44"],
      [15, "#fff7a7"],
      [13, "#fffdd6"],
    ])
      oval(229, 32, r, r, c);
    for (let i = 0; i < 32; i++)
      box(rand(w), 12 + rand(68), 4 + rand(22), 1, "#ffffff49");
    for (const [cx, peak, r] of [
      [22, 54, 74],
      [142, 63, 80],
      [264, 49, 90],
      [87, 44, 84],
      [197, 74, 66],
      [309, 65, 62],
    ]) {
      for (let i = -r; i <= r; i++) {
        const x = cx + i,
          y = Math.floor(
            peak + Math.abs(i) * 0.88 + Math.sin(i * 0.32) * 2 + rand(2),
          );
        const lit = i < Math.sin(y * 0.22) * 4;
        box(x, y, 1, h - y, lit ? "#88c6ec" : "#68acde");
        const snow = Math.floor(
          peak +
            18 +
            4 * Math.sin(i * 0.45) +
            3 * Math.cos(i * 0.81) -
            y * 0.06,
        );
        if (y < snow) box(x, y, 1, snow - y, lit ? "#fffef0" : "#c2e8fc");
      }
    }
    for (let j = 0; j < 3; j++) {
      const col = ["#68b8cf", "#409db4", "#247f91"][j];
      for (let x = 0; x < w; x++) {
        const y = Math.round(
          110 +
            j * 18 +
            9 * Math.sin(x * 0.042 + j * 4) +
            5 * Math.cos(x * 0.073),
        );
        box(x, y, 1, h - y, col);
        if (x % 4 === 0) {
          const ht = 6 + rand(9 + j * 5);
          for (let k = 0; k < ht; k++) {
            const d = Math.floor(k * 0.25);
            box(x - d, y - ht + k, 2 * d + 1, 2, col);
          }
        }
      }
    }
    for (let x = 0; x < w; x += 6) {
      const y = 146 + rand(8);
      oval(x, y, 10, 9, "#136c62");
      oval(x, y - 3, 9, 8, "#249864");
      oval(x - 2, y - 6, 6, 5, "#54ba55");
    }
  });
  return assets;
}

function sampleProject() {
  const assets = starterAssets(),
    objects = [];
  function add(asset, x, y, w, h, blocks = [], locked = false) {
    const id = "forest-" + objects.length,
      name = assets.find((a) => a.id === asset).name;
    objects.push({
      id,
      name,
      type: "image",
      x,
      y,
      w,
      h,
      angle: 0,
      color: "#ffffff",
      text: "",
      asset,
      font: "",
      hidden: false,
      locked,
      blocks,
    });
    return id;
  }
  add("valley", 0, 0, 960, 540, [], true);
  add("cloud", 24, 63, 162, 63);
  add("cloud", 382, 39, 108, 42);
  add("cloud", 738, 96, 162, 63);
  for (const [x, s] of [
    [3, 4],
    [135, 2],
    [771, 2],
    [831, 3],
  ])
    add("pine", x, 450 - 72 * s, 43 * s, 72 * s);
  const solid = () => [{ event: "tick", action: "solid" }];
  add("ground", 0, 450, 960, 90, solid());
  for (const x of [15, 174, 330, 531, 687, 870]) add("flowers", x, 426, 72, 27);
  for (const x of [60, 390, 810]) add("mushroom", x, 402, 48, 48);
  for (const [x, y] of [
    [243, 354],
    [459, 258],
    [675, 354],
  ]) {
    add("island", x, y, 144, 54, solid());
    add("flowers", x + 6, y - 16, 48, 18);
  }
  add("crate", 594, 390, 60, 60, solid());
  const foxId = add("fox", 114, 387, 78, 63, [
    { event: "tick", action: "controls", value: 250 },
    { event: "tick", action: "gravity", value: 1000 },
    { event: "press", key: "Space", action: "jump", value: 520 },
  ]);
  for (const [x, y] of [
    [282, 291],
    [333, 291],
    [456, 198],
    [513, 174],
    [570, 198],
    [702, 291],
    [753, 291],
  ]) {
    add("coin", x, y, 36, 42, [
      { event: "touch", target: foxId, action: "score", value: 1 },
      { event: "touch", target: foxId, action: "hide" },
    ]);
  }
  objects.push(
    objects.splice(
      objects.findIndex((o) => o.id === foxId),
      1,
    )[0],
  );
  return { version: 1, name: "Forest Run", bg: "#70ccff", assets, objects };
}
