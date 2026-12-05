import type { Experiment, StrataEvent, Twin } from "../../../shared/document";
import { exportRun } from "../lib/exportRun";
import { ORDER_SHORT } from "../../strata/model/config";

export function ReplayPanel({
  frames,
  cursor,
  seek,
  saved,
  save,
  reset,
  compare,
  time,
  events,
}: {
  frames: Twin[];
  cursor: number;
  seek: (index: number) => void;
  saved?: Experiment;
  save: () => void;
  reset: () => void;
  compare: () => void;
  time: number;
  events: StrataEvent[];
}) {
  const milestones = [...events].sort((a, b) => a.time - b.time).slice(-6).reverse();
  return (
    <section className="replay-panel">
      <h2>
        过程回放 <span>{frames.length} 个时刻 · t = {time.toFixed(1)} h</span>
      </h2>
      <input
        aria-label="回放时刻"
        type="range"
        min="0"
        max={Math.max(0, frames.length - 1)}
        value={Math.min(cursor, frames.length - 1)}
        onChange={(event) => seek(+event.target.value)}
      />
      <div className="actions">
        <button onClick={save} data-testid="save-run">保留本次结果</button>
        <button onClick={reset}>同地形重新降雨</button>
        <button disabled={!saved} onClick={compare}>
          载入保留实验
        </button>
        <button disabled={!saved} onClick={() => saved && exportRun(saved)}>
          下载实验（含层序）
        </button>
      </div>
      <ol className="milestones" aria-label="最近事件">
        {milestones.map((event) => (
          <li key={`${event.slope}-${event.id}`} className={event.kind}>
            <b>
              {ORDER_SHORT[event.slope === "A" ? "hard-cap" : "soft-cap"].slice(0, 3)} {event.kind === "collapse" ? "崩落" : "跌水"}
            </b>
            <span>{event.time.toFixed(1)} h</span>
            <span>{event.detail}</span>
          </li>
        ))}
      </ol>
      <p>回放按整帧重绘，层序与层界随帧保存；下载文件同样带有每层的真实厚度与界面。</p>
    </section>
  );
}
