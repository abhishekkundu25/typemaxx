import type { Settings } from "../../settings/schema.ts";
import type { Store } from "../../settings/store.ts";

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
  open(): void;
  close(): void;
}

export interface MenuOptions {
  readonly settings: Store<Settings>;
  readonly actions: readonly Action[];
  readonly onOpen: () => void;
  readonly onClose: () => void;
}

/** Appends itself to <body>. Owns every key while open, Escape included. */
export function createMenu(_options: MenuOptions): Menu {
  throw new Error("ticket 05");
}
