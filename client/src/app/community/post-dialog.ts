import { Component, Injectable, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, NavigationEnd } from "@angular/router";
import {
  MatDialog,
  MatDialogModule,
  MatDialogRef,
  MAT_DIALOG_DATA,
} from "@angular/material/dialog";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { BreakpointObserver } from "@angular/cdk/layout";
import { firstValueFrom } from "rxjs";
import {
  CommunityApi,
  CommunityPost,
  PostInput,
  CommunityError,
} from "./community-api";
import { MatSnackBar } from "@angular/material/snack-bar";
import { AtlasStore } from "../core/atlas.store";
import { WorkspaceStore } from "../workspace/workspace.store";
import { MatAutocompleteModule } from "@angular/material/autocomplete";
import { MatChipListboxChange, MatChipsModule } from "@angular/material/chips";
import { MatIconModule } from "@angular/material/icon";
import { MatSliderModule } from "@angular/material/slider";
import { MatExpansionModule } from "@angular/material/expansion";

type Options = { post?: CommunityPost; modelId?: string };
type Draft = { owner: string; options: Options; input: PostInput };
const storagePrefix = "atlas.community.draft.";
const emptyInput = (modelId = ""): PostInput => ({
  type: modelId ? "review" : "question",
  title: "",
  body: "",
  modelId: modelId || null,
  overall: null,
  answerQuality: null,
  instructionFollowing: null,
  speed: null,
  resourceEfficiency: null,
  variant: "",
  usage: "",
  hardware: "",
  runtime: "",
  accessMode: null,
});

@Injectable({ providedIn: "root" })
export class PostDialog {
  readonly saved = signal(0);
  private readonly dialogs = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly api = inject(CommunityApi);
  private readonly snackbar = inject(MatSnackBar);
  private active = false;
  constructor() {
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) void this.resume();
    });
    queueMicrotask(() => void this.resume());
  }
  private async resume() {
    const key = this.router.parseUrl(this.router.url).queryParams["compose"];
    if (!key || this.active) return;
    try {
      await this.api.refreshSession();
    } catch {
      return;
    }
    if (!this.api.user()) return;
    const draft = this.read(key);
    if (!draft) return;
    if (draft.owner !== "guest" && draft.owner !== this.api.user()!.id) {
      const notice = this.snackbar.open(
        "Sign in with the original account to resume this draft.",
        "Sign in",
      );
      notice.onAction().subscribe(
        () =>
          void this.router.navigate(["/login"], {
            queryParams: { returnUrl: this.router.url },
          }),
      );
      return;
    }
    await this.router.navigate([], {
      queryParams: { compose: null },
      queryParamsHandling: "merge",
      replaceUrl: true,
    });
    const post = await this.show(draft.options, key);
    if (post && !draft.options.modelId)
      await this.router.navigate(["/community/posts", post.id]);
  }
  open(options: Options = {}): Promise<CommunityPost | null> {
    const owner = this.api.user()?.id ?? "guest";
    return this.show(
      options,
      `${owner}.${options.post?.id ?? options.modelId ?? "new"}`,
    );
  }
  private read(key: string): Draft | null {
    try {
      return JSON.parse(sessionStorage.getItem(storagePrefix + key) ?? "null");
    } catch {
      return null;
    }
  }
  private async show(
    options: Options,
    key: string,
  ): Promise<CommunityPost | null> {
    if (this.active) return null;
    this.active = true;
    const saved = this.read(key);
    const owner = this.api.user()?.id ?? "guest";
    const input =
      saved && (saved.owner === owner || saved.owner === "guest")
        ? saved.input
        : options.post
          ? { ...options.post }
          : emptyInput(options.modelId);
    if (saved?.owner === "guest" && owner !== "guest") {
      const ownedKey = `${owner}.${options.post?.id ?? options.modelId ?? "new"}`;
      try {
        sessionStorage.setItem(
          storagePrefix + ownedKey,
          JSON.stringify({ ...saved, owner }),
        );
        sessionStorage.removeItem(storagePrefix + key);
        key = ownedKey;
      } catch {}
    }
    const ref = this.dialogs.open(PostEditor, {
      data: { options, key, input, owner },
      disableClose: true,
      panelClass: "community-post-dialog",
      width: "720px",
      maxWidth: "100vw",
      maxHeight: "100dvh",
      autoFocus: "first-tabbable",
      restoreFocus: true,
      ariaLabel: options.post ? "Edit community post" : "Create community post",
    });
    const subscription = this.breakpoints
      .observe("(max-width: 600px)")
      .subscribe(({ matches }) =>
        ref.updateSize(
          matches ? "100vw" : "720px",
          matches ? "100dvh" : "auto",
        ),
      );
    try {
      const result = (await firstValueFrom(ref.afterClosed())) ?? null;
      if (result) this.saved.update((n) => n + 1);
      return result;
    } finally {
      subscription.unsubscribe();
      this.active = false;
    }
  }
  private readonly breakpoints = inject(BreakpointObserver);
}

