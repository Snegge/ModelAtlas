import { Component, inject, input, output, signal } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { CommunityApi } from "../community/community-api";

@Component({
  selector: "atlas-avatar-editor",
  standalone: true,
  imports: [MatButtonModule, MatIconModule],
  template: `<div class="avatar-editor">
    @if (preview() || avatarUrl()) {
      <img
        class="avatar"
        [src]="preview() || avatarUrl()"
        [alt]="preview() ? 'Selected avatar preview' : 'Your avatar'"
      />
    } @else {
      <span class="avatar initials" aria-label="Avatar initials">{{
        username().slice(0, 2).toUpperCase() || "MA"
      }}</span>
    }
    <div class="avatar-actions">
      <button
        mat-stroked-button
        type="button"
        [disabled]="busy()"
        (click)="fileInput.click()"
      >
        <mat-icon fontIcon="upload"></mat-icon
        >{{ preview() || avatarUrl() ? "Change picture" : "Choose picture" }}
      </button>
      @if (preview() || avatarUrl()) {
        <button mat-button type="button" [disabled]="busy()" (click)="remove()">
          <mat-icon fontIcon="delete_outline"></mat-icon>Delete picture
        </button>
      }
    </div>
    <input
      #fileInput
      hidden
      type="file"
      accept="image/png,image/jpeg"
      [attr.aria-label]="
        persist()
          ? 'Avatar image (PNG or JPEG, up to 2 MB)'
          : 'Avatar (optional, PNG or JPEG up to 2 MB)'
      "
      (change)="choose($event)"
    />
    <p class="hint">
      PNG or JPEG, up to 2 MB.
      {{
        persist() ? "Changes save automatically." : "Optional profile picture."
      }}
    </p>
    @if (error()) {
      <p class="avatar-error" role="alert">{{ error() }}</p>
    }
    @if (busy()) {
      <p class="hint" role="status">
        {{ persist() ? "Updating picture…" : "Reading picture…" }}
      </p>
    }
  </div>`,
  styles: [
    `
      :host {
        display: block;
        margin-block: var(--space-24);
      }
      .avatar-editor {
        display: grid;
        grid-template-columns: 112px minmax(0, 1fr);
        align-items: center;
        gap: var(--space-12) var(--space-16);
      }
      .avatar {
        width: 112px;
        height: 112px;
        border-radius: 50%;
        object-fit: cover;
      }
      .initials {
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--accent);
        color: var(--link);
        font-size: var(--text-title);
        font-weight: var(--weight-semibold);
      }
      .avatar-actions {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--space-8);
        min-width: 0;
      }
      .avatar-actions button {
        max-width: 100%;
        height: auto;
        min-height: 44px;
        white-space: normal;
      }
      .hint,
      .avatar-error {
        grid-column: 1/-1;
        margin: 0;
        font-size: var(--text-caption);
      }
      .hint {
        color: var(--muted);
      }
      .avatar-error {
        color: var(--mat-sys-error);
      }
    `,
  ],
})
export class AvatarEditorComponent {
  readonly username = input("");
  readonly avatarUrl = input<string | null>(null);
  readonly persist = input(false);
  readonly changed = output<string | null>();
  readonly busyChange = output<boolean>();
  readonly preview = signal("");
  readonly busy = signal(false);
  readonly error = signal("");
  private readonly api = inject(CommunityApi);
  async choose(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || this.busy()) return;
    this.error.set("");
    if (!["image/png", "image/jpeg"].includes(file.type)) {
      this.error.set("Unsupported file type. Choose a PNG or JPEG image.");
      return;
    }
    if (file.size > 2000000) {
      this.error.set("This image is too large. Choose a file up to 2 MB.");
      return;
    }
    if (file.size === 0) {
      this.error.set("This image is empty. Choose a valid PNG or JPEG image.");
      return;
    }
    this.setBusy(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () =>
          reject(new Error("Could not read this image. Choose it again."));
        reader.readAsDataURL(file);
      });
      this.preview.set(data);
      if (this.persist()) {
        const body = new FormData();
        body.append("file", file);
        await this.api.write("POST", "/api/account/avatar", body);
        await this.api.refreshSession();
        this.preview.set("");
      } else this.changed.emit(data);
    } catch (e) {
      this.preview.set("");
      this.error.set(
        e instanceof Error
          ? e.message
          : "Picture update failed. Please try again.",
      );
    } finally {
      this.setBusy(false);
    }
  }
  async remove() {
    if (this.busy()) return;
    this.error.set("");
    if (!this.persist()) {
      this.preview.set("");
      this.changed.emit(null);
      return;
    }
    this.setBusy(true);
    try {
      await this.api.write("DELETE", "/api/account/avatar");
      await this.api.refreshSession();
      this.preview.set("");
    } catch (e) {
      this.error.set(
        e instanceof Error
          ? e.message
          : "Could not delete this picture. Please try again.",
      );
    } finally {
      this.setBusy(false);
    }
  }
  private setBusy(value: boolean) {
    this.busy.set(value);
    this.busyChange.emit(value);
  }
}
