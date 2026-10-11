/**
 * Excel 图表 SVG 浮层（只读预览）。
 *
 * 参考 genoffice WorkbookVisuals.tsx 的做法：Univer 开源版不渲染
 * xl/charts/*，这里用 React + 自绘 SVG 把解析出的图表按 drawing anchor
 * 绝对定位覆盖在 Univer 网格 canvas 之上（pointer-events: none，
 * 不影响网格交互）。支持 column/bar/line/area/pie/doughnut/scatter，
 * 其余类型显示占位框。
 */
import React from 'react';
import type { ChartInfo, ChartSeries } from './excel-charts';

/** 默认系列配色（接近 Excel 默认主题） */
const PALETTE = [
    '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000',
    '#5B9BD5', '#70AD47', '#264478', '#9E480E',
    '#636363', '#997300'
];

const seriesColor = (s: ChartSeries, i: number) => s.color || PALETTE[i % PALETTE.length];

const AXIS_TEXT = '#666';
const GRID_LINE = '#e5e5e5';
const DARK_AXIS_TEXT = '#94a3b8';
const DARK_GRID_LINE = '#334155';

function niceMax(v: number): number {
    if (v <= 0) return 1;
    const exp = Math.pow(10, Math.floor(Math.log10(v)));
    const f = v / exp;
    const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return nice * exp;
}

const fmtNum = (v: number): string => {
    if (Math.abs(v) >= 1e7 || (Math.abs(v) > 0 && Math.abs(v) < 1e-4)) return v.toExponential(1);
    if (Number.isInteger(v)) return String(v);
    return String(Math.round(v * 100) / 100);
};

/** 类目轴直角坐标系图表的公共骨架（柱/条/线/面积） */
function CartesianChart({
    chart, width, height, dark, padL = 44, padB = 20, padT = 24, padR = 8, flipAxes = false
}: {
    chart: ChartInfo;
    width: number;
    height: number;
    dark: boolean;
    padL?: number;
    padB?: number;
    padT?: number;
    padR?: number;
    /** true = 水平条形图（bar） */
    flipAxes?: boolean;
}) {
    const plotW = Math.max(width - padL - padR, 10);
    const plotH = Math.max(height - padT - padB, 10);
    const axisText = dark ? DARK_AXIS_TEXT : AXIS_TEXT;
    const gridLine = dark ? DARK_GRID_LINE : GRID_LINE;

    const catCount = Math.max(chart.series[0]?.categories.length || 0, 1);
    const ticks = 4;

    if (flipAxes) {
        // 条形图：类目在纵轴，值沿 X
        const maxV = niceMax(Math.max(0, ...chart.series.flatMap((s) => s.values)));
        const band = plotH / catCount;
        return (
            <g>
                {Array.from({ length: ticks + 1 }, (_, i) => {
                    const x = padL + (plotW * i) / ticks;
                    const v = Math.round(((maxV * i) / ticks) * 100) / 100;
                    return (
                        <g key={i}>
                            <line x1={x} y1={padT} x2={x} y2={padT + plotH} stroke={gridLine} strokeWidth={1} />
                            <text x={x} y={padT + plotH + 12} fontSize={9} fill={axisText} textAnchor="middle">{fmtNum(v)}</text>
                        </g>
                    );
                })}
                {chart.series[0]?.categories.map((c, i) => (
                    <text key={i} x={padL - 4} y={padT + band * (i + 0.5) + 3} fontSize={9} fill={axisText} textAnchor="end">
                        {c.length > 8 ? c.slice(0, 7) + '…' : c}
                    </text>
                ))}
                <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={axisText} strokeWidth={1} />
                <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke={axisText} strokeWidth={1} />
                <Bars
                    chart={chart} dark={dark} horizontal
                    x0={padL} y0={padT} plotW={plotW} plotH={plotH} maxV={maxV} catCount={catCount}
                />
            </g>
        );
    }

    const maxV = niceMax(Math.max(0, ...chart.series.flatMap((s) => s.values)));
    const band = plotW / catCount;
    return (
        <g>
            {Array.from({ length: ticks + 1 }, (_, i) => {
                const y = padT + plotH - (plotH * i) / ticks;
                const v = Math.round(((maxV * i) / ticks) * 100) / 100;
                return (
                    <g key={i}>
                        <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke={gridLine} strokeWidth={1} />
                        <text x={padL - 4} y={y + 3} fontSize={9} fill={axisText} textAnchor="end">{fmtNum(v)}</text>
                    </g>
                );
            })}
            {chart.series[0]?.categories.map((c, i) => (
                <text key={i} x={padL + band * (i + 0.5)} y={padT + plotH + 12} fontSize={9} fill={axisText} textAnchor="middle">
                    {c.length > 6 ? c.slice(0, 5) + '…' : c}
                </text>
            ))}
            <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={axisText} strokeWidth={1} />
            <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke={axisText} strokeWidth={1} />
            <Bars
                chart={chart} dark={dark} horizontal={false}
                x0={padL} y0={padT} plotW={plotW} plotH={plotH} maxV={maxV} catCount={catCount}
            />
        </g>
    );
}

