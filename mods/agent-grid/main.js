// Agent Grid: every AI agent CLI session (Claude Code, Codex, pi, ...)
// from every space and tab, side by side.
// One mod, four roles:
//   (none)          the top bar: keeps the wall-grid node of this layout in step with the
//                   live agent sessions (up to PAGE_SIZE per page) and pages through them;
//   { cell: "t7" }  the label above one terminal: space / session and status; drag one
//                   label onto another to swap the two cells (the order is kept in shared);
//   { empty: true } the placeholder when no agent session is running;
//   overlay copy    `mod.open:agent-grid` (a key): switches to the wall, remembering the
//                   layout it came from, or from the wall back to it. Invisible.
// Double-clicking a label shows that agent's space and tab and goes back the same way.
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { panes, spaces, props, theme, layout, layouts, run, shared, setShared, focused, nextCommand, closeOverlay } from "herdr";
import { PAGE_SIZE, pageCount, clampPage, pageOf, buildGrid, withGrid, spaceColor, ordered, swapped, isAgentPane, displayName, returnLayout } from "./grid.js";

const LAYOUT = "agent-grid";
const ORDER_KEY = "agent-grid.order"; // addresses in the person's order
const DRAG_KEY = "agent-grid.drag"; // { from, at } while a label is held
const RETURN_KEY = "agent-grid.return"; // the layout the wall was opened from
const DRAG_STALE_MS = 10000; // a press released outside every label is forgotten after this

// Every agent session shown in some tab, in space, tab, pane order.
function sessions() {
  const where = new Map();
  for (const space of spaces()) for (const tab of space.tabs ?? []) where.set(tab.id, { space, tab });
  return panes().filter(isAgentPane).map((p) => {
    const at = where.get(p.tab);
    return {
      address: p.terminal, space: at?.space.id ?? null, spaceName: at?.space.name ?? "",
      tabName: at?.tab.name ?? "", paneName: p.name, title: p.title,
      status: p.status ?? "unknown", program: p.program?.name ?? "",
    };
  });
}

// Every Claude session's address, in the person's order.
function liveOrder() {
  return ordered(sessions().map((a) => a.address), shared(ORDER_KEY));
}

function dragFrom() {
  const drag = shared(DRAG_KEY);
  return drag && Date.now() - drag.at < DRAG_STALE_MS ? drag.from : null;
}

// The color the spaces sidebar gives the space this agent lives in.
function colorOfAgent(a) {
  if (!a) return null;
  return spaceColor((shared("space.colors") ?? {})[a.space]);
}

function statusColor(t, status) {
  return t[status] ?? t.unknown ?? t.muted;
}

const STATUS_LABEL ={ blocked: "NEEDS YOU", working: "WORKING", done: "DONE", idle: "IDLE", error: "ERROR" };

// A "#rrggbb" theme color with an alpha suffix; other forms are returned as they are.
function tint(color, alpha) {
  return /^#[0-9a-fA-F]{6}$/.test(color ?? "") ? color + alpha : color;
}

// Leave the wall for the layout it was opened from; with a terminal, show that agent first
// (this copy ends with the layout switch, so the focus goes before it).
function leave(terminal) {
  if (terminal) run("agent.focus", { terminal });
  run("layout.switch", { name: returnLayout(shared(RETURN_KEY), layouts(), LAYOUT) });
}

