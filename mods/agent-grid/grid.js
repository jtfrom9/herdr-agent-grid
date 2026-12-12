// Pure layout logic for the agent-grid layout: no herdr imports, so it can be tested with node.

export const PAGE_SIZE = 8;

// Terminals per row for n cells on one page: one row up to 3, then two even rows.
export function rowsFor(n) {
  if (n <= 0) return [];
  if (n <= 3) return [n];
  const top = Math.ceil(n / 2);
  return [top, n - top];
}

export function pageCount(total) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

export function clampPage(page, total) {
  return Math.min(Math.max(0, page), pageCount(total) - 1);
}

export function pageOf(items, page) {
  const p = clampPage(page, items.length);
  return items.slice(p * PAGE_SIZE, (p + 1) * PAGE_SIZE);
}

// A pane the wall shows: a terminal whose program reports an agent status (Claude Code,
// Codex, pi, ...) or that herdr's program table knows as an agent.
export function isAgentPane(p) {
  return Boolean(p?.terminal) && (p.status != null || p.program?.agent === true);
}

// A cell's name: the pane's given name, else the title the agent set (minus a leading
// spinner glyph), else its tab while the title is still just the program's name.
export function displayName({ paneName, title, program, tabName }) {
  if (paneName) return paneName;
  const clean = (title ?? "").replace(/^[\s⠀-⣿✢-✿·*]+/u, "").trim();
  if (clean && clean !== program && clean !== "Claude Code") return clean;
  return `tab ${tabName}`;
}

// Where leaving the wall goes: the layout remembered on the way in while it still exists
// (and isn't the wall), else Herdr's default "main", which every start restores.
export function returnLayout(remembered, available, wall) {
  return remembered && remembered !== wall && available.includes(remembered) ? remembered : "main";
}

// The live addresses in the person's saved order: saved ones first (gone ones dropped),
// then sessions not placed yet, in live order.
export function ordered(live, saved) {
  const known = (saved ?? []).filter((a) => live.includes(a));
  return [...known, ...live.filter((a) => !known.includes(a))];
}

// The full order after swapping two live addresses (unchanged when either isn't live).
export function swapped(live, saved, a, b) {
  const order = ordered(live, saved);
  const i = order.indexOf(a), j = order.indexOf(b);
  if (i < 0 || j < 0 || i === j) return order;
  [order[i], order[j]] = [order[j], order[i]];
  return order;
}

// Node ids may not contain "/" (remote addresses are "machine/t7").
const safe = (address) => address.replace(/[^A-Za-z0-9_-]/g, "_");

// A space's stored color name as the spaces sidebar paints it (mods/spaces MARK).
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };
export function spaceColor(name) {
  const stored = name ?? "ansi6";
  return stored.startsWith("#") ? stored : (MARK[stored] ?? MARK.ansi6);
}

// A cell's outline by its agent's status: one that needs the user is loudest, idle ones
// recede. The space shows in the label instead.
const OUTLINE = {
  blocked: { width: 3, color: "blocked" },
  working: { width: 2, color: "working" },
  done: { width: 2, color: "done" },
};
const QUIET = { width: 1, color: "border" };

function cell(address, status) {
  const id = safe(address);
  const border = OUTLINE[status] ?? QUIET;
  return {
    id: `wall-cell-${id}`,
    type: "column",
    size: { weight: 1 },
    border,
    // focus shows in accent, but a cell waiting on the user keeps saying so
    focus: { border: status === "blocked" ? border : { width: 3, color: "accent" } },
    radius: 6,
    children: [
      { id: `wall-label-${id}`, type: "block", size: { px: 26 }, resizable: false, content: { mod: "agent-grid", props: { cell: address } } },
      { id: `wall-term-${id}`, type: "block", content: { terminal: address } },
    ],
  };
}

// The wall-grid column for the addresses on the shown page; statusOf(address) gives the
// agent's status (blocked, working, done, idle, ...) for the cell's outline.
export function buildGrid(addresses, statusOf = () => null) {
  if (!addresses.length) {
    return {
      id: "wall-grid",
      type: "column",
      children: [{ id: "wall-empty", type: "block", content: { mod: "agent-grid", props: { empty: true } } }],
    };
  }
  let at = 0;
  const rows = rowsFor(addresses.length).map((count, i) => {
    const cells = addresses.slice(at, at + count).map((a) => cell(a, statusOf(a)));
    at += count;
    return { id: `wall-row-${i}`, type: "row", size: { weight: 1 }, gap: 6, children: cells };
  });
  return { id: "wall-grid", type: "column", children: rows };
}

// A copy of the layout tree with its wall-grid node's children replaced (other fields kept).
export function withGrid(tree, grid) {
  const visit = (node) => {
    if (!node || typeof node !== "object") return node;
    if (node.id === "wall-grid") return { ...node, children: grid.children };
    if (!Array.isArray(node.children)) return { ...node };
    return { ...node, children: node.children.map(visit) };
  };
  return visit(tree);
}