/** 柱/条（含 stacked）、线、面积的绘制体 */
function Bars({
    chart, dark, horizontal, x0, y0, plotW, plotH, maxV, catCount
}: {
    chart: ChartInfo;
    dark: boolean;
    horizontal: boolean;
    x0: number;
    y0: number;
    plotW: number;
    plotH: number;
    maxV: number;
    catCount: number;
}) {
    const isLine = chart.rawType === 'lineChart';
    const isArea = chart.rawType === 'areaChart';
    const series = chart.series;

    if (isLine || isArea) {
        const stepX = plotW / Math.max(catCount - 1, 1);
        const toXY = (i: number, v: number) =>
            horizontal
                ? { x: x0 + (plotW * v) / maxV, y: y0 + plotH - (plotH * i) / Math.max(catCount - 1, 1) }
                : { x: x0 + stepX * i, y: y0 + plotH - (plotH * v) / maxV };
        return (
            <g>
                {series.map((s, si) => {
                    const pts = s.values.map((v, i) => toXY(i, v));
                    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                    const color = seriesColor(s, si);
                    if (isArea) {
                        const areaD = `${d} L${pts[pts.length - 1].x.toFixed(1)},${(y0 + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(y0 + plotH).toFixed(1)} Z`;
                        return (
                            <g key={si}>
                                <path d={areaD} fill={color} opacity={0.35} />
                                <path d={d} fill="none" stroke={color} strokeWidth={1.5} />
                            </g>
                        );
                    }
                    return (
                        <g key={si}>
                            <path d={d} fill="none" stroke={color} strokeWidth={1.5} />
                            {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={1.8} fill={color} />)}
                        </g>
                    );
                })}
            </g>
        );
    }

    // 柱/条
    const barColor = (v: number, si: number) => {
        const c = seriesColor(series[si], si);
        return v < 0 && !dark ? '#c0504d' : c;
    };
    if (chart.stacked) {
        const totals = Array.from({ length: catCount }, (_, i) =>
            Math.max(series.reduce((acc, s) => acc + Math.max(s.values[i] || 0, 0), 0), 1)
        );
        return (
            <g>
                {series.map((s, si) =>
                    s.values.map((v, i) => {
                        const before = series.slice(0, si).reduce((acc, x) => acc + Math.max(x.values[i] || 0, 0), 0);
                        const frac1 = Math.min(before / totals[i], 1);
                        const frac2 = Math.min((before + Math.max(v, 0)) / totals[i], 1);
                        const band = horizontal ? plotH / catCount : plotW / catCount;
                        if (horizontal) {
                            const y = y0 + band * i;
                            return <rect key={`${si}-${i}`} x={x0 + (plotW * frac1)} y={y + 1}
                                width={(plotW * (frac2 - frac1))} height={band - 2}
                                fill={seriesColor(s, si)} />;
                        }
                        const x = x0 + band * i;
                        return <rect key={`${si}-${i}`} x={x + 1} y={y0 + plotH * (1 - frac2)}
                            width={band - 2} height={plotH * (frac2 - frac1)}
                            fill={seriesColor(s, si)} />;
                    })
                )}
            </g>
        );
    }
    // clustered：正负值分别向基线两侧绘制
    const groupW = horizontal ? plotH / catCount : plotW / catCount;
    const barW = Math.max(groupW / Math.max(series.length, 1) * 0.7, 1);
    const offset = (groupW - barW * series.length) / 2;
    return (
        <g>
            {series.map((s, si) =>
                s.values.map((v, i) => {
                    const pos = horizontal
                        ? { x: x0 + (plotW * Math.max(v, 0)) / maxV, y: y0 + groupW * i + offset + barW * si, w: (plotW * Math.abs(v)) / maxV, h: barW, negX: x0 + (plotW * Math.min(v, 0)) / maxV, negW: (plotW * Math.abs(v)) / maxV }
                        : null;
                    if (horizontal) {
                        return v >= 0
                            ? <rect key={`${si}-${i}`} x={pos!.x} y={pos!.y} width={Math.max(pos!.w, 0.5)} height={pos!.h} fill={barColor(v, si)} />
                            : <rect key={`${si}-${i}`} x={pos!.negX} y={pos!.y} width={Math.max(pos!.negW, 0.5)} height={pos!.h} fill={barColor(v, si)} />;
                    }
                    const x = x0 + groupW * i + offset + barW * si;
                    const baseY = y0 + plotH;
                    const h = (plotH * Math.abs(v)) / maxV;
                    return v >= 0
                        ? <rect key={`${si}-${i}`} x={x} y={baseY - h} width={barW} height={Math.max(h, 0.5)} fill={barColor(v, si)} />
                        : <rect key={`${si}-${i}`} x={x} y={baseY} width={barW} height={Math.max(h, 0.5)} fill={barColor(v, si)} />;
                })
            )}
        </g>
    );
}

