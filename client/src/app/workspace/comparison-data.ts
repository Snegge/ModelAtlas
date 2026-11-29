import { Profile, Row, contextK } from './ranking';
import { STATUS_LABEL } from '../core/models';

export interface ComparisonSelection { ids: string[]; reference: string | null }
export function changeComparison(state: ComparisonSelection, action: 'add' | 'remove' | 'replace' | 'reference', id: string, replaced?: string): ComparisonSelection {
  let ids = state.ids;
  if (action === 'add' && !ids.includes(id) && ids.length < 4) ids = [...ids, id];
  if (action === 'remove') ids = ids.filter(x => x !== id);
  if (action === 'replace' && ids.includes(replaced!) && !ids.includes(id)) ids = ids.map(x => x === replaced ? id : x);
  const reference = action === 'reference' && ids.includes(id) ? id : ids.includes(state.reference!) ? state.reference : ids[0] ?? null;
  return { ids, reference };
}

export function savedVariants(ids: string[], rows: Row[], search: string, sort: string) {
  const byId = new Map(rows.map(x => [x.a.id, x]));
  const entries = [...ids].reverse().map(id => ({ id, row: byId.get(id) })).filter(({id, row: x}) =>
    (x ? `${x.r.name} ${x.r.publisher} ${x.a.quantization}` : id).toLowerCase().includes(search.trim().toLowerCase()));
  if (sort === 'recent') return entries;
  return entries.sort((a, b) => {
    const value = (x: Row | undefined) => !x ? null : sort === 'name' ? x.r.name : sort === 'memory' ? x.e?.totalGiB ?? null : sort === 'speed' ? x.speed?.typical ?? null : x.score;
    const av = value(a.row), bv = value(b.row);
    if (av === null) return bv === null ? 0 : 1;
    if (bv === null) return -1;
    return typeof av === 'string' ? av.localeCompare(String(bv)) : (av - Number(bv)) * (sort === 'memory' ? 1 : -1);
  });
}

export interface Metric { label: string; text: string; detail?: string; value?: number | null; unit?: string; basis?: string; links?: {label: string; url: string}[] }
export interface FeatureGroup { name: string; rows: Metric[] }
const number = (label: string, value: number | null | undefined, unit: string, basis = unit): Metric =>
  ({ label, value: value ?? null, unit, basis, text: value == null ? 'Unknown' : `${value.toFixed(1)} ${unit}` });
