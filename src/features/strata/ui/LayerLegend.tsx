import type { Landscape } from "../../../shared/document";

/** Colour legend and per-layer volume bars shared by both slopes. */
export function LayerLegend({ A, B }: { A: Landscape; B: Landscape }) {
  return (
    <div className="layer-legend">
      <span>
        <i className="swatch hard" /> 硬岩
      </span>
      <span>
        <i className="swatch soft" /> 软岩
      </span>
      <span>
        <i className="swatch void" /> 空腔
      </span>
      <span>
        <i className="swatch roof" /> 超限悬挑
      </span>
      <span className="legend-note">
        A {A.strata.capOverhang} 格可悬 / B {B.strata.capOverhang} 格
      </span>
    </div>
  );
}
