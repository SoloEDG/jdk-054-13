import type { Landscape, SlopeId } from "../../../shared/document";
import { ORDER_NAMES, ORDER_SHORT } from "../model/config";
import { slopeStats } from "../model/stats";

/**
 * Twin slope card: shows the layer sequence, the matching mean hardness, and
 * the live ledger of which layer supplied each kind of removed material.
 */
export function StrataPanel({
  slope,
  state,
  peakSpan,
}: {
  slope: SlopeId;
  state: Landscape;
  peakSpan: number;
}) {
  const stats = slopeStats(state);
  const bands = state.strata.bands;
  return (
    <section className="strata-card">
      <h2>
        {ORDER_SHORT[state.strata.order]}
        <span>{state.strata.order === "hard-cap" ? "A" : "B"} 坡</span>
      </h2>
      <p className="strata-order">{ORDER_NAMES[state.strata.order]}</p>
      <ul className="band-list">
        {[...bands].reverse().map((band, index) => {
          const slot = bands.length - 1 - index;
          return (
            <li key={band.id}>
              <i
                className={band.kind}
                style={{ opacity: Math.max(0.25, 0.3 + Math.min(1, stats.remaining[slot] / Math.max(1, band.thickness * 4096)) * 0.7) }}
              />
              <span>
                {band.role}
                <small>{band.kind === "hard" ? "硬岩" : "软岩"}</small>
              </span>
              <b>{stats.remaining[slot].toFixed(1)}</b>
            </li>
          );
        })}
      </ul>
      <dl className="compact">
        <div>
          <dt>层均硬度</dt>
          <dd data-testid={`hardness-${slope}`}>{stats.hardness.toFixed(3)}</dd>
        </div>
        <div>
          <dt>地表均高</dt>
          <dd>{stats.surface.toFixed(3)}</dd>
        </div>
        <div>
          <dt>盖层存留</dt>
          <dd>{stats.capCells} 格</dd>
        </div>
        <div>
          <dt>悬空格 / 空腔</dt>
          <dd>
            {stats.hollowCells} · {stats.hollowVolume.toFixed(2)}
          </dd>
        </div>
        <div>
          <dt>最大悬挑</dt>
          <dd className={peakSpan > state.strata.capOverhang ? "warning" : ""}>
            {peakSpan} / {state.strata.capOverhang} 格
          </dd>
        </div>
        <div>
          <dt>跌水 / 崩落</dt>
          <dd data-testid={`events-${slope}`}>
            {stats.waterfalls} / {stats.collapses}
          </dd>
        </div>
      </dl>
      <p>
        盖层沿 <i className="swatch hard" /> 硬岩 <i className="swatch soft" /> 软岩；数值为剩余体积。
      </p>
    </section>
  );
}