@Component({
  standalone: true,
  imports: [
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatExpansionModule,
    MatAutocompleteModule,
    MatChipsModule,
    MatIconModule,
    MatSliderModule,
  ],
  template: `
    <h2 mat-dialog-title>
      {{ data.options.post ? "Edit post" : "Create post" }}
    </h2>
    <mat-dialog-content>
      <form
        id="post-editor"
        (ngSubmit)="save(form.invalid)"
        #form="ngForm"
        class="editor"
      >
        <mat-chip-listbox
          aria-label="Post type"
          [value]="input.type"
          (change)="setType($event)"
          [disabled]="!!data.options.post"
        >
          @for (type of types; track type.value) {
            <mat-chip-option [value]="type.value">{{
              type.label
            }}</mat-chip-option>
          }
        </mat-chip-listbox>
        <mat-form-field appearance="outline" subscriptSizing="dynamic"
          ><mat-label>Title</mat-label
          ><input
            matInput
            name="title"
            [(ngModel)]="input.title"
            (ngModelChange)="persist()"
            maxlength="200"
            [pattern]="nonBlank"
            required
            #title="ngModel"
          /><mat-error
            >Enter a title of 1–200 characters.</mat-error
          ></mat-form-field
        >
        <mat-form-field appearance="outline" subscriptSizing="dynamic"
          ><mat-label>Message</mat-label
          ><textarea
            matInput
            name="body"
            [(ngModel)]="input.body"
            (ngModelChange)="persist()"
            rows="4"
            maxlength="20000"
            [pattern]="nonBlank"
            required
            #body="ngModel"
          ></textarea
          ><mat-error
            >Enter a message of 1–20000 characters.</mat-error
          ></mat-form-field
        >
        <mat-form-field appearance="outline" subscriptSizing="dynamic"
          ><mat-label>{{
            input.type === "review" ? "Model (required)" : "Model (optional)"
          }}</mat-label
          ><input
            matInput
            name="modelSearch"
            [(ngModel)]="modelSearch"
            (ngModelChange)="searchModel()"
            [pattern]="input.modelId ? nonBlank : emptyModel"
            [matAutocompleteDisabled]="
              !!data.options.modelId || !!data.options.post
            "
            [matAutocomplete]="models"
            [readonly]="!!data.options.modelId || !!data.options.post"
            [required]="input.type === 'review'"
            #modelField="ngModel"
          /><mat-autocomplete
            #models="matAutocomplete"
            [displayWith]="displayModel"
            (optionSelected)="selectModel($event.option.value)"
            ><mat-option [value]="''">No model</mat-option>
            @for (model of matchingModels(); track model.id) {
              <mat-option [value]="model.id">{{ model.name }}</mat-option>
            }</mat-autocomplete
          ><mat-error>Select a model from the list.</mat-error></mat-form-field
        >
        @if (input.type === "review") {
          @for (metric of metrics; track metric.key) {
            @if (metric.key === "answerQuality") {
              <h3 class="detailed-heading">
                Detailed rating <span>(optional)</span>
              </h3>
            }
            <section class="rating-field" [attr.aria-label]="metric.label">
              <div class="rating-label">
                <strong
                  >{{ metric.label
                  }}{{ metric.key === "overall" ? " (required)" : "" }}</strong
                ><span>{{ metric.description }}</span>
                @if (metric.key !== "overall" && input[metric.key] !== null) {
                  <button
                    mat-button
                    type="button"
                    (click)="setRating(metric.key, null)"
                    [attr.aria-label]="'Clear ' + metric.label"
                  >
                    Clear
                  </button>
                }
              </div>
              @if (metric.key === "overall") {
                <mat-chip-listbox
                  class="overall-rating"
                  [hideSingleSelectionIndicator]="true"
                  [attr.aria-label]="metric.label"
                  [attr.aria-required]="metric.key === 'overall'"
                  [attr.aria-invalid]="
                    attempted &&
                    metric.key === 'overall' &&
                    input.overall === null
                  "
                  [value]="input[metric.key]"
                  (change)="setRating(metric.key, $event.value)"
                >
                  @for (score of scores; track score) {
                    <mat-chip-option
                      [value]="score"
                      [aria-label]="metric.label + ' ' + score"
                      >{{ score }}</mat-chip-option
                    >
                  }
                </mat-chip-listbox>
              } @else {
                <div class="slider-value" [id]="metric.key + '-value'">
                  {{ input[metric.key] ?? "Not rated" }}
                </div>
                <mat-slider
                  min="1"
                  max="10"
                  step="0.5"
                  discrete
                  [class.unset]="input[metric.key] === null"
                  ><input
                    matSliderThumb
                    [value]="input[metric.key] ?? 5.5"
                    (valueChange)="setRating(metric.key, $event)"
                    [attr.aria-label]="metric.label"
                    [attr.aria-valuetext]="
                      input[metric.key] === null
                        ? 'Not rated'
                        : input[metric.key]
                    "
                    [attr.aria-describedby]="metric.key + '-value'"
                /></mat-slider>
              }
              @if (
                attempted && metric.key === "overall" && input.overall === null
              ) {
                <mat-error>Choose an Overall rating from 1 to 10.</mat-error>
              }
            </section>
          }
          <mat-expansion-panel class="workspace-disclosure"
            ><mat-expansion-panel-header
              ><mat-panel-title
                >Experience and setup (optional)</mat-panel-title
              ></mat-expansion-panel-header
            >
            <div class="setup-grid">
              @for (field of contextFields; track field.key) {
                <mat-form-field appearance="outline" subscriptSizing="dynamic"
                  ><mat-label>{{ field.label }}</mat-label
                  ><input
                    matInput
                    [name]="field.key"
                    [(ngModel)]="input[field.key]"
                    (ngModelChange)="persist()"
                    maxlength="500"
                  /><mat-error
                    >Use at most 500 characters.</mat-error
                  ></mat-form-field
                >
              }
              <mat-form-field appearance="outline" subscriptSizing="dynamic"
                ><mat-label>Access mode</mat-label
                ><mat-select
                  name="access"
                  [(ngModel)]="input.accessMode"
                  (ngModelChange)="persist()"
                  ><mat-option [value]="null">Not specified</mat-option
                  ><mat-option value="local">Tested locally</mat-option
                  ><mat-option value="hosted"
                    >Used via a hosted service</mat-option
                  ></mat-select
                ></mat-form-field
              >
              <p class="setup-note">
                Hardware and runtime are public only when entered here. Explorer
                settings are never attached automatically.
              </p>
              <mat-form-field
                class="hardware-field"
                appearance="outline"
                subscriptSizing="dynamic"
                ><mat-label>Hardware used</mat-label
                ><input
                  matInput
                  name="hardware"
                  [(ngModel)]="input.hardware"
                  (ngModelChange)="persist()"
                  maxlength="500"
                /><mat-error
                  >Use at most 500 characters.</mat-error
                ></mat-form-field
              >
              <button
                class="setup-copy"
                mat-stroked-button
                type="button"
                (click)="useSetup()"
              >
                Use my current setup
              </button>
            </div>
          </mat-expansion-panel>
        }
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end"
      ><button mat-button (click)="cancel()" [disabled]="busy()">Close</button
      ><button
        mat-flat-button
        form="post-editor"
        type="submit"
        [disabled]="busy()"
      >
        {{ busy() ? "Publishing…" : "Publish" }}
      </button></mat-dialog-actions
    >
  `,
  styles: [
    `
      .editor {
        display: grid;
        gap: var(--space-20);
        min-width: 0;
      }
      .editor p {
        margin: 0;
        color: var(--muted);
      }
      mat-form-field {
        width: 100%;
        min-width: 0;
      }
      .rating-label {
        display: flex;
        gap: var(--space-8);
        align-items: center;
        flex-wrap: wrap;
        margin-bottom: var(--space-8);
      }
      .rating-label span,
      .detailed-heading span {
        font-size: var(--text-caption);
        color: var(--muted);
        font-weight: 400;
      }
      .detailed-heading {
        font-size: var(--text-lead);
        margin: 0;
        padding-top: var(--space-16);
        border-top: 1px solid var(--line);
      }
      .setup-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--space-16);
        padding-top: var(--space-8);
      }
      .setup-note {
        grid-column: 1/-1;
      }
      .hardware-field {
        grid-column: 1/-1;
      }
      mat-slider {
        width: 100%;
        margin: 0;
      }
      .slider-value {
        font-size: var(--text-lead);
        color: var(--ink);
      }
      .rating-field:has(.overall-rating) .rating-label strong {
        font-size: var(--text-section);
      }
      .setup-copy {
        justify-self: start;
        grid-column: 1/-1;
      }
      [role="alert"],
      .field-error {
        color: var(--danger);
      }
      @media (max-width: 600px) {
        mat-dialog-content {
          flex: 1 1 auto;
          max-height: none;
          min-height: 0;
        }
        .setup-grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    `,
  ],
})
class PostEditor {
  readonly api = inject(CommunityApi);
  readonly data = inject<{
    options: Options;
    key: string;
    input: PostInput;
    owner: string;
  }>(MAT_DIALOG_DATA);
  readonly catalog = inject(AtlasStore);
  private readonly workspace = inject(WorkspaceStore);
  private readonly ref = inject(MatDialogRef<PostEditor>);
  private readonly router = inject(Router);
  readonly input = this.data.input;
  readonly busy = signal(false);
  readonly error = signal("");
  readonly nonBlank = /\S/;
  readonly emptyModel = /^$/;
  attempted = false;
  modelSearch = this.input.modelId
    ? (this.catalog.release(this.input.modelId)?.name ?? this.input.modelId)
    : "";
  readonly types = [
    { value: "question", label: "Question" },
    { value: "discussion", label: "Discussion" },
    { value: "review", label: "Model review" },
  ] as const;
  readonly scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  readonly contextFields = [
    { key: "variant", label: "Variant / quantization" },
    { key: "usage", label: "What did you use it for?" },
    { key: "runtime", label: "Runtime" },
  ] as const;
  setType(event: MatChipListboxChange) {
    if (event.value) {
      this.input.type = event.value;
      this.persist();
    } else event.source.value = this.input.type;
  }
  setRating(
    key:
      | "overall"
      | "answerQuality"
      | "instructionFollowing"
      | "speed"
      | "resourceEfficiency",
    value: number | null,
  ) {
    value ??= null;
    if (
      value === null ||
      (Number.isInteger(value * (key === "overall" ? 1 : 2)) &&
        value >= 1 &&
        value <= 10)
    ) {
      this.input[key] = value;
      this.persist();
    }
  }
  matchingModels() {
    const term = this.displayModel(this.modelSearch).toLocaleLowerCase();
    return (this.catalog.catalog()?.releases ?? []).filter(
      (model) => !term || model.name.toLocaleLowerCase().includes(term),
    );
  }
  readonly displayModel = (value: string): string =>
    value ? (this.catalog.release(value)?.name ?? value) : "";
  searchModel() {
    this.input.modelId = null;
    this.persist();
  }
  selectModel(id: string) {
    this.input.modelId = id || null;
    this.modelSearch = id || "";
    this.persist();
  }
  readonly metrics = [
    {
      key: "overall",
      label: "Overall",
      description: "Your overall experience",
    },
    {
      key: "answerQuality",
      label: "Answer quality",
      description: "Accuracy and usefulness",
    },
    {
      key: "instructionFollowing",
      label: "Instruction following",
      description: "How reliably it follows requests",
    },
    {
      key: "speed",
      label: "Speed",
      description: "Responsiveness in your setup",
    },
    {
      key: "resourceEfficiency",
      label: "Resource efficiency",
      description: "Results relative to resources used",
    },
  ] as const;
  constructor() {
    this.ref.keydownEvents().subscribe((event) => {
      if (event.key === "Escape" && !this.busy()) this.cancel();
    });
    this.ref.backdropClick().subscribe(() => {
      if (!this.busy()) this.cancel();
    });
  }
  useSetup() {
    const p = this.workspace.profile();
    this.input.hardware = [
      p.gpu,
      p.vram == null ? "" : `${p.vram} GiB VRAM`,
      p.ram == null ? "" : `${p.ram} GiB RAM`,
      `${p.context} context tokens`,
    ]
      .filter(Boolean)
      .join(", ");
    this.persist();
  }
  persist() {
    try {
      sessionStorage.setItem(
        storagePrefix + this.data.key,
        JSON.stringify({
          owner: this.data.owner,
          options: this.data.options,
          input: this.input,
        }),
      );
      return true;
    } catch {
      this.error.set(
        "Draft storage is unavailable. Keep this dialog open until you publish.",
      );
      return false;
    }
  }
  cancel() {
    if (this.persist()) this.ref.close(null);
  }
  async save(invalid: boolean | null = false) {
    this.attempted = true;
    if (
      invalid ||
      !this.input.title.trim() ||
      !this.input.body.trim() ||
      (this.input.type === "review" &&
        (!this.input.modelId || this.input.overall === null))
    )
      return;
    this.persist();
    if (!this.api.user()) {
      await this.login();
      return;
    }
    this.busy.set(true);
    this.error.set("");
    try {
      await this.api.refreshSession();
      if (!this.api.user()) {
        await this.login();
        return;
      }
      if (
        this.data.owner !== "guest" &&
        this.api.user()!.id !== this.data.owner
      )
        throw new Error(
          "Sign in with the original account to publish this draft. Your draft is saved.",
        );
      const post = await this.api.write<CommunityPost>(
        this.data.options.post ? "PUT" : "POST",
        "/api/community/posts" +
          (this.data.options.post
            ? "/" + encodeURIComponent(this.data.options.post.id)
            : ""),
        this.input,
      );
      try {
        sessionStorage.removeItem(storagePrefix + this.data.key);
      } catch {}
      this.ref.close(post);
    } catch (e) {
      if (e instanceof CommunityError && e.status === 401) await this.login();
      else
        this.error.set(
          e instanceof Error
            ? e.message
            : "Could not publish. Your draft is saved.",
        );
    } finally {
      this.busy.set(false);
    }
  }
  private async login() {
    if (!this.persist()) return;
    const url = this.router.parseUrl(this.router.url);
    url.queryParams["compose"] = this.data.key;
    this.ref.close(null);
    await this.router.navigate(["/login"], {
      queryParams: { returnUrl: this.router.serializeUrl(url) },
    });
  }
}
