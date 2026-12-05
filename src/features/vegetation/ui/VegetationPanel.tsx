import type { Brush, Landscape } from "../../../shared/document";
import { vegetationCoverage } from "../lib/coverage";
import { resistanceField } from "../model/resistance";

export function VegetationPanel({
  tool,
  choose,
  A,
  B,
}: {
  tool: Brush;
  choose: (tool: Brush) => void;
  A: Landscape;
  B: Landscape;
}) {
  const coverA = vegetationCoverage(A.plants) * 100;
  const coverB = vegetationCoverage(B.plants) * 100;
  void resistanceField;
  return (
    <section>
      <h2>
        植被配置
        <span>
          A {coverA.toFixed(1)}% · B {coverB.toFixed(1)}%
        </span>
      </h2>
      <div className="segmented">
        <button aria-pressed={tool === "plant"} onClick={() => choose("plant")}>
          种植草坡
        </button>
        <button aria-pressed={tool === "clear"} onClick={() => choose("clear")}>
          移除植被
        </button>
      </div>
      <p>覆盖越密，坡面的冲刷越慢，但不改变哪一层出露。</p>
    </section>
  );
}
