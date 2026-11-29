import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { MatDialogModule, MatDialogRef } from "@angular/material/dialog";
import { MatButtonModule } from "@angular/material/button";
import { MatInputModule } from "@angular/material/input";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatIconModule } from "@angular/material/icon";
import { CommunityApi } from "../community/community-api";

@Component({
  standalone: true,
  imports: [
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatInputModule,
    MatFormFieldModule,
    MatIconModule,
  ],
  template: `<h2 mat-dialog-title>Delete account?</h2>
    <form #form="ngForm" (ngSubmit)="form.valid && confirm()">
      <mat-dialog-content
        ><p>
          Your profile will be removed and your contributions anonymized. This
          cannot be undone.
        </p>
        <mat-form-field appearance="outline" subscriptSizing="dynamic"
          ><mat-label>Current password</mat-label
          ><input
            matInput
            name="password"
            [(ngModel)]="password"
            type="password"
            required
            autocomplete="current-password"
        /></mat-form-field>
        @if (error()) {
          <p role="alert" class="error">{{ error() }}</p>
        }</mat-dialog-content
      ><mat-dialog-actions align="end"
        ><button
          mat-stroked-button
          type="button"
          [disabled]="busy()"
          (click)="dialog.close(false)"
        >
          Cancel</button
        ><button
          mat-flat-button
          class="delete destructive-action"
          [disabled]="busy() || form.invalid"
        >
          <mat-icon fontIcon="delete_outline"></mat-icon
          >{{ busy() ? "Deleting…" : "Delete account permanently" }}
        </button></mat-dialog-actions
      >
    </form>`,
  styles: [
    `
      mat-form-field {
        width: 100%;
        margin-block: var(--space-16);
      }
      .error {
        color: var(--mat-sys-error);
      }
      mat-dialog-actions {
        gap: var(--space-8);
      }
    `,
  ],
})
export class DeleteAccountDialogComponent {
  readonly dialog = inject(MatDialogRef<DeleteAccountDialogComponent>);
  private readonly api = inject(CommunityApi);
  readonly busy = signal(false);
  readonly error = signal("");
  password = "";
  async confirm() {
    if (this.busy() || !this.password) return;
    this.busy.set(true);
    this.error.set("");
    this.dialog.disableClose = true;
    try {
      await this.api.write("DELETE", "/api/account", {
        password: this.password,
        confirmation: "DELETE",
      });
      this.password = "";
      await this.api.refreshSession();
      this.dialog.close(true);
    } catch (e) {
      this.error.set(
        e instanceof Error
          ? e.message
          : "Could not delete account. Please retry.",
      );
    } finally {
      this.busy.set(false);
      this.dialog.disableClose = false;
    }
  }
}
