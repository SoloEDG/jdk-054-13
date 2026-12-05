import type {
  LayerBand,
  RockKind,
  StrataConfig,
  StrataOrder,
  StrataSettings,
} from "../../../shared/document";

export const DEFAULT_SETTINGS: StrataSettings = {
  // seam = base + cap, so either order is half hard and half soft by thickness.
  thickness: { base: 0.7, seam: 1.1, cap: 0.4 },
  strength: { hard: [1.7, 1.9], soft: [0.3, 0.34] },
  capOverhang: 5,
};

const roles = ["base", "seam", "cap"] as const;

/**
 * The two layer orders share the same thickness plan and swap only which
 * rock kind occupies each role:
 *
 *   A hard-cap : 硬基座 / 软夹层 / 硬盖层
 *   B soft-cap : 软基座 / 硬夹层 / 软盖层
 *
 * Because base + cap = seam, each slope is exactly half hard rock and half
 * soft rock by thickness, so the mean hardness of A and B is equal column by
 * column.
 */
const kindOf: Record<StrataOrder, Record<(typeof roles)[number], RockKind>> = {
  "hard-cap": { base: "hard", seam: "soft", cap: "hard" },
  "soft-cap": { base: "soft", seam: "hard", cap: "soft" },
};

export const ORDER_NAMES: Record<StrataOrder, string> = {
  "hard-cap": "硬盖层压软夹层",
  "soft-cap": "软盖层压硬夹层",
};

export const ORDER_SHORT: Record<StrataOrder, string> = {
  "hard-cap": "A · 硬盖 / 软缝",
  "soft-cap": "B · 软盖 / 硬缝",
};

const roleName = { base: "基座层", seam: "夹层", cap: "盖层" } as const;

export function configFor(order: StrataOrder, settings: StrataSettings): StrataConfig {
  const bands: LayerBand[] = roles.map((role) => {
    const kind = kindOf[order][role];
    const [low, high] = settings.strength[kind];
    return {
      id: role,
      role: roleName[role],
      kind,
      thickness: settings.thickness[role],
      resistanceMin: low,
      resistanceMax: high,
    };
  });
  const cap = bands[bands.length - 1];
  const limit =
    cap.kind === "hard"
      ? Math.max(1, Math.round(settings.capOverhang))
      : Math.max(1, Math.round(settings.capOverhang * 0.45));
  return { order, bands, capOverhang: limit };
}

export function totalThickness(config: StrataConfig) {
  return config.bands.reduce((sum, band) => sum + band.thickness, 0);
}

/** Thickness weighted mean hardness of a whole slope. */
export function averageResistance(config: StrataConfig) {
  const total = totalThickness(config);
  return total > 0
    ? config.bands.reduce(
        (sum, band) => sum + band.thickness * (band.resistanceMin + band.resistanceMax) / 2,
        0,
      ) / total
    : 0;
}

/**
 * Per-cell strength.  The scatter fraction depends on the cell only, never on
 * the rock kind, so swapping the vertical sequence leaves a column's
 * thickness-weighted mean hardness bit-for-bit identical.
 */
export function resistanceAt(config: StrataConfig, cell: number, band: number) {
  const spec = config.bands[band];
  const span = spec.resistanceMax - spec.resistanceMin;
  return spec.resistanceMin + span * noise(cell * 131 + 7919);
}

export function hash(value: string) {
  let seed = 2166136261;
  for (let i = 0; i < value.length; i++) seed = Math.imul(seed ^ value.charCodeAt(i), 16777619);
  return seed >>> 8;
}

export function noise(seed: number) {
  let value = seed >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d) >>> 0;
  value = Math.imul(value ^ (value >>> 12), 0x297a2d39) >>> 0;
  value = (value ^ (value >>> 15)) >>> 0;
  return value / 0xffffffff;
}

/** Thickness-weighted hardness of a full column, for the twin invariant card. */
export function meanHardness(state: { strata: StrataConfig }) {
  return averageResistance(state.strata);
}

export function kindName(kind: RockKind) {
  return kind === "soft" ? "软岩" : "硬岩";
}

export function bandLabel(config: StrataConfig, band: number) {
  const spec = config.bands[band];
  return `${spec.role} · ${kindName(spec.kind)}`;
}
