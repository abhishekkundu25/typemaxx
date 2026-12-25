import "./menu.css";
import { type SettingKey, type Settings, THEME_IDS } from "../../settings/schema.ts";
import type { Store } from "../../settings/store.ts";
import { playKey } from "../sound/sound.ts";
import { applyAppearance, THEMES } from "../theme/theme.ts";
import { standsFor, vimName } from "../vim.ts";
import {
  type ActionRow,
  actionRows,
  applies,
  choose,
  closest,
  type Hit,
  modesFor,
  optionsOf,
  type Row,
  type SettingRow,
  search,
  settingRows,
  step,
} from "./model.ts";

/** A thing the menu can do that is not a setting. */
export interface Action {
  readonly id: string;
  readonly label: string;
  /** Extra words the filter matches, for example "ngram bigram" on weak spots. */
  readonly keywords?: string;
  /** Destructive actions ask once more, in place, before they run. */
  readonly confirm?: string;
  readonly run: () => void;
}

export interface Menu {
  readonly isOpen: boolean;
  /** Opens on the given setting, or on the themes. */
  open(at?: SettingKey): void;
  close(): void;
}

export interface MenuOptions {
  readonly settings: Store<Settings>;
  readonly actions: readonly Action[];
  readonly onOpen: () => void;
  readonly onClose: () => void;
}

/** The theme strip leads, then one column per line. A setting missing here joins the second. */
const TEST_KEYS: readonly SettingKey[] = [
  "mode",
  "seconds",
  "count",
  "quoteLength",
  "hidden",
  "words",
  "punctuation",
  "numbers",
];

interface RowView {
  readonly id: string;
  readonly el: HTMLElement;
  readonly label: HTMLElement;
  readonly options: readonly HTMLElement[];
}

