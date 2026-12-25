# Matchnight

Rush (5v5) football in the browser: a parody match, FC Barsaloona v Real Madridge. Teams and players are fictional, and players are shown by number only. One self-contained `index.html`, canvas 2D plus a WebGL2 pass for the pitch, no libraries.

Rush rules: a 63.7 x 46.6 m pitch with full-size goals, one seven-minute period, a ball launcher and a race to start the match, offside only past the dotted lines, blue cards (a minute in the sin bin, shortened when you concede), added time, buzzer beaters, and for level games two one-minute halves of extra time and then a golden goal (no clock, next goal wins). The end screen maps every shot, both where it was struck from and where it went at the goal. There is also a penalties-only mode. Conditions: night, day and rain (the ball skids). Commentary on or off.

Mechanics: players carry momentum (limited grip, braking and acceleration). The ball is only moved by a foot that can reach it, in time with the stride. Tackles are won by the foot reaching the ball, not by chance. Every outfield player runs his own decision loop.

Graphics: the pitch is lit per pixel on the GPU. Procedural noise builds the grass normal and roughness maps, floodlights or the sun light it with GGX specular (the pitch turns wet and reflective in the rain), ambient occlusion darkens the grass under players, boards and goals, and every limb casts a soft shadow from each light (four at night, one by day). Players get subsurface-scattering style shading on skin. Without WebGL2 the game falls back to the flat 2D pitch, and the ground's resolution drops automatically if frames run slow. Add `?gx=0` to the URL to force the flat pitch.

Play it at https://ashwin.top/football-game/

## Controls

Keyboard

- WASD: move
- Arrow keys: Down = A (pass), Right = B (shoot), Left = X (lofted pass / cross), Up = Y (through ball)
- Left Shift: sprint (RT)
- Right Shift: shield / jockey (LT)
- Space or E: LB (switch player when defending, call a run, modifier for chips and lofted through balls)
- One-two: press pass again while your pass is travelling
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
node test/feel.mjs      # dribbling, turning, passing, tackling and one-twos, measured as a human player
node test/rush.mjs 4 420 2  # AI v AI matches: count, length in seconds, difficulty 0-3
node test/rules.mjs     # set pieces, sin bin, buzzer beater, full time
node test/save.mjs 4 1  # save rate and how often teams play back to their keeper
node test/gkrate.mjs 1  # 3000 on-target shots at a keeper
node test/shootout.mjs  # shoot-outs finish under the five-then-sudden-death rule
```
