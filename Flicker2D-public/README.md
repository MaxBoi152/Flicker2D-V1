# Flicker2D Studio

Build a small 2D game from a blank scene. Place sprites, draw shapes, connect behavior blocks and play without writing code. This repository includes **two distinct workflows**: a local browser-based visual creator and a native Rust arcade library and CLI. They do not convert projects between each other.

## Start here

1. Extract the **entire** ZIP. Keep `editor/` and `mcp/` with the other files.
2. On Windows, double-click `FlickerLauncher.exe` in the Windows ZIP, or `Start Here.bat` in the [source package](https://github.com/MaxBoi152/flicker2d). Choose **New Project**. It opens an empty canvas in your default browser. The launcher needs .NET Framework 4.8; the editor does not.
3. On any desktop with a current browser you can skip the launcher: double-click **`editor/new.html`**. No Rust, account, server or internet connection is needed for the visual editor.

**Open Editor** (`editor/index.html`) shows **Forest Run**, a fully editable platform example. Select Play, use A/D or the arrow keys to move and Space to jump. Collect the seven coins. Press Esc or Stop to return to editing. The Windows **Play demo** button separately runs the native brick-breaking game.

## Make your first game

1. From the project name menu choose **New Project** → **Create blank project**. Rename it in the project menu or Scene settings. New scenes contain no objects, only a shelf of optional art.
2. Click a sprite in **Assets** or drag one onto the scene. Drag to move, use a corner to resize. Select the fox and choose **Blocks → Add block → Arrow controls**.
3. Add **Gravity** and **Jump** to the fox. Leave the defaults: continuous gravity and Space to jump. Switch back to **Scene**.
4. Draw a rectangle under the fox. Give the rectangle the **Solid platform** block. Add a coin and set **Change score** to **When touching** → your fox, value 1. Add **Hide** with the same trigger after the score block.
5. Press **Play**. The editor runs a copy of the scene, so Stop restores the starting positions. **Save** before closing the browser.

### Scene tools

- **Hierarchy:** search, select, lock against canvas dragging, or hide an object. Select the scene title or empty space to change the background.
- **Toolbar:** select/move, draw rectangles and ellipses, place text, toggle 16-pixel grid snapping, zoom or fit. The `+` beside Hierarchy adds centered objects.
- **Inspector:** edit name, position, size, rotation, color, sprite, font, layer order and behaviors. Origin is top left. The stage is 960 × 540 pixels.
- **Shortcuts:** Ctrl/Cmd+S saves, Ctrl/Cmd+D duplicates, Ctrl/Cmd+Z/Y undo/redo, Delete removes an unlocked object. The editor keeps up to 45 undo snapshots in memory. Deleting an object also removes blocks that target it.

### Visual blocks

Choose an object, open **Blocks**, then add event/action pairs. Use the dropdowns and number fields to customize them. Drag a pair to change execution order. Each pair is an independent rule, not a full Scratch program or `.sb3` importer.

| Trigger | When it runs |
| --- | --- |
| Game starts / Every tick | Once at launch / up to 120 simulation ticks per second |
| Key pressed / While key held | On the first press / continuously until release |
| Clicked / Touching | Tap or click the object / first overlap with the selected target, again after separating |

Actions include moving X/Y, rotation, platformer and top-down controls, patrol, gravity, jumping, one-way solid platforms, bounce, score, health (damage/heal), screen shake, particle bursts, show/hide, sound, scene switching, signals, checkpoints, respawn, win and game over. Motion values use pixels or degrees per second for continuous triggers, otherwise per event. Use Gravity with Jump and Bounce. Score increments each time its trigger fires. Press R after a win or loss to restart. Collision checks use unrotated rectangular bounds, not per-pixel physics.

### Studio tools (Tools menu)

- **Multi-Scene, Camera, Weather & Music:** manage multiple scenes, camera follow/zoom/bounds, scene music, ambient darkness, and weather (`rain`, `snow`, `fireflies`).
- **Pixel Art Studio & Sprite Slicer:** draw 16×16 to 32×32 sprites with layers, mirror, fill, transforms, procedural textures, and sheet slicing.
- **Tilemap Editor:** paint multiple locked 960×540 tile layers with solid collision and deterministic procedural generation (`grass`, `dungeon`, `cave`).
- **Animation Timeline:** multi-frame interpolated animations (sprite, offset, angle, scale, opacity, color) with onion skinning and presets.
- **Effects & Retro SFX Synth:** tune particle emitters, radial glow, audio volume/pitch, and synthesize zero-dependency WAV sound effects (`coin`, `jump`, `laser`, `hit`, `explosion`, `powerup`, `click`).
- **UI & HUD Designer:** place camera-independent HUD text (`{score}`, `{hp}`, `{maxHp}`, `{time}`, `{scene}`) and clickable menu buttons.
- **Batch Editing, Prefabs, Audit & Test/Debug:** bulk-edit objects, save/place prefabs, audit broken references before HTML export, and step/pause/inspect live gameplay with hitbox visualization.
- **MCP Server (`mcp/server.mjs`):** 28 tools sharing `editor/project.js`, including deterministic `run_game` playtesting, `generate_sprite`, `generate_sfx`, `add_ui_element`, batch updates, and `rollback_backup`. See `mcp/README.md`.
- **Native Rust (`src/world.rs`):** modular deterministic `Rng`, `Camera2D`, `TileGrid` (collision + BFS pathfinding), `Health`, `Timer`, and `smoothstep` embedded automatically in generated Rust games.

### Import files

Use **Import** or drop files into the editor. Only import assets you have permission to use.

| Purpose | Formats | How to use |
| --- | --- | --- |
| Sprites and backgrounds | PNG, JPEG/JPG, WebP, BMP, GIF, SVG | Click or drag onto the stage. GIF is a still image. Use self-contained SVGs. |
| Sounds and music | WAV, MP3, OGG, M4A, FLAC | Click to preview, then choose **Play sound** in Blocks. Codecs depend on the browser; audio may require a click first. |
| Fonts | TTF, OTF, WOFF, WOFF2 | Choose a text object and click the font, or choose it from Inspector. |
| Text | TXT | Inserts the first 500 characters as a single-line text object. |
| Editable project | `.flicker`, compatible version 1 JSON | Opens a whole scene, not an arbitrary JSON document. |

### Save, reopen and share

- **Save** downloads an editable `.flicker` file including assets and rules. There is no cloud sync or automatic disk save. Check your Downloads folder; repeat saves may create numbered copies. Reopen from the project name menu → **Open .flicker project**.
- **Export** downloads a standalone HTML game using the same JavaScript canvas player as Play. Open it in a modern browser, or share the HTML with others. It includes your asset library, even unused imports, so remove private or unneeded files first. Keep the `.flicker` file for editing.
- Visual projects do **not** generate Rust source, native EXEs or desktop shortcuts. The native tools below are for separate code projects.

## Use a local AI assistant through MCP

The included [MCP setup guide](mcp/README.md) covers Node.js 20+, configuration examples and tool arguments. Point your client's stdio integration at `node`, with the absolute paths to `mcp/server.mjs` and one saved `.flicker` file as arguments. Inspect, add, update or remove objects, set blocks and change the background. The server backs up the project before each write. No API key or external service is needed by the server itself. Your AI client may transmit project details to its provider.

This is **file-based**, not live remote control. Save, close the project, review AI edits and reopen the edited file. Do not edit the same copy concurrently. Never commit private games, assets or backups to a public repository.

## Advanced: native Rust engine

The launcher's lower section creates separate code projects in Documents → Flicker2D, starting from the brick-breaking demo. Choose a saved project to run it or build its Windows shortcut. This section needs [Rust](https://rustup.rs/) with Cargo, the C++ desktop build tools and a Windows SDK on Windows. The prebuilt native demo runs without Rust. Build only code you trust.

After a successful push, signed-in GitHub users can download **Flicker2D-Windows-x64** under the [workflow artifacts](https://github.com/MaxBoi152/flicker2d/actions/workflows/check.yml). The owner can also attach that ZIP to a public GitHub Release. Windows binaries are unsigned.

### Native build from a folder

Double-click `build.bat` in the source folder to build a demo shortcut, or in a generated game to build its own shortcut. The equivalent command is `.\build.bat`. This uses Rust, Windows PowerShell and the Windows Script Host shortcut component.

| Where you run the command | Release executable | Desktop shortcut |
| --- | --- | --- |
| Engine repository | `target\release\flicker2d.exe` | **Flicker2D Demo** runs the CLI with `demo` |
| Generated `my-game` folder | `target\release\my-game.exe` | **my-game** opens your game directly |

The shortcut points to the executable, not a copy. Keep the folder in place. Rebuild after edits with the same command, closing the game first. If you move the folder or an unrelated shortcut already uses that name, rename or remove the old shortcut yourself before rebuilding. If shortcut creation fails after the build, the executable remains available. To uninstall the shortcut, delete the `.lnk` from your desktop.

### Install the Rust CLI

With stable [Rust and Cargo](https://rustup.rs/), a native linker and Git installed, run:

```sh
cargo install --git https://github.com/MaxBoi152/flicker2d.git --locked
```

From a downloaded source folder instead: `cargo install --path . --locked`. Cargo's bin directory must be on PATH. The demo requires a desktop with OpenGL (Linux: X11 or XWayland). No display is needed for the benchmark or unit tests.

### Play or make a native game

```sh
flicker2d demo
```

Space serves the ball. A/D or the arrow keys move the paddle. R resets, Esc quits. Clearing the field or missing the ball resets the round.

```sh
flicker2d new my-game
cd my-game
cargo run --release
```

**Windows:** To create a desktop shortcut for your own game, use `.\build.bat` instead of `cargo run --release` inside `my-game`. Each new project gets its own batch file. Older projects without that file can still use `cargo run --release`; the repository batch file is specific to the demo.

Change `src/demo.rs` in your new game. Each project contains a snapshot of the engine and its license; no path back to the CLI or GitHub is needed. Cargo downloads the backend on first build. Reinstalling the CLI does not modify existing games.

For a minimal game, replace the generated `src/main.rs` with:

```rust
pub mod engine;
use engine::*;

struct Slider(f32);
impl Game for Slider {
    fn update(&mut self, keys: &Input, dt: f32) {
        if keys.down(Key::Right) { self.0 += 180.0 * dt; }
        if keys.down(Key::Left)  { self.0 -= 180.0 * dt; }
        self.0 = self.0.clamp(0.0, WIDTH - 24.0);
    }
    fn draw(&self, canvas: &mut Canvas) {
        canvas.rect(Rect::new(self.0, 168.0, 24.0, 24.0), 0x53fae1);
    }
}
fn main() { run("Slider", Slider(308.0)); }
```

### Native performance and scope

[miniquad](https://github.com/not-fl3/miniquad) provides the graphics and platform backend.

- 640×360 logical pixels, top-left origin. The native API renders opaque RGB rectangles; the visual editor uses a separate canvas renderer.
- Fixed 120 Hz simulation, independent of refresh rate. Long stalls discard excess elapsed time after eight ticks to avoid runaway catch-up. `pressed` lasts one simulation tick; `down` tracks held keys.
- Off-screen rectangles are culled. Vertex storage is reused, and the GPU index buffer is built once. Up to 4,096 rectangles per draw call. Release builds use thin LTO and one codegen unit.
- `flicker2d bench` measures CPU geometry generation only, not FPS. `cargo test --locked` runs headless tests.

## Checks and license

GitHub Actions checks builds and tests on Linux, macOS and Windows. It also checks installation from Git on Linux and verifies shortcut targets on Windows. See the Actions tab for results.

MIT licensed. Keep the license notice with redistributed engine code.
