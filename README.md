# Matchnight

Eleven-a-side football in the browser: FC Barcelona v Real Madrid. One self-contained `index.html`, canvas 2D plus a WebGL2 pass for the pitch, no libraries.

Modes: full matches (drawn games go to a penalty shoot-out) and a penalties-only mode. Conditions: night, day and rain (the ball skids). Commentary on or off.

Graphics: the pitch is lit per pixel on the GPU. Procedural noise builds the grass normal and roughness maps, floodlights or the sun light it with GGX specular (the pitch turns wet and reflective in the rain), ambient occlusion darkens the grass under players, boards and goals, and every limb casts a soft shadow from each light (four at night, one by day). Players get subsurface-scattering style shading on skin. Without WebGL2 the game falls back to the flat 2D pitch, and the ground's resolution drops automatically if frames run slow. Add `?gx=0` to the URL to force the flat pitch.

Play it at https://ashwin.top/football-game/

## Controls

Keyboard

- WASD: move
- Arrow keys: Down = A (pass), Right = B (shoot), Left = X (lofted pass / cross), Up = Y (through ball)
- Left Shift: sprint (RT)
- Right Shift: shield / jockey (LT)
- Space or E: LB (switch player when defending, call a run, modifier for chips and lofted through balls)
- C: RB (finesse modifier, teammate press)
- Esc: pause

Gamepad: EA FC default layout. Phone: joystick on the left (push to the rim to sprint), Shoot, Pass and Through on the right, tap the pitch for a lofted pass.

## Project layout

- `src/core.js`, `src/core2.js`, `src/core3.js`, `src/core4.js`: match simulation at a fixed 240 Hz (ball physics, movement, dribbling, passing, shooting, tackles, keepers, AI, rules). No DOM, so it also runs in Node.
- `src/rig.js`: skeleton animation (gait cycle, keyed actions, two-bone IK).
- `src/render.js`: camera, stadium, pitch, players, effects, replays.
- `src/gfx.js`: the WebGL2 ground pass (noise maps, lighting, ambient occlusion, soft shadows) and the skin and kit shading on players.
- `src/comms.js`: commentary lines.
- `src/ui.js`: input, HUD, menus, match flow and the main loop.
- `src/core4.js` also holds penalty shoot-outs and the match conditions.
- `src/head.html`: page markup and styles.
- `build.sh`: concatenates everything into `index.html`.

Teams and player ratings live in `CONFIG` at the top of `src/core.js`.

## Build and test

```sh
./build.sh
node test/dribble.mjs   # the dribbler never loses the ball by turning or stopping
node test/pass.mjs      # 15 m and 25 m passes reach the intended teammate
node test/keeper.mjs    # weak central shots saved, powerful corners beat the keeper
node test/timed.mjs     # timed finishing changes accuracy
node test/match.mjs 2 300   # a full AI v AI match, difficulty 0-3, half length in seconds
node test/shootout.mjs  # shoot-outs finish under the five-then-sudden-death rule
```
