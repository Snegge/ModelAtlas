import { MatTabsModule } from '@angular/material/tabs';
import { Component, ElementRef, OnDestroy, effect, inject, untracked, viewChild } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { FavouritesComponent } from './favourites.component';
import { ComparisonComponent } from './comparison.component';
import { WorkspaceStore } from './workspace.store';
import { SnackbarComponent } from '../components/snackbar.component';

@Component({
  selector: 'atlas-comparison-panel',
  imports: [MatTabsModule, A11yModule, MatButtonModule, MatIconModule, FavouritesComponent, ComparisonComponent, SnackbarComponent],
  template: `
    <div class="comparison-shell" [cdkTrapFocus]="s.panelOpen() && s.panelModal()" [attr.role]="s.panelOpen() && s.panelModal() ? 'dialog' : 'region'"
      [attr.aria-modal]="s.panelOpen() && s.panelModal() ? true : null" aria-label="Favourites and comparison" (keydown.escape)="escape($event)">
      <aside class="global-comparison-panel" id="global-comparison-panel" [class.is-open]="s.panelOpen()" [class.route-excluded]="s.panelExcluded()" [attr.inert]="s.panelOpen() ? null : ''" [attr.aria-hidden]="!s.panelOpen()" aria-label="Favourites & Compare">
        <header class="comparison-panel-header">
          <div class="panel-title"><h2>Favourites & Compare</h2><button #closeButton mat-icon-button aria-label="Close favourites and comparison" (click)="close()"><mat-icon fontIcon="close" /></button></div>
          <nav mat-tab-nav-bar [tabPanel]="panelViews" aria-label="Panel views">
            <a mat-tab-link [active]="s.panelView() === 'saved'" (click)="s.panelView.set('saved')">Favourites ({{ s.favourites().length }})</a>
            <a mat-tab-link [active]="s.panelView() === 'compare'" (click)="s.panelView.set('compare')">Comparison ({{ s.comparisons().length }}/4)</a>
          </nav>
        </header>
        @if (s.replacement(); as id) {
          <section class="replacement-choice" role="alert" tabindex="-1" #replacementChoice aria-label="Replace a comparison candidate">
            <h3>Four candidates selected</h3><p>Replace one with {{ s.name(id) }}, or cancel to keep the selection.</p>
            @for (existing of s.comparisons(); track existing) {
              <button mat-stroked-button (click)="s.replaceComparison(existing)">Replace {{ s.letter(existing) }} · {{ s.name(existing) }}</button>
            }
            <button mat-button (click)="s.replacement.set(null)">Cancel replacement</button>
          </section>
        }
        <mat-tab-nav-panel #panelViews>
        <div class="panel-view saved-panel-view" [hidden]="s.panelView() !== 'saved'"><atlas-favourites /></div>
        <div class="panel-view compare-panel-view" [hidden]="s.panelView() !== 'compare'"><atlas-comparison [compact]="true" /></div>
        </mat-tab-nav-panel>
      </aside>
      <atlas-snackbar />
      <button #trigger mat-flat-button class="global-comparison-trigger" [hidden]="s.panelOpen() || s.panelExcluded()" aria-label="Favourites & Compare" aria-controls="global-comparison-panel" [attr.aria-expanded]="s.panelOpen()" (click)="toggle()">
        <mat-icon fontIcon="compare_arrows" /><span>Favourites</span>
      </button>
    </div>
  `,
})
export class ComparisonPanelComponent implements OnDestroy {
  readonly s = inject(WorkspaceStore);
  readonly closeButton = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  readonly replacementChoice = viewChild<ElementRef<HTMLElement>>('replacementChoice');
  private readonly media = matchMedia('(max-width: 1199px)');
  private readonly resize = () => this.s.panelModal.set(this.media.matches);
  private previousFocus: HTMLElement | null = null;
  private previousScroll = 0;
  constructor() {
    this.resize();
    this.media.addEventListener('change', this.resize);
    effect(() => {
      const open = this.s.panelOpen();
      untracked(() => {
        if (open) {
          this.previousFocus = document.activeElement as HTMLElement;
          this.previousScroll = scrollY;
          requestAnimationFrame(() => this.closeButton()?.nativeElement.focus({preventScroll: true}));
        }
      });
    });
    effect(onCleanup => {
      if (!this.s.panelOpen() || !this.s.panelModal()) return;
      const previous = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => this.closeButton()?.nativeElement.focus({preventScroll: true}));
      onCleanup(() => { document.body.style.overflow = previous; });
    });
    effect(() => {
      const target = this.replacementChoice();
      if (target) requestAnimationFrame(() => target.nativeElement.focus({preventScroll: true}));
    });
  }
  toggle() { if (this.s.panelOpen()) this.close(); else this.s.panelOpen.set(true); }
  close() {
    const modal = this.s.panelModal();
    this.s.panelOpen.set(false);
    requestAnimationFrame(() => {
      if (modal) scrollTo({top: this.previousScroll, behavior: 'instant'});
      const target = this.previousFocus?.isConnected && !this.previousFocus.closest('.global-comparison-panel') ? this.previousFocus : this.trigger()?.nativeElement;
      target?.focus({preventScroll: true});
    });
  }
  escape(event: Event) {
    if (!this.s.panelOpen()) return;
    event.stopPropagation();
    if (this.s.replacement()) this.s.replacement.set(null); else this.close();
  }
  ngOnDestroy() { this.media.removeEventListener('change', this.resize); }
}
