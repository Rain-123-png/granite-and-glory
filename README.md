# Granite & Glory — Championship Curling

![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)
![rank](https://make.fun/badge/best-curling-game-20261228-2125/Rain-123-png/granite-and-glory/rank.svg)
![reward](https://make.fun/badge/best-curling-game-20261228-2125/Rain-123-png/granite-and-glory/reward.svg)

Built for the [make.fun best curling game bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

Four ends against the Gold skip in a floodlit arena: aim with the mouse,
set the curl with A/D, hold and release for weight, then sweep your stone
home. Real curling rules — hammer, free guard zone, guards, freezes,
takeouts and peels — with an AI skip that reads the house and calls its
shots, three difficulties, cinematic cameras, and synthesized arena audio.

## Play

Serve `game/` with any static HTTP server and open `index.html`:

```sh
npx serve game
```

No build step, no network requests: Three.js is vendored under
`game/vendor/`, and every texture and sound is generated in code.

## Layout

- `game/src/main.js` — match state machine, cameras, cards, screenshot poses
- `game/src/physics.js` — friction, curl, collisions, aim/AI simulation
- `game/src/ai.js` — the opposing skip's shot selection
- `game/src/arena.js` — ice, house, boards, crowd, scoreboard, lights
- `game/src/stones.js` — stone meshes, sweepers, brush trail, trajectory
- `game/src/hud.js` — broadcast scoreboard, tracker, meters, callouts
- `game/src/input.js` — mouse/keyboard controls
- `game/src/audio.js` — synthesized rumble, clack, sweeping, crowd
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes the dossier)
