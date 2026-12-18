# NUKE EM 3D Level Format Documentation (v1)

Custom levels in **NUKE EM 3D** are defined using versioned JSON files (`schemaVersion: 1`).

## Structure

```json
{
  "schemaVersion": 1,
  "meta": {
    "id": "custom_arena_1",
    "title": "Neon Warzone",
    "subtitle": "E1L4 · Underground Facility",
    "author": "Duke Fan",
    "difficulty": "comeGetSome"
  },
  "geometry": {
    "spawn": { "x": 0, "y": 0, "z": 10, "yaw": 0 },
    "exitDoor": { "x": 0, "z": -30, "baseY": 0 },
    "floors": [
      { "minX": -25, "maxX": 25, "minZ": -40, "maxZ": 20, "y": 0 }
    ],
    "walls": [
      { "width": 50, "height": 4, "depth": 1, "x": 0, "y": 2, "z": -40 }
    ]
  },
  "entities": {
    "enemies": [
      { "type": "trooper", "x": 0, "y": 0, "z": -15 }
    ],
    "pickups": [
      { "type": "medkit", "x": 2, "y": 0, "z": 5 },
      { "type": "blue_key", "x": -5, "y": 0, "z": -20 }
    ],
    "barrels": [
      { "x": -3, "y": 0, "z": -10 }
    ],
    "props": [
      { "id": "cola_1", "kind": "cola", "x": 5, "y": 0, "z": 0 }
    ]
  },
  "triggers": [
    {
      "id": "zone_exit_hint",
      "on": "enterZone",
      "bounds": { "minX": -2, "maxX": 2, "minY": 0, "maxY": 3, "minZ": -28, "maxZ": -26 },
      "actions": [
        { "action": "showText", "message": "The exit seal is holding. Find the keycard!" }
      ]
    }
  ]
}
```

## Declarative Triggers & Actions
- **Triggers (`on`)**: `use`, `enterZone`, `kill`, `allEnemiesDead`.
- **Actions (`action`)**: `openDoor`, `spawnEnemy`, `setLight`, `showText`, `playSound`, `endLevel`.