const text = (label: string, value: string | null | undefined): Metric => ({ label, text: value || 'Unknown' });
export function comparisonFeatures(x: Row, p: Profile): FeatureGroup[] {
  const {r, a, e, speed} = x, q = r.qualityRating, ref = r.referenceQuality;
  const qualityBasis = q.basis === 'external-curated' ? `curated:${q.sourceUrl}:${q.asOf}` : `benchmark:${ref?.suite}:${ref?.conditionsHash}:${ref?.harnessRevision}:${ref?.precision}`;
  const free = p.vram != null && e?.gpuRequiredGiB != null ? p.vram - e.gpuRequiredGiB : null;
  const quality = number('Original-model quality', x.q, '/ 100', qualityBasis);
  quality.detail = q.basis === 'external-curated' ? 'Curated rating · not measured' : 'Measured reference benchmark index';
  return [
    { name: 'Key metrics', rows: [
      { ...number('Score', x.score, '/ 100', `score:${qualityBasis}`), text: x.score == null ? 'Unknown' : `${x.score} / 100` },
      { ...text('GPU suitability', STATUS_LABEL[x.status]), detail: x.status === 'gpu-fit' ? 'Fits fully in GPU memory (estimated).' : x.assessmentMessage },
      number('Estimated total memory', e?.totalGiB, 'GiB'),
      { ...number('VRAM remaining / overrun', free, 'GiB'), text: free == null ? 'Unknown' : `${Math.abs(free).toFixed(1)} GiB ${free < 0 ? 'over VRAM budget' : 'remaining'}` },
      { ...number('Estimated generation speed', speed?.typical, 'tokens/s', speed?.method), text: speed ? `~${speed.typical.toFixed(1)} tokens/s` : x.speedMessage, detail: speed ? `Estimated range ${speed.low}–${speed.high} tokens/s` : undefined },
      { ...text('Requested context', e?.contextSatisfied == null ? 'Unknown' : e.contextSatisfied ? 'Satisfied' : 'Not satisfied'), detail: `${contextK(p.context)} requested · ${contextK(r.contextLimit)} maximum` },
      quality,
    ] },
    { name: 'Memory breakdown', rows: [number('Weights', e?.weightsGiB, 'GiB'), number('KV cache', e?.cacheGiB, 'GiB'), number('Runtime', e?.runtimeGiB, 'GiB'), number('Reserve', e?.safetyGiB, 'GiB')] },
    { name: 'Score breakdown', rows: [number('Quality contribution', e?.scoreBreakdown?.quality, '/ 45', qualityBasis), number('GPU fit contribution', e?.scoreBreakdown?.fit, '/ 25'), number('Speed contribution', e?.scoreBreakdown?.speed, '/ 15'), number('VRAM utilization contribution', e?.scoreBreakdown?.utilization, '/ 15')] },
    { name: 'Model & artifact', rows: [number('Total parameters', r.totalParameters == null ? null : r.totalParameters / 1e9, 'B'), number('Active parameters', r.activeParameters == null ? null : r.activeParameters / 1e9, 'B'), text('Maximum context', contextK(r.contextLimit)), text('Tasks (intended uses)', r.tasks.join(', ')), text('License', r.license), number('File size', a.sizeBytes / 2 ** 30, 'GiB')] },
    { name: 'Measured benchmarks & conditions', rows: [
      number('IFEval · v2 strict · 0-shot', ref ? ref.values[0] * 100 : null, '/ 100', ref?.conditionsHash),
      number('MMLU-Pro · v0.1 · 5-shot', ref ? ref.values[1] * 100 : null, '/ 100', ref?.conditionsHash),
      text('Evaluation conditions', ref ? `${ref.suite} · ${ref.precision} · evaluated ${ref.evaluatedAt} · harness ${ref.harnessRevision} · conditions ${ref.conditionsHash}` : 'No measured benchmark evidence available'),
      text('Benchmark model revision', ref?.modelRevision),
    ] },
    { name: 'Sources, assumptions & missing data', rows: [
      {...text('Quality evidence', `${q.note} Checked ${q.asOf}.`), links: [{label: 'Quality source', url: q.sourceUrl}]},
      {...text('Model provenance', `Revision ${r.revision} · retrieved ${r.retrievedAt} · context metadata: ${r.contextSource}`), links: [{label: 'Model card', url: r.modelCardUrl}, {label: 'Architecture source', url: r.architecture?.sourceUrl}, {label: 'Task source', url: r.taskSource}]},
      {...text('Artifact provenance', `Revision ${a.revision} · retrieved ${a.retrievedAt} · ${a.mappingVerification}`), links: [{label: 'Artifact source', url: a.sourceUrl}]},
      {...text('Benchmark source revision', ref?.sourceRevision), links: ref ? [{label: 'Benchmark source', url: ref.sourceUrl}] : []},
      text('Estimation assumptions', e ? `${e.estimatorVersion}. ${e.assumptions.join(' ')} ${speed?.method ?? ''}` : 'Calculation unavailable for current settings'),
      text('Runtime & limitations', e ? `${e.runtimeCompatibility}. ${e.reasons.join(' ')}` : 'Unknown'),
      text('Missing data', [...r.missingFields, ...a.missingFields, ...(!e ? ['Current estimate'] : []), ...(!speed ? ['Generation speed'] : []), ...(!ref ? ['Measured benchmarks'] : []), 'Quantized quality measurements'].join(', ')),
    ] },
  ];
}

export function difference(metric: Metric, reference: Metric): string {
  if (metric.value == null || reference.value == null || !metric.unit || metric.unit !== reference.unit) return '';
  if (metric.basis !== reference.basis) return 'Different evaluation basis';
  const delta = metric.value - reference.value;
  const unit = metric.unit.startsWith('/') ? 'points' : metric.unit;
  if (Math.abs(delta) < 0.05) return 'Same as reference';
  const direction = metric.unit === 'tokens/s' ? (delta < 0 ? 'slower' : 'faster') : (delta < 0 ? 'less' : 'more');
  return `${Math.abs(delta).toFixed(1)} ${unit} ${direction} than reference`;
}

export function plotMaximum(rows: Row[]) {
  return Math.max(200, Math.ceil(Math.max(0, ...rows.map(x => x.speed?.typical ?? 0)) / 50) * 50);
}
