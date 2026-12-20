# Dawnpost — Terrace Coast Mail Flight

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/aldisahreva28-tech/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/aldisahreva28-tech/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Fly the DP-9 mail plane along a terraced coast at first light: thread the
brass rings over the rice terraces, drop the mail sack over the village,
watch your fuel and hull, and grease the landing on Runway 09 before dark.

Four sorties with different goals — a dawn mail run, a coast rescue, a low
terrace slalom, and a dusk landing in a crosswind on thin fuel. Throttle and
turn discipline matter: controls answer at every speed, stalls mush the nose
down, flaps and gear trade drag for lift and a safe touchdown, and every
sortie is scored on objectives, time against par, fuel and hull remaining,
and landing quality, with a grade stamp at the debrief.

The whole scene is drawn in code on a 2.5D canvas — dawn-to-dusk sky, sea
glitter, terraced fields, villages, a lighthouse, fishing boats — with a
chase view and a cockpit view, lit instruments, airspeed/altitude tapes,
compass tape, mission panel and a coast minimap. Sound is synthesised with
WebAudio (engine, wind, ring chimes) and starts on the first key press.

## How to run

Serve the `game/` folder with any static HTTP server and open it in desktop
Chrome, for example:

```sh
node serve.ts
# then open http://localhost:8080
```

No build step and no network requests: `game/index.html` plus the ES modules
in `game/src/` (`world`, `render`, `aircraft`, `hud`, `missions`, `audio`,
`main`) are the whole game.

Staged scenes used for the screenshots: `?shot=dawn`, `?shot=coast`,
`?shot=terrace`, `?shot=dusk`.

## Controls

- **← → / A D** bank and turn · **↑ ↓** climb / dive · **mouse** steer
- **W / S** throttle up / down · **Shift** boost (drinks fuel)
- **F** flaps · **G** landing gear · **Space** drop the mail
- **C** chase / cockpit camera · **P** pause · **M** mute
- **Enter** choose / take off / next sortie · **R** refly · **Esc** title

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
