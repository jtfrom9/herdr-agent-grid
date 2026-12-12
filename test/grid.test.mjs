// Tests for mods/agent-grid/grid.js (pure layout logic). Run: node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";

const { rowsFor, pageOf, pageCount, buildGrid, withGrid, spaceColor, ordered, swapped, isAgentPane, displayName, returnLayout, PAGE_SIZE } =
  await import(new URL("../mods/agent-grid/grid.js", import.meta.url).href);

test("page size is 8", () => assert.equal(PAGE_SIZE, 8));

test("rowsFor splits evenly, at most 4 per row", () => {
  assert.deepEqual(rowsFor(0), []);
  assert.deepEqual(rowsFor(1), [1]);
  assert.deepEqual(rowsFor(2), [2]);
  assert.deepEqual(rowsFor(3), [3]);
  assert.deepEqual(rowsFor(4), [2, 2]);
  assert.deepEqual(rowsFor(5), [3, 2]);
  assert.deepEqual(rowsFor(6), [3, 3]);
  assert.deepEqual(rowsFor(7), [4, 3]);
  assert.deepEqual(rowsFor(8), [4, 4]);
});

test("pageCount and pageOf clamp the page", () => {
  const items = Array.from({ length: 11 }, (_, i) => `t${i}`);
  assert.equal(pageCount(0), 1);
  assert.equal(pageCount(8), 1);
  assert.equal(pageCount(11), 2);
  assert.deepEqual(pageOf(items, 0), items.slice(0, 8));
  assert.deepEqual(pageOf(items, 1), items.slice(8));
  assert.deepEqual(pageOf(items, 5), items.slice(8)); // past the end: last page
  assert.deepEqual(pageOf(items, -1), items.slice(0, 8));
});

test("buildGrid makes rows of labelled terminal cells with unique ids", () => {
  const grid = buildGrid(["t1", "t2", "home/t3"]);
  assert.equal(grid.id, "wall-grid");
  assert.equal(grid.type, "column");
  assert.equal(grid.children.length, 1);
  const row = grid.children[0];
  assert.equal(row.type, "row");
  assert.equal(row.children.length, 3);
  const cell = row.children[2];
  assert.equal(cell.type, "column");
  assert.deepEqual(cell.children[0].content, { mod: "agent-grid", props: { cell: "home/t3" } });
  assert.deepEqual(cell.children[1].content, { terminal: "home/t3" });
  const ids = JSON.stringify(grid).match(/"id":"[^"]+"/g);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.some((id) => id.includes("/")));
});

test("buildGrid outlines each cell by its agent's status", () => {
  const statuses = { t1: "blocked", t2: "working", t3: "done", t4: "idle" };
  const grid = buildGrid(["t1", "t2", "t3", "t4", "t5"], (a) => statuses[a] ?? null);
  const cells = grid.children.flatMap((row) => row.children);
  const [blocked, working, done, idle, unknown] = cells;
  assert.deepEqual(blocked.border, { width: 3, color: "blocked" });
  assert.deepEqual(working.border, { width: 2, color: "working" });
  assert.deepEqual(done.border, { width: 2, color: "done" });
  assert.deepEqual(idle.border, { width: 1, color: "border" });
  assert.deepEqual(unknown.border, { width: 1, color: "border" });
  assert.equal(blocked.radius, 6);
  // focus shows in accent, except that a cell needing the user keeps its status outline
  assert.deepEqual(working.focus, { border: { width: 3, color: "accent" } });
  assert.deepEqual(idle.focus, { border: { width: 3, color: "accent" } });
  assert.deepEqual(blocked.focus, { border: { width: 3, color: "blocked" } });
});

test("spaceColor maps stored names like the spaces sidebar", () => {
  assert.equal(spaceColor("ansi6"), "#22a99a");
  assert.equal(spaceColor("ansi1"), "#d9649a");
  assert.equal(spaceColor("#123456"), "#123456");
  assert.equal(spaceColor(undefined), "#22a99a"); // the sidebar's default
});

