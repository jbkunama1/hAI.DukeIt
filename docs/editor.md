# NUKE EM 3D Level Editor Guide

The built-in **Level Editor** allows you to design, test, validate, and export custom levels for **NUKE EM 3D** without writing code.

## Getting Started
1. Click **Level Editor** from the Main Menu.
2. Choose a template (Tutorial, Combat Arena, or Keycard Maze) or start with a blank grid.

## Editor Controls & Tools
- **Pan Canvas**: Click and drag with Middle Mouse Button, or hold `Space` + Left Click.
- **Zoom**: Mouse Scroll Wheel.
- **Snap-to-Grid**: Objects automatically snap to 1-meter grid coordinates.
- **Tools**:
  - **Wall / Room**: Place solid block barriers.
  - **Floor**: Define walkable sector floor zones.
  - **Enemy**: Spawn Troopers, Pigcops, Enforcers, Octabrains, Sentries, Commanders, or Bosses.
  - **Pickup**: Place Medkits, Armor, Ammo boxes, and Access Keycards.
  - **Prop / Light**: Place destructible barrels or interactive cola machines/lights.
  - **Spawn / Exit**: Set the player starting position and level exit gate.

## Diagnostics
The bottom status bar instantly verifies your level layout:
- Ensures a player spawn and exit door are present.
- Checks for unreachable areas or missing keycards.

## Test Play
Click **Test Play** in the top toolbar to instantly jump into your level inside the 3D engine. Press `Escape` to return to the editor at any time.

## Export & Sharing
Click **Export JSON** to download your level file (`.json`), or import existing custom levels via **Import JSON**.
