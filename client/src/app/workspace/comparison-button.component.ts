import { MatTooltipModule } from '@angular/material/tooltip';
import { Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { WorkspaceStore } from './workspace.store';

@Component({
  selector: 'atlas-comparison-button',
  imports: [MatTooltipModule, MatButtonModule, MatIconModule],
  template: `<button mat-icon-button [disableRipple]="true" class="comparison-toggle" type="button" [attr.aria-pressed]="s.comparisons().includes(id())"
    [attr.aria-label]="s.comparisons().includes(id()) ? 'Remove from comparison' : 'Add to comparison'"
    [matTooltip]="s.comparisons().includes(id()) ? 'Remove from comparison' : 'Add to comparison'"
    (click)="s.comparisons().includes(id()) ? s.removeComparison(id()) : s.compare(id())"><mat-icon [fontIcon]="s.comparisons().includes(id()) ? 'check' : 'compare_arrows'" /></button>`,
  styles: [`:host { display: inline-flex; vertical-align: middle; }
    button.comparison-toggle {
      --mat-icon-button-hover-state-layer-opacity: 0;
      --mat-icon-button-pressed-state-layer-opacity: 0;
      --mat-icon-button-focus-state-layer-opacity: 0;
      width: 44px; height: 44px; border: 1px solid var(--line); border-radius: var(--radius-control); color: var(--link); background: var(--paper); }
    button.comparison-toggle:hover, button.comparison-toggle[aria-pressed="true"] { background: var(--accent); }`],
})
export class ComparisonButtonComponent {
  readonly s = inject(WorkspaceStore);
  readonly id = input.required<string>();
}
