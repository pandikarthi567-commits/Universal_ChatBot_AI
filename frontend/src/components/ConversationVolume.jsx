import { useEffect, useId, useRef, useState } from "react";
import { MessagesSquare, MoreHorizontal } from "lucide-react";
import "./ConversationVolume.css";

const ranges = [[7, "Last 7 Days"], [30, "Last 30 Days"], [90, "Last 90 Days"], [365, "Last Year"]];
const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const countFormat = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const dayLength = 86_400_000;

export function curve(points) {
  return points.reduce((path, [x, y], index) => {
    if (!index) return `M ${x} ${y}`;
    const [previousX, previousY] = points[index - 1];
    const middleX = (previousX + x) / 2;
    return `${path} C ${middleX} ${previousY}, ${middleX} ${y}, ${x} ${y}`;
  }, "");
}

function periods(series, length) {
  const counts = new Map(series.map(day => [day._id, day.conversations]));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const start = today.getTime() - (length - 1) * dayLength;
  return Array.from({ length }, (_, index) => {
    const date = new Date(start + index * dayLength);
    const priorDate = new Date(date.getTime() - length * dayLength);
    return {
      date,
      priorDate,
      current: counts.get(date.toISOString().slice(0, 10)) ?? 0,
      previous: counts.get(priorDate.toISOString().slice(0, 10)) ?? 0,
    };
  });
}

function Plot({ series, period }) {
  const plot = useRef(null);
  const id = useId();
  const [size, setSize] = useState({ width: 600, height: 140 });
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({
      width: entry.contentRect.width,
      height: entry.contentRect.height,
    }));
    observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);

  const days = periods(series, period);
  const { width, height } = size;
  const left = 35;
  const right = Math.max(left + 1, width - 18);
  const top = 12;
  const bottom = Math.max(top + 1, height - 21);
  const peak = Math.max(1, ...days.map(day => Math.max(day.current, day.previous)));
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, peak / 4)));
  const step = [1, 2, 5, 10].find(factor => magnitude * factor >= peak / 4) * magnitude;
  const ticks = Array.from({ length: Math.ceil(peak / step) + 1 }, (_, index) => index * step);
  const xAt = index => left + (right - left) * index / (period - 1);
  const yAt = value => bottom - value / ticks.at(-1) * (bottom - top);
  const labelCount = Math.min(period, Math.max(2, Math.floor(width / 58)));
  const labels = Array.from({ length: labelCount }, (_, index) => Math.round(index * (period - 1) / (labelCount - 1)));
  const line = curve(days.map((day, index) => [xAt(index), yAt(day.current)]));
  const previousLine = curve(days.map((day, index) => [xAt(index), yAt(day.previous)]));
  const activeDay = selected === null ? null : days[selected];
  const change = activeDay?.previous ? (activeDay.current / activeDay.previous - 1) * 100 : null;

  return <>
    <div
      ref={plot}
      className="conversation-plot"
      tabIndex={0}
      aria-label="Daily conversations in UTC. Use the arrow keys to inspect dates and compare with the previous period."
      onPointerMove={event => {
        const x = event.clientX - plot.current.getBoundingClientRect().left;
        setSelected(Math.max(0, Math.min(period - 1, Math.round((x - left) / (right - left) * (period - 1)))));
      }}
      onPointerLeave={() => setSelected(null)}
      onBlur={() => setSelected(null)}
      onKeyDown={event => {
        if (event.key === "Escape") setSelected(null);
        if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
        event.preventDefault();
        const next = selected === null ? 0 : selected + (event.key === "ArrowRight" ? 1 : -1);
        setSelected(Math.max(0, Math.min(period - 1, next)));
      }}
    >
      <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <defs>
          <linearGradient id={id} x2="0" y2="100%">
            <stop stopColor="#426dff" stopOpacity=".48" />
            <stop offset="100%" stopColor="#8799ff" stopOpacity=".08" />
          </linearGradient>
          <linearGradient id={`${id}-previous`} x2="0" y2="100%">
            <stop stopColor="#ffad8b" stopOpacity=".42" />
            <stop offset="100%" stopColor="#ffad8b" stopOpacity=".06" />
          </linearGradient>
        </defs>
        {ticks.map(value => <g key={value}>
          <line x1={left} x2={right} y1={yAt(value)} y2={yAt(value)} className="conversation-gridline" />
          <text x={left - 8} y={yAt(value)} dominantBaseline="middle" textAnchor="end">{countFormat.format(value)}</text>
        </g>)}
        <g className="conversation-series-current">
          <path d={`${line} L ${right} ${bottom} H ${left} Z`} fill={`url(#${id})`} />
          <path d={line} fill="none" />
        </g>
        <g className="conversation-series-previous">
          <path d={`${previousLine} L ${right} ${bottom} H ${left} Z`} fill={`url(#${id}-previous)`} />
          <path d={previousLine} fill="none" />
        </g>
        {period===7 && days.map((day,index)=><circle key={index} cx={xAt(index)} cy={yAt(day.current)} r="3" className="conversation-point" />)}
        {labels.map(index => <text key={index} x={xAt(index)} y={bottom + 16}
          textAnchor={index === 0 ? "start" : index === period - 1 ? "end" : "middle"}>{dateFormat.format(days[index].date)}</text>)}
        {activeDay && <g className="conversation-marker">
          <line x1={xAt(selected)} x2={xAt(selected)} y1={top} y2={bottom} strokeDasharray="3 3" />
          <circle cx={xAt(selected)} cy={yAt(activeDay.current)} r="4" />
        </g>}
      </svg>
      {activeDay && <div className="conversation-tooltip" role="status"
        style={{ left: Math.max(0, Math.min(width - 145, xAt(selected) - 70)),
          top: Math.max(0, Math.min(height - 53, yAt(activeDay.current) - 49)) }}>
        <time dateTime={activeDay.date.toISOString()}>{dateFormat.format(activeDay.date)}</time>
        <div><strong>{activeDay.current.toLocaleString()}</strong><span>Previous {activeDay.previous.toLocaleString()}</span></div>
        {change !== null && <b className={change < 0 ? "is-down" : ""}>{change > 0 ? "+" : ""}{change.toFixed(1)}%</b>}
      </div>}
    </div>
    <div className="conversation-legend">
      <span>This Period ({dateFormat.formatRange(days[0].date, days.at(-1).date)})</span>
      <span>Previous Period ({dateFormat.formatRange(days[0].priorDate, days.at(-1).priorDate)})</span>
    </div>
  </>;
}

export default function ConversationVolume({ series, period, onPeriodChange, refresh }) {
  return <section className="command-panel conversation-volume" aria-label="Conversation volume">
    <div className="command-panel-title">
      <MessagesSquare size={19} aria-hidden="true" />
      <h2>Conversation Volume</h2>
      <details className="conversation-options">
        <summary className="conversation-refresh" aria-label="Conversation chart options"><MoreHorizontal size={20}/></summary>
        <div className="conversation-options-menu">
          <label className="grid gap-1 px-1 text-xs font-semibold">
            Date range
            <select className="rounded-lg border border-indigo-300/50 bg-white px-2 py-1" value={period} onChange={event=>onPeriodChange(Number(event.target.value))}>
              {ranges.map(([days,label])=><option key={days} value={days}>{label}</option>)}
            </select>
          </label>
          <button type="button" className="conversation-options-refresh" onClick={refresh}>Refresh dashboard</button>
        </div>
      </details>
    </div>
    {Array.isArray(series) ? <Plot key={period} series={series} period={period} /> : <p>Conversation analytics unavailable.</p>}
  </section>;
}
