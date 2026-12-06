// Grid geometry shared by the engine. The inline script in Cave.astro computes the same numbers before
// first paint so CSS can lay out the column, cave and panel on whole cells; keep the two in sync.

/** Cell size in CSS pixels. Change it here and in Cave.astro's inline script. */
export const CELL = 40;
/** Text column width in cells (also `--col-cells` in global.css). */
export const COLUMN_CELLS = 8;

export interface Geometry {
  cell: number;
  cols: number;
  rows: number;
  /** Pixel offset of cell (0, 0); the grid is centred, so leftover pixels split evenly. */
  ox: number;
  oy: number;
  /** The cave occupies cells x ∈ [x0, x1), y ∈ [y0, y1). */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Width of a level-2 panel in cells. */
  l2: number;
}

export function geometry(w = innerWidth, h = innerHeight): Geometry {
  const cols = Math.floor(w / CELL);
  const rows = Math.floor(h / CELL);
  return {
    cell: CELL,
    cols,
    rows,
    ox: (w - cols * CELL) / 2,
    oy: (h - rows * CELL) / 2,
    x0: COLUMN_CELLS + 1,
    x1: cols - 1,
    y0: 1,
    y1: rows - 1,
    l2: Math.max(6, Math.min(12, cols - 13)),
  };
}

/** Leftmost cell column of the panel at a given level (the panel always ends at x1). */
export function panelLeft(g: Geometry, level: number): number {
  if (level >= 3) return g.x0;
  if (level === 2) return g.x1 - g.l2;
  return g.x1;
}

export function applyCssVars(g: Geometry) {
  const s = document.documentElement.style;
  s.setProperty('--ox', `${g.ox}px`);
  s.setProperty('--oy', `${g.oy}px`);
  s.setProperty('--cols', String(g.cols));
  s.setProperty('--rows', String(g.rows));
  s.setProperty('--l2', String(g.l2));
}