/** Appends itself to <body>. Owns every key while open, Escape included. */
export function createMenu({ settings, actions, onOpen, onClose }: MenuOptions): Menu {
  const views = new Map<string, RowView>();
  const actionById = new Map(actions.map((action) => [action.id, action]));
  const allActions = actionRows(actions);

  // ── State ──────────────────────────────────────────────────────────────────
  let rows: readonly Row[] = [];
  let hits: readonly Hit[] = [];
  let selected = "theme";
  /** The option Enter would choose. Set by the filter, gone once anything is chosen. */
  let target: number | undefined;
  let confirming = false;
  /** With vim keys on, letters move until "/" gives them to the filter. */
  let finding = false;
  /** Theme under the mouse, shown but not chosen. */
  let hovered: number | undefined;
  let previewing = false;
  let returnTo: Element | null = null;

  // ── Elements, built once and only patched after that ───────────────────────
  const dialog = document.createElement("dialog");
  dialog.className = "menu";
  dialog.setAttribute("aria-label", "menu");
  // The browser would close the dialog with the very Escape that opened it.
  dialog.setAttribute("closedby", "none");

  const input = document.createElement("input");
  input.className = "menu-filter";
  input.type = "text";
  input.autocomplete = "off";
  input.autocapitalize = "off";
  input.spellcheck = false;
  input.enterKeyHint = "go";
  input.setAttribute("aria-label", "find a setting");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-controls", "menu-list");

  const hint = element("p", "menu-hint");
  hint.setAttribute("aria-hidden", "true");
  const spoken = element("p", "sr-only");
  spoken.setAttribute("role", "status");

  const list = element("div", "menu-list");
  list.id = "menu-list";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", "settings and actions");
  const cursor = element("span", "menu-cursor");

  const all = settingRows(settings.get());
  const themeRow = all.filter((row) => row.id === "theme");
  const testRows = all.filter((row) => TEST_KEYS.includes(row.id));
  const feelRows = all.filter((row) => !themeRow.includes(row) && !testRows.includes(row));
  const columns: readonly (readonly [string, readonly Row[]])[] = [
    ["menu-themes", themeRow],
    ["menu-test", testRows],
    ["menu-feel", feelRows],
    ["menu-actions", allActions],
  ];
  /** Reading order of the page, which is what up and down follow. */
  const order = columns.flatMap(([, column]) => column.map((row) => row.id));
  list.append(cursor);
  for (const [name, column] of columns) {
    const group = element("div", name);
    group.setAttribute("role", "presentation");
    for (const row of column) {
      const view = createRow(row);
      views.set(row.id, view);
      group.append(view.el);
    }
    list.append(group);
  }

  const head = element("div", "menu-head");
  const shut = document.createElement("button");
  shut.type = "button";
  shut.className = "menu-close";
  shut.textContent = "close";
  // The keyboard has Escape for it and never leaves the field.
  shut.tabIndex = -1;
  shut.addEventListener("click", close);
  head.append(input, hint, shut);
  const sheet = element("div", "menu-sheet");
  sheet.append(head, list, spoken);
  dialog.append(sheet);
  document.body.append(dialog);

  // ── What is on offer, and what is chosen ───────────────────────────────────

  function refreshRows(): void {
    const now = settings.get();
    const byId = new Map<string, Row>(
      [...settingRows(now).filter((row) => applies(row.id, now.mode)), ...allActions].map((row) => [
        row.id,
        row,
      ]),
    );
    rows = order.flatMap((id) => byId.get(id) ?? []);
    if (!byId.has(selected)) selected = "mode";
  }

  function selectedRow(): Row | undefined {
    return rows.find((row) => row.id === selected);
  }

  function hitFor(id: string): Hit | undefined {
    return hits.find((hit) => hit.row.id === id);
  }

  function select(id: string): void {
    if (id !== selected) confirming = false;
    selected = id;
    target = hitFor(id)?.options[0];
  }

  function filter(query: string): void {
    confirming = false;
    hovered = undefined;
    hits = search(rows, query);
    const best = closest(hits);
    if (best) select(best.row.id);
    else target = undefined;
  }

  function clearFilter(): void {
    finding = false;
    input.value = "";
    hits = [];
    target = undefined;
  }

  const filtering = (): boolean => input.value.trim() !== "";
  const vimMoves = (): boolean => settings.get().vim && !finding;

  function set(row: SettingRow, option: number): void {
    settings.set(choose(settings.get(), row.id, option));
    if (row.id === "sound") playKey(settings.get().sound, "a", true);
    say(`${row.label} ${row.options[option]}`);
  }

  function move(by: 1 | -1): void {
    const pool = filtering() ? hits.map((hit) => hit.row) : rows;
    if (pool.length === 0) return;
    const at = pool.findIndex((row) => row.id === selected);
    const next = pool[(at + by + pool.length) % pool.length];
    if (next) select(next.id);
  }

  function change(by: 1 | -1): void {
    const row = selectedRow();
    if (row?.kind !== "setting" || (filtering() && hits.length === 0)) return;
    const found = hitFor(row.id)?.options ?? [];
    const among =
      found.length > 0 ? [...found].sort((a, b) => a - b) : row.options.map((_, index) => index);
    const next = step(among, target ?? row.current, by);
    if (target !== undefined) target = next;
    set(row, next);
  }

  function enter(): void {
    const row = selectedRow();
    if (!row || (filtering() && hits.length === 0)) return;
    if (row.kind === "setting") {
      if (target === undefined) change(1);
      else set(row, target);
      clearFilter();
      return;
    }
    const action = actionById.get(row.id);
    if (!action) return;
    if (action.confirm !== undefined && !confirming) {
      confirming = true;
      say(`${action.confirm} Enter to go ahead, Escape to cancel.`);
      return;
    }
    close();
    action.run();
  }

  function back(): void {
    if (confirming) confirming = false;
    else if (finding || input.value !== "") clearFilter();
    else {
      close();
      return;
    }
    render();
  }

  // ── Drawing ────────────────────────────────────────────────────────────────

  function render(): void {
    const byId = new Map(rows.map((row) => [row.id, row]));
    const query = filtering();
    for (const view of views.values()) {
      const row = byId.get(view.id);
      view.el.hidden = row === undefined;
      if (!row) continue;
      const hit = hitFor(row.id);
      const isSelected = row.id === selected && !(query && hits.length === 0);
      const out = query && !hit;
      view.el.toggleAttribute("data-out", out);
      if (out) view.el.setAttribute("aria-hidden", "true");
      else view.el.removeAttribute("aria-hidden");
      view.el.setAttribute("aria-selected", String(isSelected));
      if (row.kind === "setting") renderSetting(view, row, hit, isSelected);
      else renderAction(view, row, isSelected && confirming);
    }
    const alive = !query || hits.length > 0;
    if (alive) input.setAttribute("aria-activedescendant", rowId(selected));
    else input.removeAttribute("aria-activedescendant");
    // Read-only, so that no letter lands in it, whatever way it was made.
    input.readOnly = vimMoves();
    input.placeholder = input.readOnly ? "/ finds: nord, 1k, punct" : "find: nord, 1k, punct";
    renderHint();
    preview();
    placeCursor(alive);
  }

  function renderSetting(
    view: RowView,
    row: SettingRow,
    hit: Hit | undefined,
    isSelected: boolean,
  ): void {
    view.el.setAttribute("aria-label", `${row.label}, ${row.options[row.current]}`);
    view.options.forEach((option, index) => {
      option.toggleAttribute("data-on", index === row.current);
      option.toggleAttribute("data-target", isSelected && index === target);
      option.toggleAttribute(
        "data-out",
        hit !== undefined && hit.options.length > 0 && !hit.options.includes(index),
      );
    });
  }

  function renderAction(view: RowView, row: ActionRow, asking: boolean): void {
    const text = (asking && actionById.get(row.id)?.confirm) || row.label;
    if (view.label.textContent !== text) view.label.textContent = text;
    view.el.toggleAttribute("data-asking", asking);
    view.el.setAttribute("aria-label", text);
  }

  function renderHint(): void {
    const row = selectedRow();
    const parts: [key: "enter" | "esc" | "↑↓" | "←→", does: string][] = [];
    let missing = "";
    if (filtering()) {
      if (!row || hits.length === 0) {
        missing = noMatch(input.value.trim());
      } else if (row.kind === "setting") {
        const option =
          target ??
          step(
            row.options.map((_, i) => i),
            row.current,
            1,
          );
        parts.push(["enter", `${row.label}: ${row.options[option]}`]);
      } else {
        parts.push(["enter", row.label]);
      }
      parts.push(["esc", finding ? "back" : "clear"]);
    } else if (confirming) {
      parts.push(["enter", "go ahead"], ["esc", "cancel"]);
    } else {
      parts.push(["↑↓", "move"]);
      parts.push(row?.kind === "action" ? ["enter", "run"] : ["←→", "change"]);
      parts.push(["esc", finding ? "back" : "close"]);
    }
    hint.replaceChildren(
      ...(missing ? [document.createTextNode(missing)] : []),
      ...parts.map(([key, does]) => {
        const part = element("span", "menu-key");
        part.dataset.key = key;
        const name = document.createElement("b");
        const vim = does === "close" ? "q" : vimName(key);
        name.textContent = (vimMoves() && vim) || key;
        part.append(name, ` ${does}`);
        return part;
      }),
    );
  }

  /** A setting the mode has put away is worth naming: it is the likeliest reason for no match. */
  function noMatch(query: string): string {
    const { mode } = settings.get();
    const away = settingRows(settings.get()).filter((row) => !applies(row.id, mode));
    const found = closest(search(away, query));
    return found ? `“${query}” needs ${modesFor(found.row.id)} mode` : `nothing matches “${query}”`;
  }

  function preview(): void {
    const aimed = selected === "theme" && input.value.trim().length > 1 ? target : undefined;
    const shown = hovered ?? aimed;
    const id = shown === undefined ? undefined : THEME_IDS[shown];
    if (id) applyAppearance({ ...settings.get(), theme: id });
    else if (previewing) applyAppearance(settings.get());
    previewing = id !== undefined;
    const now = id ?? settings.get().theme;
    const strip = views.get("theme");
    if (strip) strip.label.dataset.value = now;
    strip?.options.forEach((tile, index) => {
      tile.toggleAttribute("data-shown", THEME_IDS[index] === now);
    });
  }

  function placeCursor(visible: boolean): void {
    const row = views.get(selected)?.el;
    cursor.hidden = !visible || !row;
    if (!visible || !row) return;
    cursor.style.transform = `translate(${row.offsetLeft}px, ${row.offsetTop}px) scaleY(${row.offsetHeight})`;
  }

  /** For keys only: a list that scrolls under a moving mouse is a list that runs away. */
  function follow(): void {
    views.get(selected)?.el.scrollIntoView({ block: "nearest" });
  }

  function say(text: string): void {
    spoken.textContent = text;
  }

  // ── Input ──────────────────────────────────────────────────────────────────

  function onKeydown(event: KeyboardEvent): void {
    event.stopImmediatePropagation();
    if (event.isComposing) return;
    const vim = vimMoves();
    const key = (vim && standsFor(event)) || event.key;
    if (key === "Escape") {
      event.preventDefault();
      if (!event.repeat) back();
      return;
    }
    if (key === "Tab") {
      event.preventDefault();
      move(event.shiftKey ? -1 : 1);
    } else if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      move(key === "ArrowDown" ? 1 : -1);
    } else if (key === "ArrowRight" || key === "ArrowLeft") {
      event.preventDefault();
      confirming = false;
      change(key === "ArrowRight" ? 1 : -1);
    } else if (key === "Enter") {
      event.preventDefault();
      if (event.repeat) return;
      // Nothing was looked for, so there is nothing to choose.
      if (finding && !filtering()) clearFilter();
      else enter();
    } else if (vim && (key === "Home" || key === "End")) {
      event.preventDefault();
      const row = rows.at(key === "Home" ? 0 : -1);
      if (row) select(row.id);
    } else if (vim && key.length === 1) {
      event.preventDefault();
      if (key === "/") find();
      else if (key === "q" && !event.repeat) close();
      else return;
    } else {
      // A space would be an empty filter, and the "/" that started it may still be held. Any other
      // key belongs to the field.
      const stray = key === " " || (finding && event.repeat);
      if (stray && input.value === "") event.preventDefault();
      if (document.activeElement !== input && key.length === 1) input.focus();
      return;
    }
    hovered = undefined;
    if (!dialog.open) return;
    render();
    follow();
  }

  function find(): void {
    confirming = false;
    finding = true;
    // Before the focus, or a phone would not bring up its keyboard.
    input.readOnly = false;
    input.focus();
  }

  const stopKey = (event: KeyboardEvent): void => event.stopImmediatePropagation();

  /** The key that closed the menu may still be held. Its repeats are not meant for the page. */
  function dropRepeats(event: KeyboardEvent): void {
    if (event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
    } else {
      window.removeEventListener("keydown", dropRepeats, true);
    }
  }

  function partAt(event: Event): { row: Row; option: number | undefined } | undefined {
    const el = event.target instanceof Element ? event.target : undefined;
    const row = rows.find((r) => r.id === el?.closest<HTMLElement>("[data-row]")?.dataset.row);
    if (!row) return undefined;
    const option = el?.closest<HTMLElement>("[data-option]")?.dataset.option;
    return { row, option: option === undefined ? undefined : Number(option) };
  }

  input.addEventListener("input", () => {
    filter(input.value);
    render();
    follow();
    const best = selectedRow();
    if (filtering()) say(hits.length > 0 && best ? describe(best) : noMatch(input.value.trim()));
  });

  function describe(row: Row): string {
    return target !== undefined && row.kind === "setting"
      ? `${row.label} ${row.options[target]}, Enter to choose`
      : row.label;
  }

  // The filter keeps the cursor whatever is clicked.
  dialog.addEventListener("pointerdown", (event) => {
    if (event.target !== input) event.preventDefault();
    else if (vimMoves()) {
      find();
      render();
    }
  });
  dialog.addEventListener("mousedown", (event) => {
    if (event.target !== input) event.preventDefault();
  });

  dialog.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const at = partAt(event);
    const tile = at?.row.id === "theme" ? at.option : undefined;
    if (tile === hovered && (!at || at.row.id === selected)) return;
    hovered = tile;
    if (at && at.row.id !== selected) select(at.row.id);
    render();
  });
  dialog.addEventListener("pointerleave", () => {
    if (hovered === undefined) return;
    hovered = undefined;
    render();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      close();
      return;
    }
    const key =
      event.target instanceof Element &&
      event.target.closest<HTMLElement>(".menu-key")?.dataset.key;
    if (key === "esc") back();
    if (key === "enter") {
      enter();
      if (dialog.open) render();
    }
    const at = partAt(event);
    if (!at) return;
    // The second half of a double click must not answer the question the first half asked.
    if (at.row.kind === "action" && event.detail > 1) return;
    if (at.row.id !== selected) select(at.row.id);
    if (at.option === undefined) enter();
    else if (at.row.kind === "setting") {
      set(at.row, at.option);
      clearFilter();
    }
    hovered = undefined;
    if (dialog.open) render();
  });

  // For browsers without `closedby`.
  dialog.addEventListener("cancel", (event) => event.preventDefault());

  settings.watch((next, prev) => {
    if (!dialog.open) return;
    if (next.vim !== prev.vim) finding = next.vim && filtering();
    refreshRows();
    if (filtering()) hits = search(rows, input.value);
    render();
  });

  // Rows move when the sheet is resized. The cursor goes with them.
  new ResizeObserver(() => {
    if (dialog.open) placeCursor(!filtering() || hits.length > 0);
  }).observe(list);

  // ── Open and close ─────────────────────────────────────────────────────────

  function open(at: SettingKey = "theme"): void {
    if (dialog.open) return;
    returnTo = document.activeElement;
    clearFilter();
    confirming = false;
    hovered = undefined;
    selected = at;
    say("");
    refreshRows();
    dialog.showModal();
    // On a touch screen the field would bring up a keyboard that hides the menu.
    if (matchMedia("(pointer: coarse)").matches) dialog.focus();
    else input.focus();
    window.removeEventListener("keydown", dropRepeats, true);
    window.addEventListener("keydown", onKeydown, true);
    window.addEventListener("keyup", stopKey, true);
    window.addEventListener("keypress", stopKey, true);
    render();
    follow();
    onOpen();
  }

  function close(): void {
    if (!dialog.open) return;
    window.removeEventListener("keydown", onKeydown, true);
    window.addEventListener("keydown", dropRepeats, true);
    window.removeEventListener("keyup", stopKey, true);
    window.removeEventListener("keypress", stopKey, true);
    if (previewing) applyAppearance(settings.get());
    previewing = false;
    dialog.close();
    if (returnTo instanceof HTMLElement) returnTo.focus({ preventScroll: true });
    onClose();
  }

  return {
    get isOpen() {
      return dialog.open;
    },
    open,
    close,
  };
}

