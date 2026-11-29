import { MatTabsModule } from '@angular/material/tabs';
import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { FavouritesComponent } from './favourites.component';
import { ComparisonComponent } from './comparison.component';
import { WorkspaceStore } from './workspace.store';

@Component({
  imports: [MatTabsModule, RouterLink, MatButtonModule, FavouritesComponent, ComparisonComponent],
  template: `<section class="favourites-page">
    <h1>Favourites</h1><p>Save exact model variants and compare them with one shared hardware profile.</p>
    <nav mat-tab-nav-bar [tabPanel]="pageViews" aria-label="Favourites views">
      <a mat-tab-link routerLink="/favourites" [queryParams]="{view: 'saved'}" [active]="view() === 'saved'" aria-label="Saved favourites">Saved ({{ s.favourites().length }})</a>
      <a mat-tab-link routerLink="/favourites" [queryParams]="{view: 'compare'}" [active]="view() === 'compare'" aria-label="Full comparison">Comparison ({{ s.comparisons().length }}/4)</a>
    </nav>
    @if (s.replacement(); as id) {
      <section class="replacement-choice" role="alert"><h2>Four candidates selected</h2><p>Replace one with {{ s.name(id) }}, or keep your selection.</p>
        @for (existing of s.comparisons(); track existing) { <button mat-stroked-button (click)="s.replaceComparison(existing)">Replace {{ s.letter(existing) }} · {{ s.name(existing) }}</button> }
        <button mat-button (click)="s.replacement.set(null)">Cancel replacement</button>
      </section>
    }
    @if (s.api.error()) { <p role="alert">{{ s.api.error() }} <button mat-button (click)="s.api.retry()">Retry</button></p> }
    <mat-tab-nav-panel #pageViews>
    <div [hidden]="view() !== 'saved'"><atlas-favourites /></div>
    <div class="full-comparison" [hidden]="view() !== 'compare'"><atlas-comparison /></div>
    </mat-tab-nav-panel>
  </section>`,
})
export class FavouritesPageComponent {
  readonly s = inject(WorkspaceStore);
  readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  readonly view = computed(() => this.params()?.get('view') === 'compare' ? 'compare' : 'saved');
}
