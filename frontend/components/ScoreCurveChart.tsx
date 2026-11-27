"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { EChartsType } from "echarts/core";
import type { EChartsCoreOption } from "echarts/core";
import type { ScoreEvolutionSeries } from "@/lib/types";

/* Courbe d'évolution des points, reprise de beninctf : ECharts chargé à la
   demande, axe temporel, infobulle à curseur partagé, légende défilante,
   export PNG. Une couleur stable par joueur (indépendante du rang). */

const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const dateTimeFmt = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** Couleur stable par joueur : teinte dérivée du nom via le nombre d'or. */
const PALETTE = ["#ef4444", "#3b9dff", "#fbbf24", "#34d399", "#a78bfa", "#fb923c", "#f472b6", "#22d3ee", "#a3e635", "#e4e4e7"];
function colorFor(seed: string, i: number): string {
  let h = 0;
  for (let k = 0; k < seed.length; k += 1) h = (h * 33 + seed.charCodeAt(k)) >>> 0;
  if (h === 0) return PALETTE[i % PALETTE.length];
  return `hsl(${Math.round(((h % 997) * 137.508) % 360)}, 72%, 62%)`;
}

function toDate(value: unknown): Date | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const t = typeof raw === "number" ? raw : Date.parse(String(raw));
  return Number.isFinite(t) ? new Date(t) : null;
}
function formatTime(value: unknown, withDate: boolean): string {
  const d = toDate(value);
  return d ? (withDate ? dateTimeFmt : timeFmt).format(d) : "";
}

/** Chargement d'ECharts à la demande : rien ne part dans le HTML initial. */
async function loadECharts() {
  const [core, charts, components, renderers] = await Promise.all([
    import("echarts/core"),
    import("echarts/charts"),
    import("echarts/components"),
    import("echarts/renderers"),
  ]);
  core.use([
    charts.LineChart,
    components.GridComponent,
    components.TooltipComponent,
    components.LegendComponent,
    components.ToolboxComponent,
    renderers.CanvasRenderer,
  ]);
  return core;
}

/** Points exploitables : dates valides, tri chronologique, sans doublons. */
function normalize(input: ScoreEvolutionSeries[]) {
  return input
    .map((s) => {
      const byTime = new Map<number, number>();
      for (const p of s.points) {
        const t = new Date(p.t).getTime();
        if (!Number.isNaN(t)) byTime.set(t, p.score);
      }
      const points = [...byTime.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => [t, Math.max(0, v)] as [number, number]);
      return { id: s.user_id, name: s.username, points };
    })
    .filter((s) => s.points.length > 0);
}

