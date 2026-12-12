# Agent Grid

A layout that tiles every AI agent CLI session in Herdr, from every space and
tab, on one screen. Each cell is a live terminal you can type into, with a
label on top: the space's color, "space / session name", the program and
address, and a status pill. Up to 8 cells per page; more pages are one key or
button away.

![Agent Grid](preview.png)

## What you see

- **Top bar** (42px, `chrome`, bottom `border`): "Agent Grid" (14px
  semibold), "1–6 of 6 sessions" (12px `muted`), then on the right ◀, "1 / 1",
  ▶ (26px bordered buttons, `dim` when there is no page that way).
- **Grid** below it (6px padding and gaps): the shown page's cells split
  evenly: 1–3 cells in one row; 4–8 in two rows, the top one taking the odd
  one (5 = 3 + 2, 7 = 4 + 3).
- **Cell**: a column with a 26px label above the terminal, radius 6, outlined
  by the agent's status: needs you 3px `blocked`, working 2px `working`, done
  2px `done`, idle or unknown 1px `border`. While focused, the outline is 3px
  `accent` (where Herdr applies `focus` to composition blocks), except a
  cell that needs you keeps its `blocked` outline.
- **Label**, left to right: a 6px strip in the space color (the same mark the
  spaces sidebar paints); the space name (semibold, in the space color, up
  to 160px), a `dim` "/", the session name (`foreground`, truncated); "Program · t7" (11px `dim`); a status pill
  (18px, radius 9, 11px semibold): NEEDS YOU / WORKING / DONE filled with the
  status color, IDLE outlined. Blocked labels are washed with the blocked
  color (`55` alpha) and bold, done ones lightly (`2a`). The focused cell's
  label is `selected` with a 3px bottom line in its space color and a bold
  name. Other labels are drawn at 0.6 opacity, except those that
  need you.
- **No sessions**: "No agent sessions running", centered, `dim`.

## How it behaves

- **Which sessions:** every pane whose terminal reports an agent status
  (OSC 7501: Claude Code, Codex, pi, ...) or whose program Herdr's program
  table marks as an agent. Mod panes and plain shells are left out.
- **Name:** the pane's given name, else the terminal title the agent set
  (a leading spinner glyph such as ✳ or a braille dot removed), else
  "tab <name>" while the title is still just the program's name.
- **Keeping up:** every 500 ms the bar compares the shown page's addresses
  and agent statuses (they set the outlines) with what it last wrote and,
  when they differ, rewrites only the `wall-grid` node with `layout.set`.
  Names and space colors update live in the labels without a rewrite.
- **Order:** live order (space, tab, pane) by default. Dragging a label onto
  another swaps the two; the full order is kept in shared `agent-grid.order`,
  closed sessions drop out and new ones join at the end. A press released
  outside every label is forgotten after 10 s.
- **Pages:** ◀ ▶, `ctrl-pageup` / `ctrl-pagedown`. `ctrl-tab` /
  `ctrl-shift-tab` move focus through all cells in order, turning the page
  when needed and wrapping at the ends.
- **Getting in and out:** `ctrl-shift-a` runs `mod.open:agent-grid`, which
  opens an invisible 1px window copy of the mod: it closes itself, stores the
  shown layout in shared `agent-grid.return` and switches to `agent-grid`;
  from the grid it switches back. Double-clicking a label runs
  `agent.focus {terminal}` and then switches back. Back means the remembered
  layout while it exists, else `main`.

## Built from

- **Layout** `layouts/agent-grid.json`: a root column with block `wall-bar`
  (`px: 42`, not resizable, mod `agent-grid`) and column `wall-grid`
  (`padding: 6`, `gap: 6`) holding `wall-empty` (mod `agent-grid`, props
  `{ empty: true }`) until the bar fills it. Rows are `wall-row-<i>` (`gap: 6`,
  weight 1); cells are `wall-cell-<address>` columns with
  `wall-label-<address>` (mod `agent-grid`, props `{ cell: address }`, 26px)
  and `wall-term-<address>` (`{ terminal: address }`). Ids replace characters
  outside `[A-Za-z0-9_-]` with `_` (remote addresses are `machine/t7`).
- **Mod `agent-grid`** (`mod.json`: `place: "none"`, an `overlay` of kind
  `window`, `frame: "none"`, 1×1 for the `mod.open` copy). One View with four
  roles chosen by props: bar (none), label (`cell`), placeholder (`empty`),
  switcher (`overlay`). Uses `panes`, `spaces`, `props`, `theme`, `layout`,
  `layouts`, `run` (`layout.set`, `layout.switch`, `pane.focus`,
  `agent.focus`), `shared` / `setShared`, `focused`, `nextCommand`,
  `closeOverlay`. Pure logic lives in `grid.js`.
- **Keys** (`keys.json`): `global.ctrl-shift-a`, and in `layout:agent-grid`
  `agent-grid.next` / `prev` / `focus-next` / `focus-prev`.

## Watch out

- **Write `mod.json` before `main.js`.** A mod folder without
  `"place": "none"` gets docked into the shown layout.
- **Composition terminal blocks aren't panes:** split, close, zoom and pane
  dragging don't act on them, so swapping is done by dragging labels.
- **Leaving from a label:** the layout switch ends this copy, so
  `agent.focus` runs before `layout.switch`.
- **Space colors** come from shared `space.colors` (written by the shipped
  `spaces` mod) mapped through the same six hues it uses.
- **Windows:** agents that don't report a status are only found if Herdr can
  name their program from the terminal's foreground process.

## Done when

- `herdr-app check mods/agent-grid` passes and `herdr-app status` shows no
  errors after `layout.switch {name: "agent-grid"}`.
- With six agents running, the grid shows 3 + 3 cells, each outlined by its
  status (working ones stand out, idle ones recede), labelled with the space
  in its color / session name and a status pill.
- Starting or closing an agent re-tiles the grid within a second.
- Dragging one label onto another swaps the cells, and the order survives a
  new agent starting.
- `ctrl-tab` walks every cell across pages; `ctrl-shift-a` goes to the grid and
  back to the previous layout; double-clicking a label lands on that agent in
  the previous layout.
- `node --test test/grid.test.mjs` passes.
