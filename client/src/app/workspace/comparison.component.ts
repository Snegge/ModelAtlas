import { MatIconModule } from '@angular/material/icon';
import { AfterViewInit, Component, ElementRef, OnDestroy, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatMenuModule } from '@angular/material/menu';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatTooltipModule } from '@angular/material/tooltip';
import { WorkspaceStore } from './workspace.store';
import { GPUS, contextK, SCORE_HINT } from './ranking';
import { comparisonFeatures } from './comparison-data';
import { MemoryComponent } from '../components/memory.component';

@Component({
  selector: 'atlas-comparison',
  imports: [MatIconModule, NgTemplateOutlet, RouterLink, MatButtonModule, MatInputModule, MatSelectModule, MatExpansionModule, MatMenuModule, MatTooltipModule, MemoryComponent],
  host: {'[class.comparison-pair]': 'pairMode()', '[class.comparison-wide]': '!pairMode()'},
  template: `
    <mat-expansion-panel class="comparison-settings workspace-disclosure">
      <mat-expansion-panel-header aria-label="Comparison settings">
        <mat-panel-title><span>Comparison settings<small>{{ settingsSummary() }}</small></span></mat-panel-title>
      </mat-expansion-panel-header>
      <div class="comparison-form">
        <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Comparison GPU</mat-label>
          <mat-select [value]="s.profile().gpu" (selectionChange)="s.gpu($event.value)">
            <mat-option value="">No GPU selected</mat-option>
            @for (gpu of gpus; track gpu.name) { <mat-option [value]="gpu.name">{{ gpu.name }}</mat-option> }
          </mat-select></mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Comparison context (K tokens)</mat-label>
          <input matInput type="number" min="0.25" max="1024" step="0.25" [value]="s.profile().context / 1024" (change)="s.number('context', $any($event.target).value)" /></mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Comparison RAM (GiB)</mat-label>
          <input matInput type="number" min="0" max="2048" [value]="s.profile().ram" (change)="s.number('ram', $any($event.target).value)" /></mat-form-field>
      </div>
      <p class="small muted">Uses your shared hardware profile across Model Atlas. Task tags describe intended uses, not task-specific scores.</p>
    </mat-expansion-panel>
    @if (s.api.error()) { <p class="comparison-status" role="alert">{{ s.api.error() }} <button mat-button (click)="s.api.retry()">Retry</button></p> }
    @else if (s.api.loading() || !s.resultsCurrent()) { <p class="comparison-status" role="status">Updating estimates for the current settings…</p> }
    @if (!s.comparisons().length) {
      <div class="comparison-empty"><h2>Choose variants to compare</h2><p>Use the compare icon in the Favourites tab, Explorer or Discover to choose up to four variants.</p></div>
    }
    <div class="comparison-sticky" tabindex="-1" [hidden]="!s.comparisons().length">
      <div class="comparison-heads" [style.grid-template-columns]="columns()">
        @if (!pairMode()) { <div class="comparison-axis">Compared on the same hardware</div> }
        @for (id of visibleIds(); track id; let column = $index) {
          <div class="comparison-model" [attr.data-artifact]="id">
            <div class="comparison-model-toolbar">
              @if (pairMode() && s.comparisons().length > 2) {
                <button mat-button class="partner-picker" [matMenuTriggerFor]="partnerMenu" [attr.aria-label]="column === 0 ? 'Left variant' : 'Right variant'">
                  {{ s.letter(id) }} · Model <mat-icon iconPositionEnd fontIcon="expand_more" />
                </button>
                <mat-menu #partnerMenu="matMenu">
                  @for (candidate of s.comparisons(); track candidate) { @if (candidate !== visibleIds()[1 - column]) {
                    <button mat-menu-item (click)="choose(column, candidate)" [attr.aria-current]="candidate === id ? 'true' : null">{{ s.letter(candidate) }} · {{ s.name(candidate) }}</button>
                  } }
                </mat-menu>
              } @else { <span class="comparison-role">{{ s.letter(id) }} · Model</span> }
              <button mat-icon-button class="comparison-model-menu" [matMenuTriggerFor]="modelMenu" [attr.aria-label]="'Actions for ' + s.letter(id) + ': ' + s.name(id)"><mat-icon fontIcon="more_vert" /></button>
              <mat-menu #modelMenu="matMenu">
                <button mat-menu-item (click)="remove(id)">Remove from comparison</button>
              </mat-menu>
            </div>
            @if (s.row(id); as x) {
              <a class="model-name-link" [routerLink]="['/models', x.r.id]" (click)="s.variant(x.r.id, id)">{{ x.r.name }}</a>
              <span class="comparison-quantization">{{ x.a.quantization }}</span>
            } @else { <strong>{{ id }}</strong><small>Unavailable in the current catalog. Use the actions menu to remove it.</small> }
          </div>
        }
        @if (s.comparisons().length === 1) { <div class="comparison-vacant"><strong>Choose a partner</strong><p>Add another variant from the Favourites tab or catalog.</p></div> }
      </div>
    </div>
    @if (groups().length) {
      <ng-container [ngTemplateOutlet]="featureTable" [ngTemplateOutletContext]="{index: 0}" />
      @for (group of groups().slice(1); track group.name; let i = $index) {
        <mat-expansion-panel class="comparison-group workspace-disclosure">
          <mat-expansion-panel-header><mat-panel-title>{{ group.name }}</mat-panel-title></mat-expansion-panel-header>
          <ng-container [ngTemplateOutlet]="featureTable" [ngTemplateOutletContext]="{index: i + 1}" />
        </mat-expansion-panel>
      }
    }
    <ng-template #memoryLegend>
        <div class="comparison-legend">
        <div class="compact-legend"><span><i class="weights"></i>Weights</span><span><i class="cache"></i>KV cache</span><span><i class="runtime"></i>Runtime</span><span><i class="safety"></i>Reserve</span></div>
        <small>Estimated memory · shared scale {{ memoryScale().toFixed(1) }} GiB.</small>
      </div>
    </ng-template>
    <ng-template #featureTable let-index="index">
      <table class="comparison-table" [class.key-metrics]="index === 0">
        <caption class="sr-only">{{ groups()[index].name }}</caption>
        <colgroup>@if (!pairMode()) { <col style="width:18%" /> } @for (id of visibleIds(); track id) { <col /> } @if (s.comparisons().length === 1) { <col /> }</colgroup>
        <thead class="sr-only"><tr>@if (!pairMode()) { <th scope="col">Feature</th> } @for (id of visibleIds(); track id) { <th scope="col">{{ s.name(id) }}</th> } @if (s.comparisons().length === 1) { <th scope="col">Partner not selected</th> }</tr></thead>
        <tbody>
        @for (metric of groups()[index].rows; track metric.label; let n = $index) {
          @if (pairMode()) { <tr class="comparison-metric-label"><th colspan="2" scope="colgroup">{{ metric.label }}@if (metric.label === 'Estimated total memory') { <ng-container [ngTemplateOutlet]="memoryLegend" /> }</th></tr> }
          <tr>
            @if (!pairMode()) { <th scope="row">{{ metric.label }}@if (metric.label === 'Estimated total memory') { <ng-container [ngTemplateOutlet]="memoryLegend" /> }</th> }
            @for (id of visibleIds(); track id) {
              <td [attr.data-metric]="metric.label" [attr.data-artifact]="id">
                @if (features().get(id)?.[index]?.rows?.[n]; as cell) {
                  @if (metric.label === 'Score') {
                    <strong class="comparison-score" tabindex="0" [matTooltip]="scoreHint">{{ cell.text }}</strong>
                  } @else if (metric.label !== 'Estimated total memory') { <span class="metric-value">{{ cell.text }}</span> }
                  @if (cell.detail) { <small class="metric-detail">{{ cell.detail }}</small> }
                  @if (metric.label === 'Estimated total memory') {
                    @if (s.row(id)?.e; as estimate) { <div class="card-memory"><div class="card-memory-heading"><span>{{ cell.text }} estimated</span><span>{{ free(id) }}</span></div><atlas-memory [estimate]="estimate" [compact]="true" [scaleGiB]="memoryScale()" /></div> } @else { Unknown memory }
                  }
                  @for (link of cell.links ?? []; track link.label) { @if (link.url) { <a [href]="link.url" target="_blank" rel="noopener noreferrer">{{ link.label }}</a> } }
                } @else { Unknown · artifact unavailable }
              </td>
            }
            @if (s.comparisons().length === 1) { <td><span class="sr-only">Partner not selected</span></td> }
          </tr>
        }
        </tbody>
      </table>
      @if (index === 0) { <p class="comparison-evidence-note">Speed ranges are heuristic estimates, not confidence intervals. Quality describes the original model; quantization effects are unmeasured.</p> }
    </ng-template>
  `,
})
export class ComparisonComponent implements AfterViewInit, OnDestroy {
  readonly s = inject(WorkspaceStore);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  readonly compact = input(false);
  readonly width = signal(0);
  readonly pairMode = computed(() => this.compact() || this.width() < 860);
  readonly chosen = signal<string[]>([]);
  readonly visibleIds = computed(() => {
    const ids = this.s.comparisons();
    if (!this.pairMode()) return ids;
    return [...this.chosen().filter(id => ids.includes(id)), ...ids.filter(id => !this.chosen().includes(id))].slice(0, 2);
  });
  choose(column: number, id: string) {
    const pair = [...this.visibleIds()];
    pair[column] = id;
    this.chosen.set(pair);
  }
  free(id: string) {
    const required = this.s.row(id)?.e?.gpuRequiredGiB;
    const budget = this.s.profile().vram;
    if (required == null || budget == null) return 'Unknown free';
    const free = budget - required;
    return `${Math.abs(free).toFixed(1)} GiB ${free < 0 ? 'over budget' : 'free'}`;
  }
  readonly columns = computed(() => `${this.pairMode() ? '' : '18% '}repeat(${Math.max(2, this.visibleIds().length)}, minmax(0, 1fr))`);
  readonly features = computed(() => new Map(this.s.comparisonRows().map(x => [x.a.id, comparisonFeatures(x, this.s.profile())])));
  readonly groups = computed(() => this.features().values().next().value ?? []);
  readonly memoryScale = computed(() => Math.max(1, this.s.profile().vram ?? 0, ...this.s.comparisonRows().map(x => x.e?.totalGiB ?? 0)));
  readonly settingsSummary = computed(() => `${this.s.profile().gpu || 'No GPU selected'} · ${contextK(this.s.profile().context)} context`);
  readonly gpus = GPUS;
  readonly scoreHint = SCORE_HINT;
  private observer?: ResizeObserver;
  private previousScrollPadding = '';
  remove(id: string) {
    this.s.removeComparison(id);
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>(this.s.comparisons().length ? '.comparison-model-menu' : '.comparison-settings mat-expansion-panel-header')?.focus({preventScroll: true}));
  }
  ngAfterViewInit() {
    const host = this.host.nativeElement;
    const sticky = host.querySelector<HTMLElement>('.comparison-sticky')!;
    const scrollport = host.closest<HTMLElement>('.panel-view');
    const header = document.querySelector<HTMLElement>('.app-header');
    this.previousScrollPadding = document.documentElement.style.scrollPaddingTop;
    this.observer = new ResizeObserver(() => {
      if (host.clientWidth) this.width.set(host.clientWidth);
      const top = this.compact() ? 0 : header?.offsetHeight ?? 0;
      sticky.style.top = `${top}px`;
      if (scrollport) scrollport.style.scrollPaddingTop = `${sticky.offsetHeight + 16}px`;
      else document.documentElement.style.scrollPaddingTop = host.clientWidth ? `${top + sticky.offsetHeight + 16}px` : this.previousScrollPadding;
    });
    this.observer.observe(host);
    this.observer.observe(sticky);
    if (header && !this.compact()) this.observer.observe(header);
  }
  ngOnDestroy() {
    this.observer?.disconnect();
    if (!this.compact()) document.documentElement.style.scrollPaddingTop = this.previousScrollPadding;
  }
}
