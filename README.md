# best-survival-game-20261130-2200

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/zhfz-ai/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/zhfz-ai/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

EMBERFALL — survive five nights on the Ashen Isle. A complete 2D survival game: gather wood, stone, fiber and berries, craft campfires, torches, tools, walls and shelter, cook your meat, and hold the fire against the wolf packs that come with the dark. Day and night, hunger and health, weather and ash — all in plain static files under `game/`, no libraries, no network.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or hand the entry in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it plays

- **Gather** — hold `E` beside a pine, a rock, a berry bush or a grass tuft.
- **Craft** — `C` opens the crafting panel (or press `1`–`8`): campfire, torch, stone axe, ash spear, palisade wall, lean-to shelter, bandage, cooked meat.
- **Survive** — hunger drains; eat berries or cook meat at a lit fire. Wolves hunt at night and fear the firelight. Rest by the fire or under a shelter to heal.
- **Win** — see all five dawns. Each night brings a bigger pack, and from night three an alpha leads it.

## Controls

| Key | Action |
|-----|--------|
| WASD / Arrows | Move |
| Shift | Sprint (drains stamina) |
| Mouse | Aim |
| Click / Space | Attack |
| E (hold) | Gather |
| Q | Eat the best food on hand |
| C or 1–8 | Craft |
| P / Esc | Pause |
| M | Mute |

---

<sub>Entered on [make.fun](https://make.fun/?ref=ygzr8d2m&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
