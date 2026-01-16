# Rafiah Dune Adventure — لعبة الرافعية (Single Level)

A single-level 2D dune-driving “طعيس” game set in **الرافعية (المنطقة الشرقية)** with a **Chibi GMC 2016** vibe, built in **Phaser 3 + MatterJS**.

## Run

### Option A (simple)
Open `game/index.html` in your browser.

> Note: Some browsers restrict `fetch()` + audio under `file://`.
> This project includes **embedded JSON fallbacks**, but if audio doesn’t play you can use a small local server (Option B).

### Option B (recommended)
Run a local server in the `game/` folder:

```bash
cd game
python -m http.server 8080
# then open http://localhost:8080
```

## Controls

### Desktop
- **Up**: Throttle  
- **Down**: Brake  
- **Left / Right**: Tilt/Balance  
- **Shift**: Nitro  
- **Space**: Handbrake  
- **P**: Pause

### Mobile
- On-screen buttons (bottom corners):
  - Left / Right
  - Brake
  - Nitro  
- Tap/hold on the right side to throttle (touch zone).

## Game Rules (single run)
- **Coins**: +10  
- **Clean dune crest (airtime > 0.25s + clean landing)**: +15  
- **Combo**: consecutive clean landings within 6s: +10 per combo step  
- **Food spots**:
  - Shalimar: +20 (sizzling)
  - Albaik: +20 (cheer)
  - Zad Al Sultan: +10
- **Survive sandstorm without crash**: +30  
- **Checkpoint**: +15 + saves respawn position  
- **Kettle spill**: −10  
- **Finish**: +100 + rank

**Rank**
- S ≥ 220  
- A ≥ 180  
- B ≥ 140  
- else C

## Modes
- **FamilySafe (default)**: dog collision = **poof to coins + bark** (no harm).
- **ArcadeCartoon (optional)**: dog hit at high speed = cartoon red puff (no gore).

Toggle in Pause menu.

## GitHub Pages Deploy
1. Put this `game/` directory in your repo.
2. GitHub → Settings → Pages:
   - Source: **Deploy from a branch**
   - Branch: `main` (or `gh-pages`) and folder `/game` (or root if you move it)
3. Open the Pages URL.

## Folder Structure

```
game/
 ├─ index.html
 ├─ main.js
 ├─ scenes/
 │   ├─ PreloadScene.js
 │   ├─ LevelScene.js
 │   └─ UIScene.js
 ├─ systems/
 │   ├─ physics.js
 │   ├─ particles.js
 │   └─ audio.js
 ├─ assets/
 │   ├─ sprites/
 │   │   ├─ chibi_gmc_8f.png
 │   │   └─ prado_chibi_8f.png
 │   ├─ svg/
 │   └─ sfx/
 ├─ levels/
 │   └─ level_rafiah.json
 ├─ i18n/
 │   ├─ ar.json
 │   └─ en.json
 └─ config.json
```

Enjoy — and remember: **"وين الملح؟"**
