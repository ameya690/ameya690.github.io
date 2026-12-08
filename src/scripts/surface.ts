// What fills the hero cells. The flip engine (field.ts) asks a surface to advance and to draw one cell,
// flat or squashed mid-flip, so any surface can turn into a panel. Implementations: tiles.ts, thread.ts.
// (The video hero isn't a Surface: it plays in a real <video> under a transparent canvas.)

export interface Surface {
  /** Lay out cols × rows cells of `cell` px; coordinates are measured from the hero's top-left corner. */
  resize(cols: number, rows: number, cell: number): void;
  /**
   * Advance by `dt` ms. `cursor` is in hero coordinates (or null); `hidden(i)` says cell i is under a
   * panel, so it shouldn't react. Returns whether anything is still changing.
   */
  step(dt: number, cursor: { x: number; y: number } | null, hidden?: (i: number) => boolean): boolean;
  /** Draw cell i centred at (cx, cy), squashed horizontally to `sx` (1 = flat). */
  draw(ctx: CanvasRenderingContext2D, i: number, cx: number, cy: number, sx?: number): void;
  /** A click (desktop) or tap (phone) at a point in hero coordinates. */
  pin(x: number, y: number): void;
  /** Double-click: start over. */
  clear(): void;
  /** Lay everything in by itself, for screens without hover. */
  reveal(stagger?: number): void;
  /** Whether the visitor has interacted yet (the hint fades once they have). */
  readonly touched: boolean;
  /** Text for the hint line. */
  readonly hint: string;
  readonly length: number;
}