/** 饼/环形图 */
function PieChart({ chart, width, height, dark }: { chart: ChartInfo; width: number; height: number; dark: boolean }) {
    const padT = 24;
    const padB = chart.legend === 'bottom' ? 24 : 8;
    const plotH = Math.max(height - padT - padB, 10);
    const cx = width / 2;
    const cy = padT + plotH / 2;
    const r = Math.min(width, plotH) / 2 - 6;
    const innerR = chart.type === 'doughnut' ? r * 0.55 : 0;
    const total = chart.series[0]?.values.reduce((a, b) => a + Math.abs(b), 0) || 0;
    if (total <= 0 || !chart.series[0]) return null;
    const axisText = dark ? DARK_AXIS_TEXT : AXIS_TEXT;

    // 饼图按“点”着色（第一个 series 的每个类目一个切片）
    let angle = -Math.PI / 2;
    const slices = chart.series[0].values.map((v, i) => {
        const frac = Math.abs(v) / total;
        const a0 = angle;
        const a1 = angle + frac * Math.PI * 2;
        angle = a1;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
        const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
        const d = innerR > 0
            ? `M${(cx + innerR * Math.cos(a0)).toFixed(1)},${(cy + innerR * Math.sin(a0)).toFixed(1)} L${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)} L${(cx + innerR * Math.cos(a1)).toFixed(1)},${(cy + innerR * Math.sin(a1)).toFixed(1)} A${innerR},${innerR} 0 ${large} 0 ${(cx + innerR * Math.cos(a0)).toFixed(1)},${(cy + innerR * Math.sin(a0)).toFixed(1)} Z`
            : `M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z`;
        return { d, color: PALETTE[i % PALETTE.length] };
    });
    return (
        <g>
            {slices.map((s, i) => <path key={i} d={s.d} fill={s.color} stroke={dark ? '#1e293b' : '#fff'} strokeWidth={1} />)}
            {chart.legend === 'bottom' && chart.series[0].categories.slice(0, 6).map((c, i) => (
                <g key={i}>
                    <rect x={4 + i * (width / 6)} y={height - 12} width={7} height={7} fill={PALETTE[i % PALETTE.length]} />
                    <text x={13 + i * (width / 6)} y={height - 5} fontSize={8} fill={axisText}>
                        {c.length > 7 ? c.slice(0, 6) + '…' : c}
                    </text>
                </g>
            ))}
        </g>
    );
}