export function ScoreCurveChart({ data, height = 360 }: { data: ScoreEvolutionSeries[]; height?: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const uid = useId().replace(/:/g, "");
  const series = normalize(data);
  const hasData = series.length > 0;

  useEffect(() => {
    if (!hasData || !hostRef.current) return;
    let disposed = false;
    loadECharts()
      .then((core) => {
        if (disposed || !hostRef.current) return;
        const chart = core.init(hostRef.current, undefined, { renderer: "canvas" });
        chartRef.current = chart;
        setReady(true);
        const ro = new ResizeObserver(() => chart.resize());
        ro.observe(hostRef.current);
        (chart as unknown as { __ro?: ResizeObserver }).__ro = ro;
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      const chart = chartRef.current as unknown as { __ro?: ResizeObserver; dispose?: () => void } | null;
      chart?.__ro?.disconnect();
      chart?.dispose?.();
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasData]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !ready || !hasData) return;
    const now = Date.now();
    const firstT = Math.min(...series.map((s) => s.points[0][0]));
    const lastT = Math.max(...series.map((s) => s.points[s.points.length - 1][0]));
    const tMin = firstT;
    const tMax = Math.max(lastT, now);
    const span = tMax - tMin || 60_000;
    const showTime = span <= 3 * 24 * 3600 * 1000;
    const palette = series.map((s, i) => colorFor(`${s.name}${s.id}`, i));

    const option: EChartsCoreOption = {
      backgroundColor: "transparent",
      animation: true,
      animationDuration: 700,
      animationEasing: "cubicOut",
      animationDurationUpdate: 500,
      textStyle: { fontFamily: "inherit" },
      color: palette,
      grid: { left: 8, right: 44, top: 16, bottom: 40, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: {
          type: "line", snap: true,
          lineStyle: { color: "#ef4444", width: 1, type: "dashed" },
          label: { backgroundColor: "#3f3f46", color: "#fafafa", fontSize: 11, formatter: (p: { value: unknown }) => formatTime(p.value, true) },
        },
        backgroundColor: "rgba(9, 9, 11, 0.96)", borderColor: "#3f3f46", borderWidth: 1,
        padding: [8, 10], textStyle: { color: "#e4e4e7", fontSize: 12 },
        valueFormatter: (v: unknown) => `${Number(v).toLocaleString("fr-FR")} pts`,
      },
      legend: {
        type: "scroll", orient: "horizontal", left: "center", bottom: 4,
        itemWidth: 14, itemHeight: 3, itemGap: 14, icon: "roundRect",
        textStyle: { color: "#a1a1aa", fontSize: 12 }, inactiveColor: "#52525b",
        pageIconColor: "#ef4444", pageIconInactiveColor: "#52525b", pageTextStyle: { color: "#a1a1aa" },
      },
      toolbox: {
        right: 4, top: 0, itemGap: 12,
        iconStyle: { borderColor: "#71717a" }, emphasis: { iconStyle: { borderColor: "#ef4444" } },
        feature: { saveAsImage: { title: "Télécharger la courbe", name: "pighack-progression", backgroundColor: "#09090b", pixelRatio: 2 } },
      },
      xAxis: {
        type: "time", min: tMin, max: tMax, boundaryGap: false,
        axisLine: { lineStyle: { color: "#3f3f46" } }, axisTick: { show: false },
        splitLine: { show: true, lineStyle: { color: "#1f1f23", type: "dashed" } },
        axisLabel: { color: "#71717a", fontSize: 11, hideOverlap: true, formatter: (v: unknown) => formatTime(v, showTime) },
      },
      yAxis: {
        type: "value", minInterval: 1, name: "points",
        nameTextStyle: { color: "#71717a", fontSize: 11, align: "right" }, nameGap: 12,
        axisLine: { show: false }, axisTick: { show: false },
        splitLine: { lineStyle: { color: "#27272a", type: "dashed" } },
        axisLabel: { color: "#71717a", fontSize: 11, formatter: (v: number) => v.toLocaleString("fr-FR") },
      },
      series: series.map((s, i) => {
        const points: [number, number][] = [...s.points];
        const last = points[points.length - 1];
        if (last[0] < tMax) points.push([tMax, last[1]]);
        return {
          id: String(s.id), name: s.name, type: "line", smooth: false,
          symbol: "circle", symbolSize: 6, showSymbol: false, sampling: "lttb",
          lineStyle: { width: 2, color: palette[i], cap: "round", join: "round" },
          itemStyle: { color: palette[i] }, emphasis: { focus: "series", scale: true },
          data: points,
        };
      }),
    };
    chart.setOption(option, { notMerge: true, replaceMerge: ["series"] });
  }, [data, ready, hasData, series]);

  if (!hasData) {
    return <p id={uid} className="rounded-lg border border-zinc-800 bg-zinc-900/40 px-4 py-6 text-center text-sm text-zinc-500">La courbe apparaîtra avec les premiers flags capturés.</p>;
  }
  if (failed) {
    return <p id={uid} className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-6 text-center text-sm text-red-400">Le graphique n&apos;a pas pu être chargé.</p>;
  }
  return (
    <div id={uid} ref={hostRef} className="w-full" style={{ height }} role="img"
      aria-label="Courbe d'évolution des points. Utilisez la légende pour isoler un joueur." />
  );
}
