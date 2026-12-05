import type { Landscape, SlopeId, Twin } from "../../../shared/document";
import { bandName } from "../../strata/lib/engine";
import { slopeStats } from "../../strata/model/stats";
import { solidLedger } from "../lib/budget";

/**
 * Which material each slope has lost, and what it is still carrying.  The
 * ledger is read straight from the simulation, so a soft seam that never came
 * to the surface shows zero contribution until the cap above it fails.
 */
export function RiverPanel({
  state,
  pick,
}: {
  state: Twin;
  pick: { slope: SlopeId; cell: number };
}) {
  return (
    <section>
      <h2>
        地层账本 <span>{pick.slope} 坡</span>
      </h2>
      <dl>
        {state[pick.slope].strata.bands.map((band, index) => {
          const ledger = solidLedger(state[pick.slope]);
          const stats = slopeStats(state[pick.slope]);
          const lost =
            stats.eroded[index] + stats.excavated[index] + stats.broken[index];
          return (
            <div key={band.id}>
              <dt>
                {band.role} · {band.kind === "hard" ? "硬" : "软"}
              </dt>
              <dd>
                {lost.toFixed(1)} / {ledger.planned[index].toFixed(0)}
              </dd>
            </div>
          );
        })}
        <div>
          <dt>出流料</dt>
          <dd>{solidLedger(state[pick.slope]).carried.reduce((sum, value) => sum + value, 0).toFixed(2)}</dd>
        </div>
      </dl>
      <p>被带走的料按层记账：{bandName(state[pick.slope], state[pick.slope].strata.bands.length - 1)}与{bandName(state[pick.slope], 1)}分开统计。</p>
    </section>
  );
}