test("ordered puts saved addresses first in saved order, new ones after in live order", () => {
  assert.deepEqual(ordered(["t1", "t2", "t3"], []), ["t1", "t2", "t3"]);
  assert.deepEqual(ordered(["t1", "t2", "t3"], ["t3", "t1"]), ["t3", "t1", "t2"]);
  assert.deepEqual(ordered(["t1", "t2"], ["t9", "t2", "t1"]), ["t2", "t1"]); // gone ones drop out
  assert.deepEqual(ordered(["t1", "t2"], null), ["t1", "t2"]);
});

test("swapped exchanges two live addresses and keeps the full order", () => {
  assert.deepEqual(swapped(["t1", "t2", "t3"], [], "t1", "t3"), ["t3", "t2", "t1"]);
  assert.deepEqual(swapped(["t1", "t2", "t3"], ["t3", "t1"], "t3", "t2"), ["t2", "t1", "t3"]);
  assert.deepEqual(swapped(["t1", "t2"], [], "t1", "t1"), ["t1", "t2"]);
  assert.deepEqual(swapped(["t1", "t2"], [], "t1", "t9"), ["t1", "t2"]); // unknown target: unchanged
});

test("isAgentPane: terminals that report a status or run a known agent program", () => {
  assert.equal(isAgentPane({ terminal: "t1", status: "idle", program: { agent: false } }), true);
  assert.equal(isAgentPane({ terminal: "t2", status: null, program: { agent: true } }), true);
  assert.equal(isAgentPane({ terminal: "t3", status: null, program: { agent: false, shell: true } }), false);
  assert.equal(isAgentPane({ terminal: null, mod: "git-panel", status: null }), false); // a mod pane
});

test("displayName: given name, else a real title, else the tab", () => {
  const base = { program: "Claude Code", tabName: "2" };
  assert.equal(displayName({ ...base, paneName: "review", title: "x" }), "review");
  assert.equal(displayName({ ...base, title: "✳ Herdrの設定調査" }), "Herdrの設定調査");
  assert.equal(displayName({ ...base, title: "⠂ fixing tests" }), "fixing tests");
  assert.equal(displayName({ ...base, title: "Claude Code" }), "tab 2");
  assert.equal(displayName({ program: "Codex", tabName: "api", title: "Codex" }), "tab api");
  assert.equal(displayName({ program: "Codex", tabName: "1", title: "" }), "tab 1");
});

test("returnLayout: the remembered layout while it exists, else main", () => {
  const all = ["main", "git", "agent-grid", "win98"];
  assert.equal(returnLayout("git", all, "agent-grid"), "git");
  assert.equal(returnLayout("gone", all, "agent-grid"), "main");
  assert.equal(returnLayout(null, all, "agent-grid"), "main");
  assert.equal(returnLayout("agent-grid", all, "agent-grid"), "main"); // never back to the wall itself
});

test("buildGrid with nothing shows the empty block", () => {
  const grid = buildGrid([]);
  assert.equal(grid.children.length, 1);
  assert.deepEqual(grid.children[0].content, { mod: "agent-grid", props: { empty: true } });
});

test("withGrid replaces only the wall-grid node", () => {
  const tree = {
    id: "root", type: "column", background: "canvas",
    children: [
      { id: "wall-bar", type: "block", content: { mod: "agent-grid" } },
      { id: "wall-grid", type: "column", padding: 6, gap: 6, children: [] },
    ],
  };
  const out = withGrid(tree, buildGrid(["t1"]));
  assert.equal(out.background, "canvas");
  assert.deepEqual(out.children[0], tree.children[0]);
  assert.equal(out.children[1].padding, 6);
  assert.equal(out.children[1].children[0].children[0].children[1].content.terminal, "t1");
  assert.equal(tree.children[1].children.length, 0); // input untouched
});
