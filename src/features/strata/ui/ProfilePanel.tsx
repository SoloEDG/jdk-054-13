import type { CellInspect } from "../lib/inspect";

/**
 * True side profile of the selected column: every band drawn to scale with
 * its real boundary elevations, the hollow under a hanging cap, and the
 * debris that the river has not yet carried away.
 */
export function ProfilePanel({
  sample,
  roofLimit,
}: {
  sample: CellInspect | null;
  /** Hard-cap overhang limit for the selected slope. */
  roofLimit: number;
}) {
  if (!sample) {
    return (
      <section className="profile-panel">
        <h2>柱状剖面</h2>
        <p>点击任一坡面格子，查看真实层界、出露层位与悬挑范围。</p>
      </section>
    );
  }
  const order = [...sample.bands].reverse();
  const top = Math.max(...sample.bands.map((band) => band.top), sample.capDeck);
  const floor = sample.bands[0].bottom;
  const scale = (value: number) => `${(value / Math.max(0.001, top - floor)) * 100}%`;

  return (
    <section className="profile-panel">
      <h2>
        柱状剖面
        <span>
          x {sample.x} · y {sample.y} · 坡面 {sample.slope}
        </span>
      </h2>
      <div className="profile-stack" role="img" aria-label="柱状剖面">
        {sample.loose > 0.02 && (
          <div className="profile-band debris" style={{ height: `${Math.min(24, sample.loose * 30)}%` }}>
            <span>可搬碎块 {sample.loose.toFixed(2)}</span>
          </div>
        )}
        {sample.hollow > 0.02 && (
          <div className="profile-gap" style={{ height: `${Math.min(30, sample.hollow * 22)}%` }}>
            <span>顶板下空腔 {sample.hollow.toFixed(2)}</span>
          </div>
        )}
        {order.map((band) => (
          <div
            key={band.band}
            className={`profile-band ${band.kind}${band.exposed ? " exposed" : ""}`}
            style={{ height: scale(band.remaining) }}
            title={`${band.role} ${band.kind === "hard" ? "硬岩" : "软岩"} ${band.remaining.toFixed(2)}`}
          >
            <span>
              {band.role} {band.kind === "hard" ? "硬" : "软"} {band.remaining.toFixed(2)}
            </span>
            {band.broken > 0.005 && <em>崩 {band.broken.toFixed(2)}</em>}
            {band.eroded > 0.005 && <em>冲 {band.eroded.toFixed(2)}</em>}
            {band.excavated > 0.005 && <em>挖 {band.excavated.toFixed(2)}</em>}
          </div>
        ))}
      </div>
      <dl>
        <div>
          <dt>出露层</dt>
          <dd>{sample.openBand < 0 ? "基岩" : `第 ${sample.openBand + 1} 层`}</dd>
        </div>
        <div>
          <dt>真实层界</dt>
          <dd>
            {sample.bands.map((band) => band.bottom.toFixed(2)).join(" / ")} / {top.toFixed(2)}
          </dd>
        </div>
        <div>
          <dt>剩余柱硬度</dt>
          <dd>{sample.hardness.toFixed(2)}</dd>
        </div>
        <div>
          <dt>悬挑跨度</dt>
          <dd className={sample.roofSpan > roofLimit ? "warning" : ""}>
            {sample.roofSpan} / 允许 {roofLimit} 格
          </dd>
        </div>
        <div>
          <dt>顶板状态</dt>
          <dd>{sample.failingRoof ? "已超限，本步崩落" : sample.hollow > 0.02 ? "悬空但尚可支撑" : "落地支撑"}</dd>
        </div>
      </dl>
      <p>悬空格以下各层仍按体积记账；只有出水口带走的料才计入搬运。</p>
    </section>
  );
}
