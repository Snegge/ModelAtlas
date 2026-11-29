import { describe, expect, it } from 'vitest';
import { changeComparison, comparisonFeatures, difference, plotMaximum, savedVariants } from '../src/app/workspace/comparison-data';
import { EMPTY_PROFILE, evaluate, readWorkspace, Row } from '../src/app/workspace/ranking';
import { Artifact, Estimate, Release } from '../src/app/core/models';

const release = {id: 'model', name: 'One model', publisher: 'Provider', tasks: ['Chat'], qualityRating: {score: 70, basis: 'external-curated', sourceUrl: 'https://example.test/rating', asOf: '2026-01-01', note: 'Editorial'}, missingFields: [], contextLimit: 8192} as Release;
const estimate = {status: 'gpu-fit', eligible: true, suitabilityScore: 73, totalGiB: 6, gpuRequiredGiB: 6, speed: {typical: 320, low: 200, high: 400, method: 'bandwidth'}, reasons: [], assumptions: [], contextSatisfied: true} as unknown as Estimate;
const profile = {...EMPTY_PROFILE, gpu: 'test', vram: 12, bandwidth: 360};
function row(id: string, memory: number | null = 6): Row {
  return evaluate(release, {id, releaseId: release.id, quantization: id, sizeBytes: 4 * 2**30, missingFields: []} as unknown as Artifact, {...estimate, totalGiB: memory}, profile, 'All tasks');
}

describe('shared exact-variant comparison', () => {
  it('migrates legacy favourites, retains missing identities and validates persisted selection', () => {
    for (const raw of ['{', 'null', '1', '[]']) expect(readWorkspace(raw).comparison).toEqual({ids: [], reference: null});
    const ids = ['Q4', 'Q5', 'Q8', 'missing', 'fifth', 'sixth'];
    expect(readWorkspace(JSON.stringify({comparisons: ids})).favourites).toEqual(ids);
    const saved = readWorkspace(JSON.stringify({favourites: ids, comparison: {ids: [...ids, 'Q4', null, 2], reference: 'bad'}}));
    expect(saved.favourites).toHaveLength(6);
    expect(saved.comparison).toEqual({ids: ids.slice(0, 4), reference: 'Q4'});
    expect(readWorkspace(JSON.stringify({...saved, comparison: {...saved.comparison, reference: 'missing'}})).comparison.reference).toBe('missing');
  });
  it('keeps four artifacts, rejects duplicates and requires an explicit replacement', () => {
    let state = {ids: [] as string[], reference: null as string | null};
    for (const id of ['Q4', 'Q5', 'Q8', 'other']) state = changeComparison(state, 'add', id);
    expect(state.reference).toBe('Q4');
    expect(changeComparison(state, 'add', 'fifth')).toEqual(state);
    expect(changeComparison(state, 'add', 'Q4')).toEqual(state);
    expect(changeComparison(state, 'replace', 'Q4', 'Q5')).toEqual(state);
    const replaced = changeComparison(state, 'replace', 'fifth', 'Q5');
    expect(replaced.ids).toEqual(['Q4', 'fifth', 'Q8', 'other']);
    expect(state.ids).toEqual(['Q4', 'Q5', 'Q8', 'other']);
    expect(changeComparison(state, 'remove', 'Q4').reference).toBe('Q5');
    expect(changeComparison(state, 'reference', 'Q8').reference).toBe('Q8');
    expect(changeComparison({ids: ['Q4'], reference: 'Q4'}, 'remove', 'Q4')).toEqual({ids: [], reference: null});
  });
  it('filters only the collection, sorts numeric unknowns last, and preserves quantizations', () => {
    const ids = ['Q4', 'Q5', 'Q8', 'gone'];
    const rows = [row('Q4', null), row('Q5', 7), row('Q8', 9)];
    expect(savedVariants(ids, rows, '', 'recent').map(x => x.id)).toEqual([...ids].reverse());
    expect(savedVariants(ids, rows, 'Provider', 'memory').map(x => x.id)).toEqual(['Q5', 'Q8', 'Q4']);
    expect(savedVariants(ids, rows, 'Q8', 'name').map(x => x.id)).toEqual(['Q8']);
    expect(savedVariants(ids, rows, '', 'memory').slice(0, 2).map(x => x.id)).toEqual(['Q5', 'Q8']);
    expect(ids).toEqual(['Q4', 'Q5', 'Q8', 'gone']);
  });
  it('uses compatible evidence, useful differences and explicit over-budget memory', () => {
    const metrics = (x: Row, p = profile) => Object.fromEntries(comparisonFeatures(x, p)[0].rows.map(m => [m.label, m]));
    const a = metrics(row('Q4')), b = metrics(row('Q8', 8.1));
    expect(difference(a['Estimated total memory'], b['Estimated total memory'])).toBe('2.1 GiB less than reference');
    expect(difference(a['Estimated total memory'], b['Estimated generation speed'])).toBe('');
    const incompatible = {...row('Q8'), r: {...release, qualityRating: {...release.qualityRating, sourceUrl: 'https://different.test'}}};
    expect(difference(a['Original-model quality'], metrics(incompatible)['Original-model quality'])).toBe('Different evaluation basis');
    expect(difference(a['Original-model quality'], b['Original-model quality'])).toBe('Same as reference');
    expect(difference({...a['Estimated generation speed'], value: 300}, a['Estimated generation speed'])).toBe('20.0 tokens/s slower than reference');
    expect(metrics(row('Q4'), {...profile, vram: 4})['VRAM remaining / overrun'].text).toBe('2.0 GiB over VRAM budget');
    expect(a['Original-model quality'].detail).toContain('Curated rating');
    expect(a['Requested context'].detail).toBe('8K requested · 8K maximum');
    expect(a['Estimated generation speed'].detail).toContain('200–400');
    expect(comparisonFeatures(row('Q4'), profile)[4].rows[0].text).toBe('Unknown');
  });
  it('keeps GPU fit independent of an unavailable speed estimate', () => {
    const x = evaluate(release, row('Q4').a, {...estimate, speed: null}, profile, 'All tasks', 'ready');
    const metrics = Object.fromEntries(comparisonFeatures(x, profile)[0].rows.map(m => [m.label, m]));
    expect(metrics['GPU suitability'].detail).toBe('Fits fully in GPU memory (estimated).');
    expect(metrics['Estimated generation speed'].text).toBe('Estimate unavailable');
    expect(metrics['Score'].text).toBe('Unknown');
  });
  it('never substitutes stale estimates and includes speeds beyond 200', () => {
    const x = evaluate(release, row('Q4').a, null, profile, 'All tasks', 'failed');
    const metrics = Object.fromEntries(comparisonFeatures(x, profile)[0].rows.map(m => [m.label, m]));
    expect(metrics['Score'].text).toBe('Unknown');
    expect(metrics['Estimated total memory'].text).toBe('Unknown');
    expect(metrics['Estimated generation speed'].text).toContain('retry');
    expect(plotMaximum([row('Q4')])).toBe(350);
    expect(plotMaximum([])).toBe(200);
  });
});
