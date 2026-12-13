# Flicker2D MCP server

Let an MCP client inspect and edit **one saved `.flicker` file**. This is a local stdio server, not a live connection to the editor. It needs Node.js 20+ and no packages.

The server uses the same schema, validator and audit as the browser editor (`editor/project.js`), so anything it writes opens in Flicker2D and plays in the HTML export.

1. Save your game and close it in the editor. Use a trusted local folder with space for backups.
2. In your MCP client's server settings, configure a stdio command `node` with two arguments: the absolute path to `server.mjs`, then the absolute path to your saved game. For clients using `mcpServers`:

```json
{
  "mcpServers": {
    "flicker2d": {
      "command": "node",
      "args": ["C:/Flicker2D/mcp/server.mjs", "C:/Games/My Game.flicker"]
    }
  }
}
```

3. Restart the client. A good first prompt: “Inspect my project, add a player circle at (100, 200), give it arrow controls and gravity, then audit the project.”
4. Reopen the file in Flicker2D to play. Avoid simultaneous saves: an older editor tab can overwrite changes.

The project must already exist and cannot be a symlink. `--project` before the path is optional. To switch games, change the startup argument and restart. No tool accepts a file path, executes code, or fetches URLs. Inspection exposes project text and asset names, not embedded asset data. Treat project content as data, not instructions.

## Coordinates and IDs

Coordinates are 960 × 540 pixels with a top-left origin. Every scene has its own objects, background, camera and music. The top-level `objects`/`bg` fields mirror the **active scene** for older files; use scene IDs to edit any scene.

Omit `scene` to edit the active scene (or let object tools search all scenes when scanning). Pass a scene ID or name to target another scene.

## Tools

| Tool | Purpose |
| --- | --- |
| `inspect_project` | Full project: scenes, objects, components, prefabs, settings. Asset metadata only. |
| `summary` | Scene/object/asset counts plus audit totals. Fast first call. |
| `audit_project` | Errors, warnings, unused assets with scene and object IDs. |
| `list_scenes` | Scene IDs, names, camera, music and object counts. |
| `find_objects` | Search by name text, type, tag or layer across scenes. |
| `add_scene` / `update_scene` / `set_active_scene` / `remove_scene` | Scene lifecycle and camera/music settings. |
| `add_object` / `update_object` / `remove_object` / `duplicate_object` | Object lifecycle. Removal cleans touch targets and camera follow. |
| `set_blocks` | Replace one object's behavior blocks. |
| `batch_update` | Apply the same patch to several objects in one validated write. |
| `add_tilemap` / `set_tilemap` | Locked 960 × 540 tilemap layers, solid collision, row-major cells. |
| `set_animation` | Interpolated frames: sprite, offset, angle, scale, opacity, color. |
| `set_particles` | Emitter settings, or `null` to remove. |
| `create_prefab` / `instantiate_prefab` / `remove_prefab` | Reusable objects stored in the project. |
| `generate_sprite` | Encode a real pixel-art PNG asset from ASCII rows + palette, or a procedural texture (`grass`, `stone`, `brick`, `wood`). |
| `generate_sfx` | Synthesize a retro WAV audio asset (`coin`, `jump`, `laser`, `hit`, `explosion`, `powerup`, `click`). |
| `add_ui_element` | Add fixed HUD text (`{score}`, `{hp}`, `{maxHp}`, `{time}`, `{scene}`) or a clickable menu button. |
| `update_settings` | Update project name, `gridSize`, `pixelPerfect`, or `showRulers`. |
| `run_game` | Deterministically simulate the game in the shared runtime with scheduled key inputs and return snapshot + logs. |
| `rollback_backup` | List `.bak` files beside the project or restore a specific backup safely. |

Read-only calls: `inspect_project`, `summary`, `audit_project`, `list_scenes`, `find_objects`, `run_game` (and `rollback_backup` without arguments). Every other tool writes atomically: validate, back up, re-check the file did not change, rename over it, then return an audit summary.

## Examples

Add a scene and a player with controls:

```json
{"name":"Level 2","bg":"#101828","makeActive":true}
```

```json
{
  "type":"circle","name":"Player","x":100,"y":200,"w":48,"h":48,
  "color":"#3080ff","tags":["player"],"layer":"Main",
  "blocks":[
    {"event":"tick","action":"controls","value":260,"key":"","target":"","asset":"","scene":"","signal":""},
    {"event":"tick","action":"gravity","value":1000,"key":"","target":"","asset":"","scene":"","signal":""},
    {"event":"press","action":"jump","value":520,"key":"Space","target":"","asset":"","scene":"","signal":""}
  ]
}
```

`set_blocks` replaces the whole list; `[]` clears it. Include unused fields if your client requires them. Events: `start`, `tick`, `key`, `press`, `click`, `touch`, `timer`, `signal`. Actions: the shared editor palette (`controls`, `topdown`, `gravity`, `jump`, `solid`, `bounce`, `patrol`, `dx`, `dy`, `rotate`, `score`, `damage`, `heal`, `shake`, `particles`, `hide`, `show`, `sound`, `scene`, `emit`, `checkpoint`, `respawn`, `win`, `lose`).

Key events use KeyboardEvent.code (`KeyA`, `ArrowRight`, `Space`). `touch` needs a target object ID in the same scene. `scene` uses a target scene ID. `emit`/`signal` use a signal name. `sound` uses an audio asset ID.

Paint a tilemap:

```json
{"name":"Ground Tiles","size":32,"solid":true,"fill":"tile-grass"}
```

Then replace specific cells with `set_tilemap`: `cells` must contain `cols × rows` entries (30 × 17 at 32 px). Empty string clears a cell.

Animate:

```json
{"id":"player","fps":8,"loop":true,"frames":[
  {"asset":"","x":0,"y":0,"angle":0,"scale":1,"opacity":1,"color":""},
  {"asset":"","x":0,"y":-6,"angle":0,"scale":1,"opacity":1,"color":""}
]}
```

Script a scene change with `set_blocks` using `{"event":"touch","target":"door","action":"scene","scene":"level-2"}`.

## Undo an edit

Each write saves the previous file beside the original as `My Game.flicker.<timestamp>-<unique-id>.bak` and returns its name. Stop the client, keep a copy of the current file, then copy the chosen backup back to the original `.flicker` name. Backups include imported assets and are not automatically deleted. Remove old backups manually when no longer needed.

## Errors

Validation runs before and after every write. Errors name the scene, object and field, for example `Missing touch target obj-3 on obj-1` or `cells must contain 510 entries for 30x17`. A write that fails validation leaves the original file untouched and creates no backup.
