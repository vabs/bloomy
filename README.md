# Bloomy

**Play it: https://vabs.github.io/bloomy/**

A browser farming game made with three.js. Plant, water, harvest and sell flowers, protect them from the weather, calm five frightened garden guardians, and fly your Sunroom from the Meadow through the Desert, the Swamp and the Volcano to the Sky Garden.

## Run it

```bash
npm install
npm run dev
```

`npm run build` makes a production build in `dist`, and `npm test` checks the rules and the balance.

## Test it

While `npm run dev` is running, press **Test menu** (or the key left of `1`) to fight any boss with the whole shop bought, start any level, get endless coins, trigger events or speed up time. It plays in its own save, so your real farm is never touched, and it is left out of the published game.

## Host it

Every push to `main` builds the game and publishes it to GitHub Pages.

The game is static files. Run `npm run build` and upload everything inside `dist` to any web host, over https. It works at the top of a domain or in a subfolder.

Farms are saved in each player's browser. Settings has buttons to save a farm to a file and load it again on another device.

## Controls

- Press a plot to do whatever it needs; hold and drag to work across several.
- `Q` `W` `E` `R` choose a seed (`T` for the special plant in a boss fight), `S` sells, `J` changes the Gardener's job, `1`, `2` and `3` use your powers.
- `X` catches a golden visitor, `B` switches between shop and basket, `Esc` pauses.
- Arrow keys and `Enter` play without a mouse.

## Where things are

- `src/config.js`: every number that shapes play
- `src/sim.js`: the rules, with no drawing or sound; `src/bosses.js` holds the last three bosses
- `src/world.js`, `src/sound.js`, `src/ui.js`, `src/jar.js`: picture, sound and interface
- `sounds.html`: a sound board for hearing every effect, at `/sounds.html` while `npm run dev` is running
- `assets/candidates`: art sheets in five styles; the game uses `d-pixel-art`
- `tools/pack_art.py`: cuts the sheets into the game's atlas and draws placeholders for missing art (`npm run art`, needs Python with Pillow, NumPy and SciPy)
