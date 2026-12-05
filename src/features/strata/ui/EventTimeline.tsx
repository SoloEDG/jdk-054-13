import type { Twin } from "../../../shared/document";

/**
 * Side-by-side milestone timeline: the two slopes start from identical
 * surfaces and hardness, so the divergence here is caused by the layer order
 * alone.  First waterfall and first roof failure are called out explicitly.
 */
export function EventTimeline({ twin }: { twin: Twin }) {
  const rows = [
    {
      key: "waterfall",
      label: "首次跌水",
      A: twin.A.milestones.waterfall,
      B: twin.B.milestones.waterfall,
    },
    {
      key: "collapse",
      label: "首次崩落",
      A: twin.A.milestones.collapse,
      B: twin.B.milestones.collapse,
    },
  ];
  const span = Math.max(1, ...rows.flatMap((row) => [row.A, row.B]));
  return (
    <section className="timeline-panel">
      <h2>
        事件时刻 <span>同雨后分叉</span>
      </h2>
      {rows.map((row) => (
        <div key={row.key} className="timeline-row">
          <label>{row.label}</label>
          <div className="timeline-track">
            <span className="track-a" style={{ left: `${(row.A / span) * 100}%` }}>
              <b>A</b> {row.A ? `${row.A.toFixed(1)}h` : "—"}
            </span>
            <span className="track-b" style={{ left: `${(row.B / span) * 100}%` }}>
              <b>B</b> {row.B ? `${row.B.toFixed(1)}h` : "—"}
            </span>
          </div>
        </div>
      ))}
      <p data-testid="divergence">
        {deltaText(rows[0])} {deltaText(rows[1])}
      </p>
    </section>
  );
}

function deltaText(row: { label: string; A: number; B: number }) {
  if (!row.A || !row.B) return `${row.label}：仍有坡面未发生；`;
  const diff = Math.abs(row.A - row.B);
  return `${row.label}相差 ${diff.toFixed(1)} h；`;
}
