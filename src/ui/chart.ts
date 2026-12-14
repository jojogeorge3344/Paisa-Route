// Shared Chart.js builder (M2-LLD §4.4, ADR-009, D-42); M5 reuses it. Loaded lazily; colours follow the theme.
import type { Chart, ChartConfiguration } from 'chart.js';
import { money, t } from '../i18n/translate.ts';

export const cssv = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// null when the canvas left the page while the library loaded. Each caller keeps and destroys its own charts.
export async function chart(canvas: HTMLCanvasElement, cfg: ChartConfiguration): Promise<Chart | null> {
  const { default: ChartJs } = await import('chart.js/auto');
  if (!canvas.isConnected) return null;
  ChartJs.getChart(canvas)?.destroy(); // an overlapping redraw would otherwise throw "Canvas is already in use"
  ChartJs.defaults.color = cssv('--mute');
  ChartJs.defaults.borderColor = cssv('--line');
  ChartJs.defaults.font.family = 'Inter, sans-serif';
  for (const d of cfg.data.datasets) if (d.label) d.label = t(d.label);
  const o = (cfg.options ??= {}) as Record<string, any>;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) o.animation = false;
  // Money formatting is the default; a caller's own tick and tooltip options win.
  const tip = o.plugins?.tooltip;
  o.plugins = { ...o.plugins, tooltip: { ...tip, callbacks: { label: (c: { dataset: { label?: string }; label: string; raw: unknown }) =>
    `${c.dataset.label ?? c.label}: ${money(Number(c.raw))}`, ...tip?.callbacks } } };
  if (o.scales?.y) o.scales.y.ticks = { callback: (v: number) => money(Number(v)), ...o.scales.y.ticks };
  return new ChartJs(canvas, cfg);
}
