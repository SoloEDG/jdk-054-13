import type { Landscape, SlopeId, Twin } from "../../../shared/document";
import { solidLedger } from "../lib/budget";

/**
 * Water budget and per-layer solid budget.  The solid rows are the test that
 * nothing evaporates: rock -> debris -> load -> carried, band by band.
 */
export function BudgetPanel({
  twin,
  pick,
}: {
  twin: Twin;
  pick: { slope: SlopeId; cell: number };
}) {
  return <BudgetRows twin={twin} pick={pick} />;
}

export function BudgetRows({ twin, pick }: { twin: Twin; pick: { slope: SlopeId; cell: number } }) {
  const ledger = solidLedger(twin[pick.slope]);
  const water = waterOf(twin);
  return (
    <section>
      <h2>
        水沙账本 <span>坡面 {pick.slope}</span>
      </h2>
      <dl>
        <div>
          <dt>降雨总量</dt>
          <dd data-testid="rain-in">
            {(twin.A.rainIn / 1000).toFixed(2)} / {(twin.B.rainIn / 1000).toFixed(2)} k
          </dd>
        </div>
        <div>
          <dt>坡面存水</dt>
          <dd data-testid="water">{water.toFixed(2)}</dd>
        </div>
        <div>
          <dt>出流</dt>
          <dd>{twin[pick.slope].outWater.toFixed(2)}</dd>
        </div>
        <div>
          <dt>悬浮搬运</dt>
          <dd data-testid="sediment">{suspended(twin[pick.slope]).toFixed(2)}</dd>
        </div>
        <div>
          <dt>已出流固体</dt>
          <dd>{ledger.carried.reduce((sum, value) => sum + value, 0).toFixed(2)}</dd>
        </div>
        <div>
          <dt>固体守恒残差</dt>
          <dd data-testid="mass-error" className={Math.abs(ledger.totalResidual) > 0.5 ? "warning" : "success"}>
            {ledger.totalResidual.toExponential(1)}
          </dd>
        </div>
      </dl>
      <table className="ledger">
        <thead>
          <tr>
            <th>层</th>
            <th>在位</th>
            <th>已崩</th>
            <th>已冲</th>
            <th>已挖</th>
            <th>出流</th>
          </tr>
        </thead>
        <tbody>
          {ledger.planned.map((_, band) => {
            const state = twin[pick.slope];
            return (
              <tr key={band}>
                <td>{state.strata.bands[band].role}</td>
                <td>{ledger.stored[band].toFixed(1)}</td>
                <td>{ledger.sources.broken[band].toFixed(1)}</td>
                <td>{ledger.sources.eroded[band].toFixed(1)}</td>
                <td>{ledger.sources.excavated[band].toFixed(1)}</td>
                <td>{ledger.carried[band].toFixed(1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>各行按层核算；残差应停在舍入误差，说明没有把未出露的软岩当成表面冲走。</p>
    </section>
  );
}

function suspended(state: Landscape) {
  return state.sediment.reduce((sum, value) => sum + value, 0);
}

function waterOf(twin: Twin) {
  let total = 0;
  for (const slope of [twin.A, twin.B]) total += slope.water.reduce((sum, value) => sum + value, 0);
  return total;
}
