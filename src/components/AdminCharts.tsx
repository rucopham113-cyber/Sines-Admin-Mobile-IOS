import React, { useState } from 'react';

export interface LineChartPoint {
  label: string;
  value: number;
  sublabel?: string;
}

interface SvgLineChartProps {
  data: LineChartPoint[];
  valueFormatter?: (v: number) => string;
  accentColor?: string;
  height?: number;
}

export const SvgLineChart: React.FC<SvgLineChartProps> = ({
  data,
  valueFormatter = (v) => v.toLocaleString('vi-VN'),
  accentColor = '#FFFFFF',
  height = 200,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const w = 560;
  const h = height;
  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  if (!data || data.length === 0) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: '#8E8E93', fontSize: '0.82rem' }}>
        Chưa có dữ liệu biểu đồ
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const coords = data.map((d, i) => {
    const x = padL + (data.length > 1 ? i * stepX : plotW / 2);
    const y = padT + plotH - (d.value / maxVal) * plotH;
    return { x, y, ...d };
  });

  const polylinePts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPts = `${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ${polylinePts} ${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)}`;
  const gradId = `line-grad-${accentColor.replace(/[^a-zA-Z0-9]/g, '')}-${height}`;

  const yTicks = [0, 0.5, 1];
  const labelStride = Math.max(1, Math.ceil(data.length / 7));

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {yTicks.map((t) => {
          const y = padT + plotH - t * plotH;
          const v = Math.round(maxVal * t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke="rgba(255,255,255,0.07)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="#8E8E93"
                fontSize="10"
              >
                {v >= 1_000_000
                  ? `${(v / 1_000_000).toFixed(1)}M`
                  : v >= 1_000
                    ? `${(v / 1_000).toFixed(0)}k`
                    : v}
              </text>
            </g>
          );
        })}

        <polygon points={areaPts} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          stroke={accentColor}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polylinePts}
        />

        {coords.map((c, idx) => {
          const showLabel = idx % labelStride === 0 || idx === coords.length - 1;
          const isHover = hoverIdx === idx;
          return (
            <g key={`${c.label}-${idx}`}>
              {showLabel && (
                <text
                  x={c.x}
                  y={h - 6}
                  textAnchor="middle"
                  fill="#8E8E93"
                  fontSize="10"
                >
                  {c.label}
                </text>
              )}
              {isHover && (
                <>
                  <line
                    x1={c.x}
                    y1={padT}
                    x2={c.x}
                    y2={padT + plotH}
                    stroke="rgba(255,255,255,0.22)"
                  />
                  <circle cx={c.x} cy={c.y} r={4} fill={accentColor} stroke="#09090B" strokeWidth="1.5" />
                </>
              )}
              <rect
                x={c.x - Math.max(8, stepX / 2)}
                y={padT}
                width={Math.max(16, stepX)}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {hoverIdx !== null && coords[hoverIdx] && (
        <div
          style={{
            position: 'absolute',
            top: 6,
            right: 10,
            background: '#121215',
            border: '1px solid rgba(255,255,255,0.18)',
            borderRadius: 6,
            padding: '5px 10px',
            fontSize: '0.76rem',
            color: '#FAFAFA',
            pointerEvents: 'none',
          }}
        >
          <strong>{coords[hoverIdx].label}</strong>: {valueFormatter(coords[hoverIdx].value)}
          {coords[hoverIdx].sublabel && (
            <div style={{ color: '#8E8E93', fontSize: '0.72rem' }}>{coords[hoverIdx].sublabel}</div>
          )}
        </div>
      )}
    </div>
  );
};

export interface BarChartItem {
  id: string;
  label: string;
  value: number;
  tooltipLines: string[];
}

interface SvgBarChartProps {
  data: BarChartItem[];
  valueFormatter?: (v: number) => string;
  accentColor?: string;
}

export const SvgBarChart: React.FC<SvgBarChartProps> = ({
  data,
  valueFormatter = (v) => v.toLocaleString('vi-VN'),
  accentColor = '#FFFFFF',
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  if (!data || data.length === 0) {
    return (
      <div style={{ padding: 24, textAlign: 'center', color: '#8E8E93', fontSize: '0.82rem' }}>
        Chưa có dữ liệu
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const selectedItem = selectedId ? data.find((d) => d.id === selectedId) || null : null;

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 8 }}>
      {data.map((item) => {
        const pct = Math.max(3, Math.round((item.value / maxVal) * 100));
        const isSelected = selectedItem?.id === item.id;
        return (
          <div
            key={item.id}
            className="m-chart-bar-row"
            onClick={() => setSelectedId((prev) => (prev === item.id ? null : item.id))}
            style={{
              background: isSelected ? 'rgba(255,255,255,0.08)' : 'transparent',
            }}
          >
            <span
              title={item.label}
              style={{
                fontSize: '0.78rem',
                color: '#FAFAFA',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.label}
            </span>
            <div
              style={{
                height: 10,
                borderRadius: 999,
                background: 'rgba(255,255,255,0.07)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: accentColor,
                  transition: 'width 0.2s ease',
                }}
              />
            </div>
            <span
              style={{
                fontSize: '0.76rem',
                color: '#8E8E93',
                textAlign: 'right',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {valueFormatter(item.value)}
            </span>
          </div>
        );
      })}

      {selectedItem && (
        <div
          style={{
            marginTop: 4,
            padding: '8px 10px',
            borderRadius: 8,
            background: '#09090B',
            border: '1px solid rgba(255,255,255,0.14)',
            fontSize: '0.76rem',
            color: '#FAFAFA',
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 3 }}>{selectedItem.label}</div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', color: '#8E8E93' }}>
            {selectedItem.tooltipLines.map((line, i) => (
              <span key={i}>{line}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface SvgDonutChartProps {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
}

export const SvgDonutChart: React.FC<SvgDonutChartProps> = ({
  segments,
  centerLabel,
  centerValue,
}) => {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const r = 54;
  const c = 2 * Math.PI * r;
  let cumulative = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
      <svg width="144" height="144" viewBox="0 0 144 144" style={{ flexShrink: 0 }}>
        <circle cx="72" cy="72" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="18" />
        {total > 0 &&
          segments.map((seg, idx) => {
            const frac = Math.max(0, seg.value) / total;
            const dash = frac * c;
            const offset = -cumulative * c;
            cumulative += frac;
            return (
              <circle
                key={`${seg.label}-${idx}`}
                cx="72"
                cy="72"
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth="18"
                strokeDasharray={`${dash} ${c}`}
                strokeDashoffset={offset}
                transform="rotate(-90 72 72)"
              />
            );
          })}
        <text x="72" y="68" textAnchor="middle" fill="#8E8E93" fontSize="11">
          {centerLabel}
        </text>
        <text x="72" y="86" textAnchor="middle" fill="#FAFAFA" fontSize="16" fontWeight="700">
          {centerValue}
        </text>
      </svg>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minWidth: 140 }}>
        {segments.map((seg, idx) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div
              key={`${seg.label}-${idx}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: '0.82rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 3,
                    background: seg.color,
                    display: 'inline-block',
                  }}
                />
                <span style={{ color: '#FAFAFA' }}>{seg.label}</span>
              </div>
              <span style={{ color: '#8E8E93', fontVariantNumeric: 'tabular-nums' }}>
                {seg.value.toLocaleString('vi-VN')} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
