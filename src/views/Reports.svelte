<!-- M5 S7 Reports (M5-LLD §6). Read-only: figures come from domain/reports.ts, files from export/*. -->
<script module lang="ts">
  import { entriesFile } from '../config.ts';
  import { fileName, periodFor, yearsFor, type Model, type ReportData, type ReportParams } from '../domain/reports.ts';
  import { pad } from '../domain/fixed.ts';
  import { makePdf, type ExportCtx } from '../export/pdf.ts';
  import { makeXlsx } from '../export/excel.ts';
  import { t } from '../i18n/translate.ts';
  import { dataVersion, entriesBetween, getDevice, getMeta, knownYears } from '../store/local.ts';
  import { ensureYears } from '../store/sync.ts';

  // LLD §6 defaults.
  export function defaultParams(today: string): ReportParams {
    const ym = today.slice(0, 7), y = +today.slice(0, 4), m = +today.slice(5, 7) - 2;
    const fromYm = m > 0 ? `${y}-${pad(m)}` : `${y - 1}-${pad(m + 12)}`;
    return { type: 'monthly', ym, wk: today, from: fromYm + '-01', to: today, fromYm, toYm: ym, year: y, catId: 'all', tx: true };
  }

  // Years that could not be downloaded, per account: asked again only when the settings change.
  const failed = new Map<string, Set<number>>();
  type Loaded = { data: ReportData; missing: number[] };

  // Local data at once (NFR-01); `later` re-reads after sync.ensureYears has fetched older years (DP §6.4).
  export function loadReportData(params: ReportParams, today: string, retry: boolean): Loaded & { later: Promise<Loaded> } {
    const period = periodFor(params, today), { sub, fileIds, lastSync } = getDevice(), now = +today.slice(0, 4);
    const read = (): ReportData => ({ meta: getMeta()!, entries: entriesBetween(period.from, period.to), version: dataVersion(), sub });
    const bad = failed.get(sub) ?? new Set<number>();
    failed.set(sub, bad);
    // The current year comes with the normal sync pull, unless its file is on Drive and never arrived.
    const years = yearsFor(period, knownYears()).filter((y) => y !== now || (fileIds[entriesFile(y)] && !lastSync[entriesFile(y)]));
    const want = years.filter((y) => retry || !bad.has(y));
    const known = years.filter((y) => bad.has(y));
    const data = read();
    const later = (want.length ? ensureYears(want).then((r) => r.missing, () => want) : Promise.resolve<number[]>([])).then((missing) => {
      for (const y of want) if (missing.includes(y)) bad.add(y); else bad.delete(y);
      // Sign-out closes the store while a download is still running.
      return { data: getDevice().sub === sub && getMeta() ? read() : data, missing: years.filter((y) => bad.has(y)) };
    });
    return { data, missing: known, later };
  }

  // LLD §6.1: resolves to the note to show under the buttons.
  export async function saveFile(name: string, blob: Blob, kind: 'pdf' | 'xlsx'): Promise<string> {
    try {
      const pick = (window as unknown as { showSaveFilePicker?: (o: object) => Promise<FileSystemFileHandle> }).showSaveFilePicker;
      if (pick) {
        const type = kind === 'pdf' ? { description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }
          : { description: 'Excel', accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] } };
        const w = await (await pick({ suggestedName: name, types: [type] })).createWritable();
        await w.write(blob);
        await w.close();
      } else { // Android TWA, Safari, Firefox
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      }
      return t(kind === 'pdf' ? 'PDF saved.' : 'Excel file saved.');
    } catch (e) {
      const err = e as { name?: string; code?: unknown };
      return err.name === 'AbortError' ? t('Download cancelled.') : `${t('Could not save the file here')} (${err.code || err.name || 'error'}).`;
    }
  }

  export async function exportReport(kind: 'pdf' | 'xlsx', model: Model, ctx: ExportCtx): Promise<string> {
    let blob: Blob;
    try {
      blob = await (kind === 'pdf' ? makePdf : makeXlsx)(model, ctx);
    } catch (e) {
      if ((e as Error).name === 'LibLoadError')
        return t(`${kind === 'pdf' ? 'PDF' : 'Excel'} library did not load. Check your connection and reload.`);
      console.error(e);
      return `${t('Could not save the file here')} (build).`;
    }
    return saveFile(fileName(model, kind), blob, kind);
  }
</script>
