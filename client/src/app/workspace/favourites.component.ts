import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { WorkspaceStore } from './workspace.store';
import { savedVariants } from './comparison-data';
import { SummaryComponent } from './summary.component';

@Component({
  selector: 'atlas-favourites',
  imports: [MatButtonModule, MatInputModule, MatSelectModule, SummaryComponent],
  template: `
    <div class="collection-controls">
      <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Search saved variants</mat-label>
        <input matInput type="search" [value]="search()" (input)="search.set($any($event.target).value)" /></mat-form-field>
      <mat-form-field appearance="outline" subscriptSizing="dynamic"><mat-label>Sort favourites</mat-label>
        <mat-select [value]="sort()" (selectionChange)="sort.set($event.value)">
          @for (option of sorts; track option[0]) { <mat-option [value]="option[0]">{{ option[1] }}</mat-option> }
        </mat-select></mat-form-field>
    </div>
    <p class="muted">{{ s.favourites().length }} saved favourites · Kept on this device.</p>
    <div class="saved-list">
    @for (entry of entries(); track entry.id) {
      <article class="saved-card surface" [attr.data-artifact]="entry.id">
        @if (entry.row; as x) {
          <atlas-summary [row]="x" [showVariants]="false" [showEvidence]="false" (removed)="focusAfterRemoval($event)" />
        } @else {
          <h3>Unavailable saved artifact</h3><p class="artifact-id">{{ entry.id }}</p>
          <p>{{ s.api.loading() ? 'Loading catalog…' : 'This ID is not in the current catalog. Its saved identity is retained; model metadata is unknown.' }}</p>
          <button mat-stroked-button (click)="s.toggle(entry.id); focusAfterRemoval($event)">Remove unavailable favourite</button>
        }
      </article>
    } @empty { <p>{{ s.favourites().length ? 'No saved variants match this search.' : 'Save exact variants with the star in Explorer, Discover or model details.' }}</p> }
    </div>
  `,
})
export class FavouritesComponent {
  readonly s = inject(WorkspaceStore);
  readonly search = signal('');
  readonly sort = signal('recent');
  readonly sorts = [['recent', 'Recently added'], ['name', 'Model name'], ['memory', 'Memory · lowest first'], ['speed', 'Estimated speed · highest first'], ['score', 'Score · highest first']];
  readonly entries = computed(() => savedVariants(this.s.favourites(), this.s.all(), this.search(), this.sort()));
  focusAfterRemoval(event: Event) {
    const card = (event.currentTarget as HTMLElement).closest('article');
    const target = (card?.nextElementSibling ?? card?.previousElementSibling)?.querySelector<HTMLElement>('button') ?? card?.closest('atlas-favourites')?.querySelector<HTMLElement>('input');
    target?.focus({preventScroll: true});
  }
}
