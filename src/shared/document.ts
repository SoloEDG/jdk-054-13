export type Field = number[];
export type RockKind = "soft" | "hard";
export type StrataOrder = "hard-cap" | "soft-cap";
export type SlopeId = "A" | "B";
export type ViewMode = "surface" | "strata" | "water" | "flow";

/** One sedimentary band; bands are stored bottom -> top. */
export type LayerBand = {
  id: "base" | "seam" | "cap";
  /** Role in the sequence: 基座层 / 夹层 / 盖层. */
  role: string;
  kind: RockKind;
  /** Nominal column thickness; both layer orders share this triple. */
  thickness: number;
  /** Column resistance is sampled inside this range. */
  resistanceMin: number;
  resistanceMax: number;
};

export type StrataConfig = {
  order: StrataOrder;
  bands: LayerBand[];
  /** Largest unsupported roof span, in cells, a hard cap may carry. */
  capOverhang: number;
};

/** Layer thickness / strength settings shared by the twin slopes. */
export type StrataSettings = {
  thickness: { base: number; seam: number; cap: number };
  strength: { hard: [number, number]; soft: [number, number] };
  capOverhang: number;
};

export type StrataEvent = {
  id: number;
  time: number;
  kind: "waterfall" | "collapse";
  slope: SlopeId;
  cell: number;
  band: number;
  volume: number;
  detail: string;
};

export type Landscape = {
  size: number;
  /** Non-erodible basement under the sedimentary stack. */
  base: Field;
  /** Cell-major remaining rock thickness, one entry per band (bottom -> top). */
  thickness: Field;
  /** Cell-major original rock thickness, frozen at build time. */
  original: Field;
  /** Cell-major absolute top of each band: the true layer boundary. */
  top: Field;
  /** Cell-major hollow under a still-hanging cap. */
  void: Field;
  /** Cell-major movable debris that collapsed from a roof. */
  loose: Field;
  /** Visible surface: rock top plus any hollow plus debris. */
  bed: Field;
  /** Cell-major rock removed by the river, by band (cumulative). */
  eroded: Field;
  /** Cell-major rock taken by the excavation brush, by band (cumulative). */
  excavated: Field;
  /** Cell-major rock added by the raise brush, by band (cumulative). */
  added: Field;
  /** Cell-major roof material that failed into movable blocks, by band. */
  broken: Field;
  /** Band open at the surface, -1 when bare basement shows. */
  exposed: Field;
  /** Wall-clock of the first waterfall and first collapse, for the timeline. */
  milestones: { waterfall: number; collapse: number };
  /** Cell-major bitmask of bands whose first incision has been logged. */
  notes: Field;
  /** Cell-major hollow depth at the end of the previous step (for events). */
  hollowBefore: Field;
  /** Milestone values; 0 means the milestone has not fired yet. */
  firsts: Record<string, number | undefined>;
  strata: StrataConfig;
  events: StrataEvent[];
  water: Field;
  /** Total suspended load per cell (sum of `load` across bands). */
  sediment: Field;
  /** Cell-major suspended load composition, one entry per band. */
  load: Field;
  /** Aggregate band material that has left the model through the outlet. */
  carried: Field;
  plants: Field;
  flow: Field;
  time: number;
  rainIn: number;
  outWater: number;
  outSediment: number;
};

export type Weather = { rain: number; evaporation: number };

export type Twin = { A: Landscape; B: Landscape; time: number };

export type Experiment = {
  name: string;
  initial: Twin;
  frames: Twin[];
  weather: Weather;
  settings: StrataSettings;
};

export type Brush = "raise" | "lower" | "plant" | "clear";

/** Where the excavation brush bites: the ground surface, or the seam under a cap. */
export type DigMode = "surface" | "seam";

export type SelectedCell = { slope: SlopeId; cell: number };
