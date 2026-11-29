import { Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import {
  Injectable,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from "@angular/core";
import { AtlasStore } from "../core/atlas.store";
import { changeComparison } from './comparison-data';
import { comparisonPanelExcluded } from './panel-routes';
import {
  EMPTY_PROFILE,
  GPUS,
  Profile,
  Task,
  evaluate,
  compareRecommendations,
  recommendedVariant,
  readWorkspace,
} from "./ranking";
@Injectable({ providedIn: "root" })
export class WorkspaceStore {
  readonly api = inject(AtlasStore);
  private readonly router = inject(Router);
  private readonly routeUrl = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(e => e.urlAfterRedirects)), {initialValue: this.router.url});
  readonly onFavourites = computed(() => this.routeUrl().split(/[?#]/)[0] === '/favourites');
  readonly panelExcluded = computed(() => comparisonPanelExcluded(this.routeUrl()));
  private saved = (() => {
    try {
      return readWorkspace(localStorage.getItem("atlas.workspace.v2") ?? localStorage.getItem("model-atlas.session.v1"));
    } catch {
      return readWorkspace(null);
    }
  })();
  readonly profile = signal(this.saved.profile);
  readonly favourites = signal(this.saved.favourites);
  readonly comparison = signal(this.saved.comparison);
  readonly comparisons = computed(() => this.comparison().ids);
  readonly reference = computed(() => this.comparison().reference);
  readonly replacement = signal<string | null>(null);
  readonly panelOpen = signal(false);
  readonly panelView = signal<'saved' | 'compare'>('saved');
  readonly panelModal = signal(false);
  readonly comparisonOnly = signal(false);
  readonly task = signal<Task>("All tasks");
  readonly search = signal("");
  readonly view = signal("Table");
  readonly chartView = computed(
    () => this.view() === "Bars" || this.view() === "Plot",
  );
  readonly sort = signal("score");
  readonly descending = signal(true);
  readonly selected = signal<Record<string, string>>({});
  readonly preview = signal<string | null>(null);
  readonly message = signal("", { equal: () => false });
  readonly resultsCurrent = computed(() => {
    const p = this.profile(), h = this.api.evaluation()?.settings;
    return this.api.current() && !this.api.evaluating() && !this.api.error() && !!h &&
      h.gpuGiB === (p.vram ?? 0) && h.bandwidthGBps === p.bandwidth && h.contextTokens === p.context && (h.ramGiB ?? null) === p.ram;
  });
  readonly entered = computed(() => {
    const p = this.profile();
    return (
      !!p.gpu ||
      p.vram !== null ||
      p.bandwidth !== null
    );
  });
  readonly all = computed(() =>
    (this.api.catalog()?.artifacts ?? []).map((a) =>
      evaluate(
        this.api.release(a.releaseId)!,
        a,
        this.resultsCurrent() ? (this.api.estimate(a.id)?.scenario ?? null) : null,
        this.profile(),
        this.task(),
        this.api.evaluating() ? "pending" : this.api.error() ? "failed" : this.api.current() ? "ready" : "pending",
      ),
    ),
  );
  readonly comparisonRows = computed(() => this.comparisons().map(id => this.row(id)).filter(x => !!x));
  readonly chartRows = computed(() => {
    const selected = this.comparisonRows();
    return this.comparisonOnly() ? selected : [...this.visible(), ...selected.filter(x => !this.visible().some(v => v.a.id === x.a.id))];
  });
  readonly rows = computed(() =>
    (this.api.catalog()?.releases ?? []).map(
      (r) =>
        this.all().find((x) => x.a.id === this.selected()[r.id]) ??
        recommendedVariant(this.all().filter((x) => x.r.id === r.id))!,
    ),
  );
  readonly top = computed(() =>
    (this.api.catalog()?.releases ?? [])
      .map(r => recommendedVariant(this.all().filter(x => x.r.id === r.id)))
      .filter(x => !!x && (!this.entered() || x.eligible))
      .sort((a,b) => this.entered() ? compareRecommendations(a,b) :
        (b.r.downloadsLastMonth ?? 0)-(a.r.downloadsLastMonth ?? 0) || a.r.id.localeCompare(b.r.id))
      .slice(0,5)
      .map(x => this.rows().find(row => row.r.id === x.r.id)!),
  );
  readonly visible = computed(() =>
    this.rows()
      .filter((x) =>
        (x.r.name + " " + x.r.publisher)
          .toLowerCase()
          .includes(this.search().toLowerCase()) && (this.task() === 'All tasks' || x.r.tasks.includes(this.task())),
      )
      .sort((a, b) => {
        if (this.sort() === "score" && this.entered()) return compareRecommendations(a,b) * (this.descending() ? 1 : -1);
        const value = (x: typeof a): number | string | null =>
          this.sort() === "name"
            ? x.r.name
            : this.sort() === "parameters"
              ? x.r.totalParameters
              : this.sort() === "context"
                ? x.r.contextLimit
                : this.sort() === "memory"
                  ? (x.e?.totalGiB ?? null)
                  : this.sort() === "speed"
                    ? (x.speed?.typical ?? null)
                    : this.entered()
                      ? x.score
                      : x.r.downloadsLastMonth;
        const av = value(a),
          bv = value(b);
        if (av === null) return bv === null ? a.r.id.localeCompare(b.r.id) : 1;
        if (bv === null) return -1;
        return (
          (typeof av === "string"
            ? av.localeCompare(String(bv))
            : av - Number(bv)) * (this.descending() ? -1 : 1) ||
          a.r.id.localeCompare(b.r.id)
        );
      }),
  );
  constructor() {
    this.api.baseline.set(null);
    effect(() => { if (this.panelExcluded() && this.panelOpen()) this.panelOpen.set(false); });
    effect(() => {
      const p = this.profile();
      untracked(() =>
        this.api.setHardware({
          gpuGiB: p.vram ?? 0,
          bandwidthGBps: p.bandwidth && p.bandwidth > 0 ? p.bandwidth : null,
          minimumTokensPerSecond: 0,
          ramGiB: p.ram,
          contextTokens: p.context,
          cachePrecision: "f16",
          concurrency: 1,
        }),
      );
    });
    effect(() => {
      try {
        localStorage.setItem(
          "atlas.workspace.v2",
          JSON.stringify({
            profile: this.profile(),
            favourites: this.favourites(),
            comparison: this.comparison(),
          }),
        );
      } catch {
        this.message.set(
          "Local storage unavailable; this session still works.",
        );
      }
    });
  }
  patch(p: Partial<Profile>) {
    this.profile.update((v) => ({ ...v, ...p }));
  }
  gpu(name: string | null) {
    const g = GPUS.find((x) => x.name === name);
    this.patch({
      gpu: g?.name ?? '',
      vram: g?.vram ?? null,
      bandwidth: g?.bandwidth ?? null,
    });
  }
  number(key: "ram" | "context", value: string) {
    const n = value === "" ? null : Number(value) * (key === 'context' ? 1024 : 1);
    const max = key === 'ram' ? 2048 : 1048576;
    if (
      (n === null && key !== "context") ||
      (n !== null &&
        Number.isFinite(n) &&
        n >= (key === "context" ? 256 : 0) &&
        n <= max &&
        (key !== "context" || Number.isInteger(n)))
    ) {
      this.patch({ [key]: n });
      this.message.set("");
    } else this.message.set("Invalid value. Use the displayed range.");
  }
  variant(release: string, id: string) {
    if (this.preview() && this.row(this.preview()!)?.r.id === release)
      this.preview.set(id);
    this.selected.update((v) => ({ ...v, [release]: id }));
  }
  row(id: string) {
    return this.all().find((x) => x.a.id === id);
  }
  toggle(id: string) {
    const saved = this.favourites().includes(id);
    if (!saved && !this.api.artifact(id)) return;
    this.favourites.update(ids => saved ? ids.filter(x => x !== id) : [...ids, id]);
    this.message.set(saved ? (this.comparisons().includes(id) ? 'Favourite removed. This variant remains in comparison.' : 'Favourite removed.') : 'Favourite saved.');
  }
  compare(id: string) {
    if (!this.api.artifact(id)) return;
    this.panelView.set('compare');
    if (!this.panelExcluded()) this.panelOpen.set(true);
    if (this.comparisons().includes(id)) return;
    if (this.comparisons().length === 4) this.replacement.set(id);
    else this.comparison.update(state => changeComparison(state, 'add', id));
  }
  replaceComparison(id: string) {
    const next = this.replacement();
    if (next && this.api.artifact(next)) this.comparison.update(state => changeComparison(state, 'replace', next, id));
    this.replacement.set(null);
  }
  removeComparison(id: string) {
    this.comparison.update(state => changeComparison(state, 'remove', id));
    this.message.set('Removed from comparison. Saved favourites are unchanged.');
  }
  setReference(id: string) {
    this.comparison.update(state => changeComparison(state, 'reference', id));
  }
  letter(id: string) {
    const index = this.comparisons().indexOf(id);
    return index < 0 ? '' : 'ABCD'[index];
  }
  name(id: string) {
    const x = this.row(id);
    return x ? `${x.r.name} · ${x.a.quantization}` : `Unavailable artifact: ${id}`;
  }
  outsideFilter(id: string) {
    return !this.visible().some(x => x.a.id === id);
  }
  order(key: string) {
    if (this.sort() === key) this.descending.update((x) => !x);
    else {
      this.sort.set(key);
      this.descending.set(true);
    }
  }
  reset() {
    this.profile.set({ ...EMPTY_PROFILE });

    this.selected.set({});
    this.search.set("");
    this.task.set("All tasks");
    this.message.set("Exploration reset.");
  }
}