/** 散点图 */
function ScatterChart({ chart, width, height, dark }: { chart: ChartInfo; width: number; height: number; dark: boolean }) {
    const padL = 40, padB = 20, padT = 24, padR = 10;
    const plotW = Math.max(width - padL - padR, 10);
    const plotH = Math.max(height - padT - padB, 10);
    const axisText = dark ? DARK_AXIS_TEXT : AXIS_TEXT;
    const gridLine = dark ? DARK_GRID_LINE : GRID_LINE;

    const allX = chart.series.flatMap((s) => s.xValues || []);
    const allY = chart.series.flatMap((s) => s.values);
    if (allX.length === 0 || allY.length === 0) return null;
    const minX = Math.min(...allX), maxX = Math.max(...allX);
    const minY = Math.min(0, Math.min(...allY)), maxY = niceMax(Math.max(...allY, 1));
    const spanX = Math.max(maxX - minX, 1e-9);
    const toX = (v: number) => padL + ((v - minX) / spanX) * plotW;
    const toY = (v: number) => padT + plotH - ((v - minY) / Math.max(maxY - minY, 1e-9)) * plotH;

    return (
        <g>
            {[0, 1, 2, 3, 4].map((i) => {
                const y = padT + (plotH * i) / 4;
                const v = Math.round(((maxY - ((maxY - minY) * i) / 4) * 100) / 100);
                return (
                    <g key={i}>
                        <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke={gridLine} />
                        <text x={padL - 4} y={y + 3} fontSize={9} fill={axisText} textAnchor="end">{fmtNum(v)}</text>
                    </g>
                );
            })}
            <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke={axisText} />
            <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke={axisText} />
            {chart.series.map((s, si) =>
                (s.xValues || []).map((xv, i) => (
                    <circle key={`${si}-${i}`} cx={toX(xv)} cy={toY(s.values[i] || 0)} r={2.5}
                        fill={seriesColor(s, si)} opacity={0.85} />
                ))
            )}
        </g>
    );
}

/** 图例 */
function Legend({ chart, dark }: { chart: ChartInfo; dark: boolean }) {
    if (chart.legend === 'none' || chart.series.length === 0) return null;
    const isPie = chart.type === 'pie' || chart.type === 'doughnut';
    const items = isPie
        ? chart.series[0].categories.slice(0, 8).map((name, i) => ({ name, color: PALETTE[i % PALETTE.length] }))
        : chart.series.map((s, i) => ({ name: s.name, color: seriesColor(s, i) }));
    const color = dark ? DARK_AXIS_TEXT : AXIS_TEXT;
    return (
        <div style={{
            display: 'flex', flexWrap: 'wrap', gap: '2px 10px', padding: '2px 6px',
            justifyContent: chart.legend === 'left' || chart.legend === 'right' ? 'flex-start' : 'center',
            fontSize: 9, color, userSelect: 'none'
        }}>
            {items.map((it, i) => (
                <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, maxWidth: 90 }}>
                    <span style={{ width: 7, height: 7, background: it.color, borderRadius: 1, flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.name}</span>
                </span>
            ))}
        </div>
    );
}

