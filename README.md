# Agent Grid for Herdr

A layout for the [Herdr](https://herdr.dev) app that tiles every AI agent CLI
session (Claude Code, Codex, pi, ...) from every space and tab on one screen.
Up to 8 cells per page, split evenly; each cell's outline shows its agent's
status (thick for one that needs you, quiet when idle), and its label shows
the space in that space's color, the session's name and a status pill.

<img src="preview.png" width="640" alt="Agent Grid">

## Install

Ask your agent in Herdr: *"Read ~/.config/herdr-app/AGENTS.md, then add the
layout at github.com/jtfrom9/herdr-agent-grid"*, or by hand:

```sh
git clone https://github.com/jtfrom9/herdr-agent-grid /tmp/herdr-agent-grid
cp -R /tmp/herdr-agent-grid/mods/agent-grid ~/.config/herdr-app/mods/
cp /tmp/herdr-agent-grid/layouts/agent-grid.json ~/.config/herdr-app/layouts/
herdr-app check ~/.config/herdr-app/mods/agent-grid
```

Then merge `keys.json` into `~/.config/herdr-app/keys.json` (it adds
`ctrl-shift-a` and keys that only apply while the layout shows).

## Use

| Key / action | What it does |
|---|---|
| `ctrl-shift-a` | Switch to Agent Grid, remembering the layout you were on; press again to go back |
| `ctrl-tab` / `ctrl-shift-tab` | Focus the next / previous cell, across pages |
| `ctrl-pagedown` / `ctrl-pageup` | Next / previous page (also ◀ ▶ in the top bar) |
| Click a cell's label | Focus that cell |
| Double-click a cell's label | Show that agent's space and tab, back in the layout you came from |
| Drag a label onto another | Swap the two cells (the order is kept) |

## What it runs

- **Programs:** none. **Network:** none. **Files:** none outside its own folder.
- It rewrites the `wall-grid` node of its own layout (`layout.set`) when the
  sessions on the shown page change, and keeps the cell order and the layout
  to return to in shared state (`agent-grid.order`, `agent-grid.return`).

## Develop

```sh
node --test test/grid.test.mjs
```

`mods/agent-grid/grid.js` holds the pure logic (which panes count, page
split, cell order, grid tree) and has no Herdr imports, so it runs under node.

How it's built and how it behaves: [RECIPE.md](RECIPE.md).
