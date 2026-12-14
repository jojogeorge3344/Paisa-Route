// @vitest-environment jsdom
// Shared Chart.js builder (M2-LLD §4.4, D-42). chart.js is faked; the import stays deferred until awaited.
import { describe, it, expect, vi, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ live: new Map<unknown, unknown>(), made: [] as { cfg: any }[] }));
vi.mock('chart.js/auto', () => {
  class Fake {
    static defaults = { color: '', borderColor: '', font: { family: '' } };
    static getChart = (c: unknown) => h.live.get(c);
    canvas: unknown; cfg: unknown;
    constructor(canvas: unknown, cfg: unknown) {
      if (h.live.has(canvas)) throw new Error('Canvas is already in use');
      this.canvas = canvas; this.cfg = cfg; h.live.set(canvas, this); h.made.push(this as never);
    }
    destroy() { h.live.delete(this.canvas); }
  }
  return { default: Fake };
});
const { chart } = await import('./chart.ts');
const cfg = () => ({ type: 'bar' as const, data: { labels: ['a'], datasets: [{ label: 'Income', data: [1] }] }, options: { scales: { y: {} } } });
const canvas = () => document.body.appendChild(document.createElement('canvas'));
afterEach(() => { h.live.clear(); h.made.length = 0; document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('chart builder', () => {
  it('TC-M2-109 two redraws before the import resolves leave one live chart per canvas', async () => {
    const a = canvas(), b = canvas();
    await Promise.all([chart(a, cfg()), chart(b, cfg()), chart(a, cfg()), chart(b, cfg())]);
    expect(h.live.size).toBe(2);
  });
  it('a detached canvas gets null and no chart', async () => {
    await expect(chart(document.createElement('canvas'), cfg())).resolves.toBeNull();
    expect(h.made).toHaveLength(0);
  });
  it('TC-M2-109 theme colour, translated series, money ticks, no animation under reduced motion', async () => {
    document.documentElement.style.setProperty('--mute', '#abcdef');
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const c = await chart(canvas(), cfg());
    const { default: C } = await import('chart.js/auto');
    expect(C.defaults.color).toBe('#abcdef');
    const made = (c as unknown as { cfg: any }).cfg;
    expect(made.options.animation).toBe(false);
    expect(made.options.scales.y.ticks.callback(1500)).toBe('₹1,500');
    expect(made.options.plugins.tooltip.callbacks.label({ dataset: { label: 'Income' }, raw: 1500 })).toBe('Income: ₹1,500');
    expect(made.options.plugins.tooltip.callbacks.label({ dataset: {}, label: 'Food', raw: 5 })).toBe('Food: ₹5');
  });
});