const rowId = (id: string): string => `menu-row-${id}`;

function element(tag: string, className: string): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  return el;
}

function createRow(row: Row): RowView {
  const el = element("div", "menu-row");
  el.id = rowId(row.id);
  el.dataset.row = row.id;
  el.setAttribute("role", "option");
  const label = element("span", "menu-label");
  label.textContent = row.label;
  el.append(label);
  if (row.kind === "action") return { id: row.id, el, label, options: [] };

  const box = element("span", "menu-options");
  const options = optionsOf(row.id).map((text, index) => {
    const option = row.id === "theme" ? createTile(index) : element("span", "menu-option");
    if (row.id !== "theme") option.textContent = option.dataset.text = text;
    option.dataset.option = String(index);
    return option;
  });
  box.append(...options);
  el.append(box);
  return { id: row.id, el, label, options };
}

/** A theme shows itself as what it is for: a half-typed word, here its own name. */
function createTile(index: number): HTMLElement {
  const id = THEME_IDS[index] ?? "quench";
  const { bg, sub, text, accent } = THEMES[id];
  const tile = element("span", "menu-tile");
  tile.dataset.theme = id;
  tile.style.background = bg;
  tile.style.color = sub;
  const space = id.indexOf(" ");
  const typed = space > 0 ? space : Math.ceil(id.length * 0.55);
  const name = document.createElement("span");
  const done = document.createElement("span");
  done.style.color = text;
  done.textContent = id.slice(0, typed);
  const caret = document.createElement("i");
  caret.style.background = accent;
  const rest = document.createElement("span");
  rest.textContent = id.slice(typed);
  rest.toggleAttribute("data-second", space > 0);
  name.append(done, caret, rest);
  tile.append(name);
  return tile;
}
