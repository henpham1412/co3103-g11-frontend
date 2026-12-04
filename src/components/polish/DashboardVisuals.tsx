import { useEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Skeleton } from "antd";
import orbit from "@/assets/illustrations/learning-orbit.svg";
import emptyArt from "@/assets/illustrations/empty-library.svg";
import "./dashboard-visuals.css";

const intFormat = new Intl.NumberFormat();

export function DashboardHero({ title, description, action, variant = "student" }: {
  title: string;
  description: string;
  action?: ReactNode;
  variant?: "student" | "tutor";
}) {
  return <header className={"learning-hero learning-hero--" + variant}>
    <div className="learning-hero__copy">
      <h1>{title}</h1>
      <p>{description}</p>
      {action && <div className="learning-hero__actions">{action}</div>}
    </div>
    <img className="learning-hero__art" src={orbit} width={506} height={357} alt="" />
  </header>;
}

function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches ? value : 0);
  const lastDisplay = useRef(display);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const start = performance.now();
    const from = lastDisplay.current;
    const draw = (now: number) => {
      const fraction = reduced.matches ? 1 : Math.min(1, (now - start) / 550);
      lastDisplay.current = Math.round(from + (value - from) * (1 - (1 - fraction) ** 3));
      setDisplay(lastDisplay.current);
      if (fraction < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <><span aria-hidden="true">{intFormat.format(display)}</span><span className="polish-sr">{intFormat.format(value)}</span></>;
}

export function DashboardMetric({ label, value, icon, detail, tone = "blue", loading = false }: {
  label: string;
  value?: number;
  icon: ReactNode;
  detail: string;
  tone?: "blue" | "mint" | "lilac" | "amber";
  loading?: boolean;
}) {
  return <article className="dashboard-metric" data-tone={tone}>
    <div className="dashboard-metric__top"><span>{label}</span><i aria-hidden="true">{icon}</i></div>
    <div className="dashboard-metric__number">{loading ? <Skeleton.Input active size="small" /> :
      value === undefined ? <span aria-label="Unavailable">—</span> : <AnimatedNumber value={value} />}</div>
    <div className="dashboard-metric__detail">{detail}</div>
  </article>;
}

export function DashboardEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="dashboard-empty">
    <img src={emptyArt} alt="" width={160} height={100} />
    <strong>{title}</strong>{children && <div>{children}</div>}
  </div>;
}

export type ChartDatum = { label: string; value: number | null; color: string };

export function MetricChart({ kind, data, title, center, subtitle, suffix = "" }: {
  kind: "ring" | "bars";
  data: ChartDatum[];
  title: string;
  center?: string;
  subtitle?: string;
  suffix?: string;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const active = preview ?? selected;
  const total = data.reduce((sum, item) => sum + (item.value ?? 0), 0);
  const max = suffix === "%" ? 100 : Math.max(1, ...data.map(item => item.value ?? 0));
  const selectedItem = active === null ? undefined : data[active];
  const valueText = (value: number | null) => value === null ? "Unavailable" : intFormat.format(value) + suffix;
  return <figure className={"metric-chart metric-chart--" + kind} aria-label={title}>
    {kind === "ring" && <div className="metric-chart__graphic">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="47" fill="none" stroke="#eaf0fb" strokeWidth="12" />
        {data.map((item, index) => {
          if (!total || !item.value) return null;
          const portion = (item.value / total) * 100;
          const preceding = data.slice(0, index).reduce((sum, prior) => sum + (prior.value ?? 0), 0);
          const gap = data.filter(datum => datum.value).length > 1 ? Math.min(1.6, portion / 5) : 0;
          return <circle key={item.label} className="metric-chart__arc" cx="60" cy="60" r="47" fill="none"
            pathLength="100" stroke={item.color} strokeWidth={active === index ? "14" : "12"}
            strokeDasharray={(portion - gap) + " " + (100 - portion + gap)}
            strokeDashoffset={-(preceding / total) * 100} transform="rotate(-90 60 60)"
            opacity={active === null || active === index ? 1 : .38} />;
        })}
      </svg>
      <div className="metric-chart__center" aria-hidden="true">
        <strong>{selectedItem ? valueText(selectedItem.value) : (center ?? (total ? intFormat.format(total) : "—"))}</strong>
        <span>{selectedItem?.label ?? subtitle}</span>
      </div>
    </div>}
    <div className="metric-chart__body">
      <figcaption>{title}</figcaption>
      {center && <span className="polish-sr">{center}{subtitle ? " " + subtitle : ""}</span>}
      <div className="metric-chart__legend" role="group" aria-label={title + " values"}>
        {data.map((item, index) => <button className="metric-chart__point" key={item.label} type="button"
          style={{ "--chart-ink": item.color } as CSSProperties}
          aria-pressed={selected === index}
          onPointerEnter={() => setPreview(index)} onPointerLeave={() => setPreview(null)}
          onFocus={() => setPreview(index)} onBlur={() => setPreview(null)}
          onClick={() => setSelected(selected === index ? null : index)}
          onKeyDown={event => { if (event.key === "Escape") { setSelected(null); setPreview(null); } }}>
          <span className="metric-chart__point-label"><i aria-hidden="true" />{item.label}</span>
          <strong>{valueText(item.value)}</strong>
          {kind === "bars" && item.value !== null && <span className="metric-chart__track" aria-hidden="true">
            <i style={{ transform: "scaleX(" + Math.min(1, item.value / max) + ")" }} />
          </span>}
        </button>)}
      </div>
      <div className="metric-chart__readout" aria-hidden="true">
        {selectedItem ? selectedItem.label + " · " + valueText(selectedItem.value) : (subtitle ?? "\u00a0")}
      </div>
    </div>
  </figure>;
}
