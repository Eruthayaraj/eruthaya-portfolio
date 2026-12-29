/** Pillar layouts: the hero swell field and the three asset-class clusters. */
import { SCENE } from '../constants';

export const CLUSTER_SPACING = 16;
export const CLUSTER_X: readonly number[] = [-CLUSTER_SPACING, 0, CLUSTER_SPACING];

/** Index order matches the page: equity, debt, hybrid. */
export const CLUSTER_TINTS: readonly number[] = [0xf2a516, 0x5b8fe0, 0xffd98a];

export interface Pillar {
  readonly fieldX: number;
  readonly fieldZ: number;
  readonly clusterX: number;
  readonly clusterZ: number;
  readonly cluster: number;
  /** True when the pillar behaves like equity (hybrid interleaves both kinds). */
  readonly jagged: boolean;
  readonly fieldHeight: number;
  readonly clusterHeight: number;
  readonly width: number;
  readonly phase: number;
  /** Stagger for the intro rise and the regrouping, 0..1. */
  readonly delay: number;
}

const FIELD_WIDTH = 46;
const FIELD_DEPTH = 24;
const CLUSTER_SIZE = 10;

/** Small seeded generator so the composition is identical on every visit. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

export function buildPillars(count: number): Pillar[] {
  const random = seeded(1100);
  const columns = Math.round(Math.sqrt(count * (FIELD_WIDTH / FIELD_DEPTH)));
  const rows = Math.ceil(count / columns);
  const perCluster = Math.ceil(count / SCENE.clusterCount);
  const side = Math.ceil(Math.sqrt(perCluster));
  const cell = CLUSTER_SIZE / side;

  return Array.from({ length: count }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const fieldX = (column / (columns - 1) - 0.5) * FIELD_WIDTH + (random() - 0.5) * 0.45;
    const fieldZ = (row / Math.max(1, rows - 1) - 0.5) * FIELD_DEPTH + (random() - 0.5) * 0.45;

    // Left third of the field travels to the left cluster, and so on, so paths do not cross.
    const cluster = Math.min(SCENE.clusterCount - 1, Math.floor((column / columns) * SCENE.clusterCount));
    const slot = Math.floor(index / SCENE.clusterCount);
    const gridX = slot % side;
    const gridZ = Math.floor(slot / side);
    const clusterX = (CLUSTER_X[cluster] ?? 0) + (gridX - (side - 1) / 2) * cell;
    const clusterZ = (gridZ - (side - 1) / 2) * cell;

    // Heights are independent of position on purpose: no shape here may read as a rising trend.
    const interleaved = (gridX + gridZ) % 2 === 0;
    const jagged = cluster === 0 || (cluster === 2 && interleaved);
    const clusterHeight = jagged ? 0.6 + random() ** 1.7 * 5.4 : 1.15 + random() * 0.12;

    return {
      fieldX,
      fieldZ,
      clusterX,
      clusterZ,
      cluster,
      jagged,
      fieldHeight: 0.25 + random() ** 3 * 1.9,
      clusterHeight,
      width: cell * (0.5 + random() * 0.14),
      phase: random() * Math.PI * 2,
      delay: random(),
    };
  });
}