/** 单个图表卡片：白底、边框、标题、SVG 内容、图例 */
function ChartCard({ chart, width, height, dark }: { chart: ChartInfo; width: number; height: number; dark: boolean }) {
    const cardBg = dark ? '#0f172a' : '#ffffff';
    const borderColor = dark ? '#334155' : '#e2e8f0';
    const titleColor = dark ? '#e2e8f0' : '#333';
    const innerH = chart.title ? height - 18 : height;
    const showLegend = chart.legend !== 'none';
    const svgH = showLegend ? Math.max(innerH - 16, 20) : innerH;

    const body = (() => {
        const drawable = chart.series.some((s) =>
            s.values.length > 0 || (s.xValues && s.xValues.length > 0)
        );
        if (!drawable) {
            return (
                <div style={{
                    height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, color: dark ? '#64748b' : '#999', border: `1px dashed ${borderColor}`, borderRadius: 3
                }}>
                    暂不支持渲染该图表{chart.rawType ? `（${chart.rawType}）` : ''}
                </div>
            );
        }
        switch (chart.type) {
            case 'pie':
            case 'doughnut':
                return (
                    <svg width={width - 2} height={svgH} viewBox={`0 0 ${width - 2} ${svgH}`} role="img">
                        <PieChart chart={chart} width={width - 2} height={svgH} dark={dark} />
                    </svg>
                );
            case 'scatter':
                return (
                    <svg width={width - 2} height={svgH} viewBox={`0 0 ${width - 2} ${svgH}`} role="img">
                        <ScatterChart chart={chart} width={width - 2} height={svgH} dark={dark} />
                    </svg>
                );
            case 'bar':
                return (
                    <svg width={width - 2} height={svgH} viewBox={`0 0 ${width - 2} ${svgH}`} role="img">
                        <CartesianChart chart={chart} width={width - 2} height={svgH} dark={dark} flipAxes />
                    </svg>
                );
            default: // column / line / area
                return (
                    <svg width={width - 2} height={svgH} viewBox={`0 0 ${width - 2} ${svgH}`} role="img">
                        <CartesianChart chart={chart} width={width - 2} height={svgH} dark={dark} />
                    </svg>
                );
        }
    })();

    return (
        <div style={{
            width, height, background: cardBg, border: `1px solid ${borderColor}`,
            borderRadius: 4, boxShadow: '0 1px 3px rgba(0,0,0,0.08)', overflow: 'hidden',
            display: 'flex', flexDirection: 'column',
            // 卡片本身可交互：点击图表不再穿透选中单元格（容器层仍是 pointer-events: none）
            pointerEvents: 'auto', cursor: 'default',
            // 阻止滚轮/右键透传给网格，避免图表上滚动时网格乱滚
            onWheel: (e) => e.stopPropagation(),
            onContextMenu: (e) => e.stopPropagation()
        } as React.HTMLAttributes<HTMLDivElement>}>
            {chart.title && (
                <div style={{
                    fontSize: 11, fontWeight: 600, color: titleColor, textAlign: 'center',
                    padding: '3px 6px 1px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    userSelect: 'none'
                }}>
                    {chart.title}
                </div>
            )}
            <div style={{ flex: 1, minHeight: 0 }}>{body}</div>
            {showLegend && <Legend chart={{ ...chart, legend: 'bottom' }} dark={dark} />}
        </div>
    );
}

/** 定位 + 缩放入口：由 ExcelRenderer 提供 anchor → 屏幕坐标的换算结果 */
export interface PlacedChart {
    chart: ChartInfo;
    x: number;
    y: number;
    width: number;
    height: number;
}

/**
 * 图表浮层：position 由调用方换算好（含缩放/滚动偏移/表头偏移），
 * 容器盖在整个预览容器上（pointer-events: none，不影响网格交互）。
 */
export default function ExcelChartOverlay({
    placed, dark, clip
}: {
    placed: PlacedChart[];
    dark: boolean;
    /** 网格可视区裁剪（px）：滚动时防止图表盖住行号列/列头（clip 区域内不响应点击） */
    clip?: { top: number; left: number } | null;
}) {
    if (!placed || placed.length === 0) return null;
    const t = Math.max(clip?.top || 0, 0);
    const l = Math.max(clip?.left || 0, 0);
    return (
        <div
            data-excel-chart-overlay='true'
            style={{
                position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 9999, overflow: 'hidden',
                ...(t > 0 || l > 0 ? { clipPath: `inset(${t}px 0 0 ${l}px)` } : {})
            }}
        >
            {placed.map((p, i) => (
                <div key={i} style={{ position: 'absolute', left: p.x, top: p.y, width: p.width, height: p.height }}>
                    <ChartCard chart={p.chart} width={p.width} height={p.height} dark={dark} />
                </div>
            ))}
        </div>
    );
}



