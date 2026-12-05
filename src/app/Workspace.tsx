import { useState } from "react";
import type { Brush, DigMode, SlopeId, Twin, ViewMode } from "../shared/document";
import { StrataCanvas, StrataPanel, ProfilePanel, StrataSettingsPanel, inspectCell, featuredCell, scanRoofs } from "../features/strata";
import type { Stroke } from "../features/strata/ui/StrataCanvas";
import { twinInvariants } from "../features/strata/model/verify";
import { LayerLegend } from "../features/strata/ui/LayerLegend";
import { EventTimeline } from "../features/strata/ui/EventTimeline";
import { SectionStrip } from "../features/strata/ui/SectionStrip";
import { RainfallPanel } from "../features/rainfall";
import { RiverPanel, BudgetPanel } from "../features/river";
import { VegetationPanel } from "../features/vegetation";
import { ReplayPanel } from "../features/replay";
import { useExperiment } from "./useExperiment";

const VIEWS: { id: ViewMode; label: string }[] = [
  { id: "surface", label: "地表" },
  { id: "strata", label: "地层剖面" },
  { id: "water", label: "积水" },
  { id: "flow", label: "流路" },
];

export function Workspace() {
  const experiment = useExperiment();
  const { settings, initial, frames, cursor, saved, state, running } = experiment;
  const [view, setView] = useState<ViewMode>("strata");
  const [tool, setTool] = useState<Brush>("lower");
  const [radius, setRadius] = useState(5);
  const [digMode, setDigMode] = useState<DigMode>("seam");
  const [pick, setPick] = useState<{ slope: SlopeId; cell: number }>({ slope: "A", cell: 0 });
  const [lastStroke, setLastStroke] = useState<{ slope: SlopeId; volume: number[] } | null>(null);
  const [manualPick, setManualPick] = useState(false);
  const savedFrame = saved?.frames[Math.min(experiment.savedAt, saved.frames.length - 1)];
  // Until the user clicks, follow the most interesting column (deepest hollow,
  // else the most intact cap) so the inspector is never empty of meaning.
  const focus = manualPick ? pick : featuredCell(state.A, "A");
  const sample = inspectCell(state[focus.slope], focus.slope, focus.cell);

  const canEdit = !running && cursor === frames.length - 1;
  const stroke = canEdit ? { radius, tool, mode: digMode } : undefined;

  /** Pointer stroke from either slope: select the cell, then brush or dig it. */
  function onStroke(action: Stroke) {
    setManualPick(true);
    setPick({ slope: action.slope, cell: action.cell });
    if (action.tool === "lower") {
      const outcome = experiment.dig(action);
      if (outcome) setLastStroke({ slope: action.slope, volume: outcome.byBand });
    } else if (action.tool === "raise" || action.tool === "plant" || action.tool === "clear") {
      experiment.paint(action);
    }
  }

  return (
    <div className="erosion-app">
      <header>
        <div>
          <span className="eyebrow">STRATA · ROOF · TWIN SLOPES</span>
          <h1>
            层序与掏空 <span>同高同硬度 · 反向层序的双坡实验</span>
          </h1>
        </div>
        <div className="actions">
          <button onClick={experiment.step} disabled={running || cursor !== frames.length - 1}>
            推进一步
          </button>
          <button
            className="primary"
            disabled={cursor !== frames.length - 1}
            onClick={experiment.toggle}
          >
            {running ? "暂停降雨" : "开始降雨"}
          </button>
        </div>
      </header>

      <main className="erosion-layout">
        <aside>
          <section>
            <h2>地层配置</h2>
            <div className="view-switch segmented">
              {VIEWS.map((item) => (
                <button
                  key={item.id}
                  aria-pressed={view === item.id}
                  onClick={() => setView(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="hint">
              剖面按真实层界绘制：深色为顶板下空腔，赭色虚线为笔刷落点。点格子查剖面，拖动作笔刷。
            </p>
          </section>
          <StrataSettingsPanel settings={settings} update={experiment.setSettings} disabled={running} />
          <StrokeReadout stroke={lastStroke} state={state} />
          <section>
            <h2>开挖与塑形</h2>
            <div className="segmented">
              <button aria-pressed={tool === "lower"} onClick={() => setTool("lower")}>
                开挖
              </button>
              <button aria-pressed={tool === "raise"} onClick={() => setTool("raise")}>
                抬高基岩
              </button>
              <button aria-pressed={tool === "plant"} onClick={() => setTool("plant")}>
                种草
              </button>
              <button aria-pressed={tool === "clear"} onClick={() => setTool("clear")}>
                除草
              </button>
            </div>
            <label>
              笔刷半径 <output>{radius} 格</output>
              <input
                aria-label="笔刷半径"
                type="range"
                min="2"
                max="10"
                value={radius}
                onChange={(event) => setRadius(+event.target.value)}
              />
            </label>
            <div className="segmented">
              <button aria-pressed={digMode === "seam"} onClick={() => setDigMode("seam")}>
                掏软夹层
              </button>
              <button aria-pressed={digMode === "surface"} onClick={() => setDigMode("surface")}>
                只挖地表
              </button>
            </div>
            <p>“掏软夹层”可越过盖层向里挖，形成空腔；按体积实时记账。</p>
            <button className="subtle" onClick={experiment.fresh}>
              重建双坡
            </button>
          </section>
          <RainfallPanel weather={experiment.weather} update={experiment.setWeather} />
          <VegetationPanel
            tool={tool}
            choose={setTool}
            A={state.A}
            B={state.B}
          />
        </aside>

        <div className="landscape-center">
          <div className="canvas-heading">
            <strong>双坡对照 · 同一场雨</strong>
            <span>t = {state.time.toFixed(1)} h</span>
          </div>
          <LayerLegend A={state.A} B={state.B} />
          <div className="twin-stage">
            {(["A", "B"] as SlopeId[]).map((slope) => (
              <figure key={slope}>
                <StrataCanvas
                  state={state[slope]}
                  view={view}
                  seed={slope === "A" ? 7 : 19}
                  slope={slope}
                  inspect={focus.slope === slope ? focus.cell : null}
                  stroke={stroke}
                  brush={focus.slope === slope && manualPick ? { cell: focus.cell, radius } : null}
                  onStroke={onStroke}
                  label={`坡面 ${slope}，可点击查看剖面`}
                />
                <figcaption>
                  <b>{slope}</b> · {state[slope].strata.order === "hard-cap" ? "硬盖压软缝" : "软盖压硬缝"} · 崩落{" "}
                  {state[slope].events.filter((event) => event.kind === "collapse").length} · 跌水{" "}
                  {state[slope].events.filter((event) => event.kind === "waterfall").length}
                </figcaption>
              </figure>
            ))}
          </div>
          <TwinBanner invariants={twinInvariants(initial, state)} />
          <EventTimeline twin={state} />
          <h3 className="section-head" onClick={undefined}>
            真实地层剖面 · 第 {Math.floor(focus.cell / state.A.size)} 行
          </h3>
          <div className="section-strips">
            <SectionStrip state={state.A} row={Math.floor(focus.cell / state.A.size)} slope="A" pick={focus.cell} onPick={(cell) => { setManualPick(true); setPick({ slope: "A", cell }); }} />
            <SectionStrip state={state.B} row={Math.floor(focus.cell / state.B.size)} slope="B" pick={focus.cell} onPick={(cell) => { setManualPick(true); setPick({ slope: "B", cell }); }} />
          </div>
          <div className="twin-cards">
            <StrataPanel slope="A" state={state.A} peakSpan={peakSpan(state.A)} />
            <StrataPanel slope="B" state={state.B} peakSpan={peakSpan(state.B)} />
          </div>
          {savedFrame && (
            <div className="twin-stage saved">
              <div className="saved-label">
                保留实验 · {saved!.name} · {savedFrame.time.toFixed(1)} h · {saved!.settings.capOverhang} 格可悬
              </div>
              {(["A", "B"] as SlopeId[]).map((slope) => (
                <figure key={slope}>
                  <StrataCanvas
                    state={savedFrame[slope]}
                    view={view}
                    seed={slope === "A" ? 7 : 19}
                    inspect={null}
                    label={`保留 ${slope}`}
                  />
                  <figcaption>保留实验 {slope} · {savedFrame.time.toFixed(1)} h</figcaption>
                </figure>
              ))}
            </div>
          )}
          <ReplayPanel
            frames={frames}
            cursor={cursor}
            seek={experiment.seek}
            saved={saved}
            save={experiment.save}
            reset={experiment.reset}
            compare={experiment.recall}
            time={state.time}
            events={[...state.A.events, ...state.B.events]}
          />
        </div>

        <aside>
          <ProfilePanel sample={sample} roofLimit={state[focus.slope].strata.capOverhang} />
          <BudgetPanel twin={state} pick={focus} />
          <RiverPanel state={state} pick={focus} />
          <section>
            <h2>双坡不变条件</h2>
            <dl>
              <div>
                <dt>初始地表均高 A / B</dt>
                <dd>
                  <span data-testid="surface-mean-a">{averageRow(initial.A).toFixed(6)}</span> /{" "}
                  <span data-testid="surface-mean-b">{averageRow(initial.B).toFixed(6)}</span>
                </dd>
              </div>
              <div>
                <dt>层均硬度 A / B</dt>
                <dd>
                  <span data-testid="mean-hardness-a">{meanHardness(initial.A).toFixed(6)}</span> /{" "}
                  <span data-testid="mean-hardness-b">{meanHardness(initial.B).toFixed(6)}</span>
                </dd>
              </div>
              <div>
                <dt>网格</dt>
                <dd>64 × 64</dd>
              </div>
              <div>
                <dt>出流</dt>
                <dd>南侧自由出流</dd>
              </div>
            </dl>
          </section>
        </aside>
      </main>
    </div>
  );
}

function TwinBanner({
  invariants,
}: {
  invariants: ReturnType<typeof twinInvariants>;
}) {
  const matched =
    invariants.maxHeightDelta < 1e-9 && invariants.hardnessDelta < 1e-9;
  return (
    <div className={matched ? "twin-banner ok" : "twin-banner"}>
      <span data-testid="height-delta">高差 {invariants.maxHeightDelta.toExponential(1)}</span>
      <span data-testid="hardness-delta">硬度差 {invariants.hardnessDelta.toExponential(1)}</span>
      <span data-testid="residual-a">A 残差 {invariants.residualA.toExponential(1)}</span>
      <span data-testid="residual-b">B 残差 {invariants.residualB.toExponential(1)}</span>
      <em>{matched ? "初始表面与层均硬度逐格一致" : "初始条件已被笔刷修改"}</em>
    </div>
  );
}

function StrokeReadout({
  stroke,
  state,
}: {
  stroke: { slope: SlopeId; volume: number[] } | null;
  state: Twin;
}) {
  if (!stroke) {
    return (
      <section className="stroke-readout">
        <h2>笔刷记账</h2>
        <p>每次落笔都更新该层体积；拖过“掏软夹层”会累计空腔体积。</p>
      </section>
    );
  }
  const slope = state[stroke.slope];
  return (
    <section className="stroke-readout">
      <h2>
        笔刷记账 <span>坡面 {stroke.slope}</span>
      </h2>
      <dl className="compact">
        {stroke.volume.map((value, band) => {
          const spec = slope.strata.bands[band];
          return (
            <div key={spec.id}>
              <dt>
                {spec.role} · {spec.kind === "hard" ? "硬" : "软"}
              </dt>
              <dd>+{value.toFixed(4)}</dd>
            </div>
          );
        })}
        <div>
          <dt>本笔挖走</dt>
          <dd data-testid="stroke-volume">{stroke.volume.reduce((sum, value) => sum + value, 0).toFixed(4)}</dd>
        </div>
      </dl>
    </section>
  );
}

function peakSpan(state: Twin["A"]) {
  return scanRoofs(state, state.strata.capOverhang).maxSpan;
}

function averageRow(state: Twin["A"]) {
  return state.bed.reduce((sum, value) => sum + value, 0) / state.bed.length;
}

function meanHardness(state: Twin["A"]) {
  let weight = 0;
  let height = 0;
  const bands = state.strata.bands.length;
  for (let index = 0; index < state.size * state.size; index++) {
    for (let band = 0; band < bands; band++) {
      const thickness = state.thickness[index * bands + band];
      if (thickness <= 0) continue;
      const spec = state.strata.bands[band];
      weight += thickness * (spec.resistanceMin + spec.resistanceMax) / 2;
      height += thickness;
    }
  }
  return height > 0 ? weight / height : 0;
}