export default class AgentGrid extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.role = p.cell ? "cell" : p.empty ? "empty" : p.overlay ? "toggle" : "bar";
    if (this.role === "toggle") {
      cx.timer.after(0, () => {
        closeOverlay(p.overlay);
        const here = shared("layout");
        if (here === LAYOUT) leave(null);
        else {
          setShared(RETURN_KEY, here);
          run("layout.switch", { name: LAYOUT });
        }
      });
      return;
    }
    if (this.role !== "bar") return;
    this.page = 0;
    this.applied = null;
    this.sync(cx);
    cx.timer.every(500, (cx) => this.sync(cx));
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        if (command === "next") this.turn(1, cx);
        else if (command === "prev") this.turn(-1, cx);
        else if (command === "focus-next") this.focusBy(1, cx);
        else if (command === "focus-prev") this.focusBy(-1, cx);
      }
    });
  }

  // Ctrl-Tab: the next cell in order, onto the next page past the last one, wrapping.
  focusBy(by, cx) {
    const order = liveOrder();
    if (!order.length) return;
    const at = order.indexOf(focused()?.terminal);
    const next = at < 0 ? (by > 0 ? 0 : order.length - 1) : (at + by + order.length) % order.length;
    const target = order[next];
    const page = Math.floor(next / PAGE_SIZE);
    if (page !== this.page) {
      this.page = page;
      this.sync(cx);
      cx.notify();
      cx.timer.after(150, () => run("pane.focus", { terminal: target }));
    } else {
      run("pane.focus", { terminal: target });
    }
  }

  turn(by, cx) {
    const total = sessions().length;
    this.page = clampPage(this.page + by, total);
    this.sync(cx);
    cx.notify();
  }

  // Rewrite the grid only when the shown page's sessions change.
  sync(cx) {
    if (shared("layout") !== LAYOUT) return;
    const live = sessions();
    const all = ordered(live.map((a) => a.address), shared(ORDER_KEY));
    this.page = clampPage(this.page, all.length);
    const shown = pageOf(all, this.page);
    // outlines follow status, so a status change rewrites the grid too
    const statusOf = (address) => live.find((a) => a.address === address)?.status ?? null;
    const signature = shown.map((address) => `${address}=${statusOf(address)}`).join(",");
    if (signature === this.applied) return;
    const tree = layout();
    if (!tree) return;
    run("layout.set", { layout: withGrid(tree, buildGrid(shown, statusOf)) });
    this.applied = signature;
    cx.notify();
  }

  render(cx) {
    const t = theme();
    if (this.role === "toggle") return div();
    if (this.role === "cell") return this.renderCell(t);
    if (this.role === "empty") {
      return div().size_full().flex().items_center().justify_center().text_color(t.dim).text_size(14)
        .child("No agent sessions running");
    }
    return this.renderBar(t);
  }

  renderCell(t) {
    const address = props().cell;
    const a = sessions().find((x) => x.address === address);
    const space = a ? a.spaceName || "space" : null;
    const status = a?.status ?? "unknown";
    const color = colorOfAgent(a) ?? t.border;
    const tone = statusColor(t, status);
    // Blocked shouts, done speaks up, working and idle stay in the pill.
    const wash = status === "blocked" ? tint(tone, "55") : status === "done" ? tint(tone, "2a") : null;
    const loud = status === "blocked" || status === "done" || status === "working";
    const from = dragFrom();
    const target = Boolean(from) && from !== address && this.over;
    const current = focused()?.terminal === address;
    return h_flex().id(`label-${address}`).size_full().pr(8).gap(8).items_center()
      .bg(target ? t.selected : wash ?? (current ? t.selected : t.chrome)).text_size(12)
      .border_b(current ? 3 : 1).border_color(current ? color : t.border)
      .cursor_pointer().hover((s) => s.bg(target ? t.selected : wash ?? t.hover))
      .when(from === address, (e) => e.opacity(0.5))
      .when(from !== address && !current && status !== "blocked", (e) => e.opacity(0.6)) // unfocused labels recede; one that needs you never does
      .when(target, (e) => e.border_2().border_color(t.accent))
      .on_hover((hovered, cx) => { this.over = hovered; cx.notify(); })
      .on_mouse_down("left", () => setShared(DRAG_KEY, { from: address, at: Date.now() }))
      .on_mouse_up("left", () => {
        const source = dragFrom();
        setShared(DRAG_KEY, null);
        if (source && source !== address) {
          setShared(ORDER_KEY, swapped(sessions().map((x) => x.address), shared(ORDER_KEY), source, address));
        }
      })
      .on_click((e) => (e.click_count >= 2 ? leave(address) : run("pane.focus", { terminal: address })))
      // the space: a wide strip in its color and its name in that color
      .child(div().flex_none().w(6).h_full().bg(color))
      .child(h_flex().flex_1().min_w(0).gap(4).items_center()
        .when(Boolean(space), (e) => e
          .child(div().flex_none().max_w(160).truncate().font_semibold().text_color(color).child(space))
          .child(div().flex_none().text_color(t.dim).child("/")))
        .child(div().flex_1().min_w(0).truncate().text_color(t.foreground)
          .when(status === "blocked" || current, (e) => e.font_semibold()).child(a ? displayName(a) : address)))
      .child(div().flex_none().text_color(t.dim).text_size(11).child(a?.program ? `${a.program} · ${address}` : address))
      .child(div().flex_none().h(18).px(8).flex().items_center().rounded(9).text_size(11).font_semibold()
        .when(loud, (e) => e.bg(tone).text_color(t.background))
        .when(!loud, (e) => e.border_1().border_color(t.input).text_color(t.muted))
        .child(STATUS_LABEL[status] ?? status.toUpperCase()));
  }

  renderBar(t) {
    const total = sessions().length;
    const pages = pageCount(total);
    const page = clampPage(this.page ?? 0, total);
    const from = total ? page * PAGE_SIZE + 1 : 0;
    const to = Math.min(total, (page + 1) * PAGE_SIZE);
    const button = (id, label, enabled, by) => div().id(id).h(26).px(10).flex().items_center().rounded(6).text_size(13)
      .border_1().border_color(t.input)
      .text_color(enabled ? t.foreground : t.dim)
      .when(enabled, (e) => e.cursor_pointer().hover((s) => s.bg(t.hover)))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { if (enabled) this.turn(by, cx); })
      .child(label);
    return h_flex().id("agent-grid-bar").size_full().px(12).gap(10).items_center()
      .bg(t.chrome).border_b(1).border_color(t.border).text_color(t.foreground)
      .child(div().font_semibold().text_size(14).child("Agent Grid"))
      .child(div().text_size(12).text_color(t.muted).child(total ? `${from}–${to} of ${total} sessions` : "0 sessions"))
      .child(div().flex_1())
      .child(button("wall-prev", "◀", page > 0, -1))
      .child(div().text_size(12).text_color(t.muted).child(`${page + 1} / ${pages}`))
      .child(button("wall-next", "▶", page < pages - 1, 1));
  }
}
