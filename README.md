# Tungsten-Glow Capstan

A single-screen HTML5 Canvas platformer and hauling game set in a futuristic vacuum-tube laboratory.

## Play

Open `index.html` directly in a modern browser, or serve the project locally:

```powershell
cd "E:\tungstan filamentt game\tungsten-filamentt-game"
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Controls

- **Move:** A/D or Left/Right Arrow keys
- **Jump:** Space
- **Engage or ratchet a nearby capstan:** E
- **Release a capstan:** Escape
- **Pause/resume:** P or Escape
- **Dismiss Level 1 tutorial:** X
- **Menu instructions:** I
- **Mouse:** Select menu items and activate canvas buttons

## Objective

Approach an operating capstan, engage it with E, and ratchet the anchor chain to haul the barge toward its destination marker. Level 1 uses one barge; Level 2 requires both split-lane barges to reach their targets.

Shifting currents provide backward resistance. Heavy barges move slowly and must overcome rolling resistance, current force, active barrier collisions, and hazardous anodes. Red, amber, and cyan barriers cycle through timed phases. Overheated glass anodes can damage the player.

## Project structure

- `index.html` - page and Canvas shell
- `style.css` - responsive cabinet, loading, and laboratory interface styling
- `game.js` - rendering, physics, controls, levels, hazards, hauling, HUD, and game-state logic
- `README.md` - project and run instructions

No build step or external runtime package is required.
