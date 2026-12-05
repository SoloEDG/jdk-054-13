import type { StrataSettings } from "../../../shared/document";

export function StrataSettingsPanel({
  settings,
  update,
  disabled,
}: {
  settings: StrataSettings;
  update: (settings: StrataSettings) => void;
  disabled: boolean;
}) {
  function setThickness(role: "base" | "seam" | "cap", value: number) {
    update({ ...settings, thickness: { ...settings.thickness, [role]: value } });
  }
  return (
    <section>
      <h2>
        地层配置 <span>两坡共享</span>
      </h2>
      <label>
        基座层厚 <output>{settings.thickness.base.toFixed(2)}</output>
        <input
          aria-label="基座层厚"
          type="range"
          min="0.2"
          max="1.4"
          step="0.05"
          disabled={disabled}
          value={settings.thickness.base}
          onChange={(event) => setThickness("base", +event.target.value)}
        />
      </label>
      <label>
        夹层厚 <output>{settings.thickness.seam.toFixed(2)}</output>
        <input
          aria-label="夹层厚"
          type="range"
          min="0.4"
          max="2.2"
          step="0.05"
          disabled={disabled}
          value={settings.thickness.seam}
          onChange={(event) => setThickness("seam", +event.target.value)}
        />
      </label>
      <label>
        盖层厚 <output>{settings.thickness.cap.toFixed(2)}</output>
        <input
          aria-label="盖层厚"
          type="range"
          min="0.2"
          max="1.0"
          step="0.05"
          disabled={disabled}
          value={settings.thickness.cap}
          onChange={(event) => setThickness("cap", +event.target.value)}
        />
      </label>
      <label>
        硬盖可悬挑 <output>{settings.capOverhang} 格</output>
        <input
          aria-label="盖层可悬挑"
          type="range"
          min="1"
          max="9"
          step="1"
          value={settings.capOverhang}
          onChange={(event) => update({ ...settings, capOverhang: +event.target.value })}
        />
      </label>
      <label>
        硬岩抗蚀下限 <output>{settings.strength.hard[0].toFixed(2)}</output>
        <input
          aria-label="硬岩抗蚀下限"
          type="range"
          min="0.6"
          max="2.6"
          step="0.05"
          disabled={disabled}
          value={settings.strength.hard[0]}
          onChange={(event) => {
            const low = +event.target.value;
            const high = Math.max(settings.strength.hard[1], low + 0.02);
            update({ ...settings, strength: { ...settings.strength, hard: [low, high] } });
          }}
        />
      </label>
      <label>
        软岩抗蚀上限 <output>{settings.strength.soft[1].toFixed(2)}</output>
        <input
          aria-label="软岩抗蚀上限"
          type="range"
          min="0.1"
          max="0.9"
          step="0.02"
          disabled={disabled}
          value={settings.strength.soft[1]}
          onChange={(event) => {
            const high = +event.target.value;
            const low = Math.min(settings.strength.soft[0], high - 0.02);
            update({ ...settings, strength: { ...settings.strength, soft: [low, high] } });
          }}
        />
      </label>
      <p>
        层厚改动会重建双坡：两坡依旧同厚同均硬度，只有层序相反。软盖只能悬起硬盖上约一半的跨度，
        因此 B 坡的超限悬挑更早出现。
      </p>
    </section>
  );
}
