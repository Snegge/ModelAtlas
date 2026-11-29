import {
  ElementRef,
  viewChild,
  Component,
  computed,
  effect,
  inject,
  input,
  OnDestroy,
  signal,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatSelectModule } from "@angular/material/select";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { RouterLink } from "@angular/router";
import { Row, contextK } from "./ranking";
import { WorkspaceStore } from "./workspace.store";

export const SIMULATED_PROMPT = "Write a Python function to sort a list.";
export const SIMULATED_RESPONSE = `Here is a function that returns a sorted copy of a list without changing the original:

def sort_list(values, reverse=False):
    """Return a new list containing the values in sorted order."""
    return sorted(values, reverse=reverse)

numbers = [12, 3, 7, 3, -2, 10]
ascending = sort_list(numbers)
descending = sort_list(numbers, reverse=True)

print(ascending)   # [-2, 3, 3, 7, 10, 12]
print(descending)  # [12, 10, 7, 3, 3, -2]
print(numbers)    # [12, 3, 7, 3, -2, 10]

Python's built-in sorted() function creates a new list. This is useful when another part of your program still needs the original ordering. Passing reverse=True gives descending order.

The function also handles empty lists and repeated values:

assert sort_list([]) == []
assert sort_list([5]) == [5]
assert sort_list([2, 1, 2]) == [1, 2, 2]
assert sort_list([-1, -3, 0]) == [-3, -1, 0]
assert sort_list([1, 3, 2], reverse=True) == [3, 2, 1]

For strings, the default ordering is case-sensitive. If your application needs case-insensitive ordering, use a key function:

names = ["Zoe", "anna", "Ben"]
ordered_names = sorted(names, key=str.casefold)

For records, choose the field you want to compare:

records = [{"name": "Ada", "score": 8}, {"name": "Lin", "score": 5}]
ordered_records = sorted(records, key=lambda record: record["score"])

Sorting is stable: records with the same key keep their original relative order. The typical time complexity is O(n log n), and the algorithm can take advantage of existing order in the input.

Use values.sort() instead if you intentionally want to modify a list in place. It returns None, so avoid assigning its result to a variable expecting a sorted list.

The examples assume the values can be compared with each other. Mixed values such as integers and None need an explicit key or a validation step suited to your application.`;

@Component({
  selector: "atlas-simulation",
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressBarModule,
  ],
  template: `<section
    class="surface simulation"
    id="model-simulation"
    aria-labelledby="simulation-heading"
  >
    <h2 id="simulation-heading">Try a simulated response</h2>
    <p class="muted">See how fast it feels.</p>
    <div class="simulation-setup">
      <div>
        <strong>{{ row().r.name }}</strong>
        <p class="muted">
          {{ s.profile().gpu || "No GPU selected" }} ·
          {{ s.profile().vram ?? "Unknown" }} GiB VRAM ·
          @if (s.profile().ram !== null) {
            {{ s.profile().ram }} GiB RAM ·
          }
          {{ contextK(s.profile().context) }} context
        </p>
      </div>
      <mat-form-field appearance="outline" subscriptSizing="dynamic"
        ><mat-label>Simulation quantization</mat-label>
        <mat-select
          [value]="row().a.id"
          (selectionChange)="s.variant(row().r.id, $event.value)"
        >
          @for (artifact of s.api.variants(row().r.id); track artifact.id) {
            <mat-option [value]="artifact.id">{{
              artifact.quantization
            }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
    <div
      #chat
      class="simulated-chat"
      role="region"
      aria-label="Simulated chat"
      tabindex="0"
    >
      @if (!started()) {
        <p class="chat-placeholder">
          The prompt “Write a Python function to sort a list” will be used for
          the simulation.
        </p>
      } @else {
        <div class="chat-message user-message">
          <span class="chat-label">You</span>
          <p>{{ prompt }}</p>
        </div>
        <div class="chat-message">
          <span class="chat-label">Simulated response</span>
          @if (processing()) {
            <p role="status">
              Processing answer…
              @if (!running()) {
                Paused
              }
            </p>
            @if (running()) {
              <mat-progress-bar
                mode="indeterminate"
                aria-label="Processing answer"
              />
            }
          } @else {
            <pre class="chat-response">{{ output() }}</pre>
          }
        </div>
      }
    </div>
    <div class="simulation-controls">
      @if (started() && !processing()) {
        <div class="output-progress">
          <mat-progress-bar
            mode="determinate"
            [value]="progress()"
            aria-label="Response progress"
          /><span>{{ progress().toFixed(0) }}%</span>
        </div>
      }
      <button
        mat-flat-button
        (click)="toggle()"
        [disabled]="!row().speed"
        [attr.aria-pressed]="running()"
      >
        {{ complete() ? "Replay" : running() ? "Pause" : "Play"
        }}<mat-icon
          iconPositionEnd
          [fontIcon]="
            complete() ? 'replay' : running() ? 'pause' : 'play_arrow'
          "
        />
      </button>
      @if (row().speed; as speed) {
        <p class="simulation-timing">
          Estimated {{ speed.typical.toFixed(0) }} tokens/s ·
          {{ totalSeconds().toFixed(1) }} s total{{
            complete() ? " completed" : ""
          }}
          @if (started() && !complete()) {
            · {{ (elapsed() / 1000).toFixed(1) }} s elapsed
          }
        </p>
      } @else {
        <p class="simulation-timing">
          {{ row().speedMessage }}.
          <a routerLink="/">Choose hardware in Explorer</a> to estimate playback
          speed.
        </p>
      }
      <p class="simulation-note">
        Prepared text with approximate tokens (4 characters per token). Includes
        a simulated 0.8 s processing delay.
      </p>
    </div>
  </section>`,
  styleUrl: "./simulation.component.css",
})
export class SimulationComponent implements OnDestroy {
  readonly row = input.required<Row>();
  readonly s = inject(WorkspaceStore);
  readonly contextK = contextK;
  readonly prompt = SIMULATED_PROMPT;
  readonly elapsed = signal(0);
  readonly started = signal(false);
  readonly running = signal(false);
  readonly totalSeconds = computed(
    () =>
      0.8 + SIMULATED_RESPONSE.length / (4 * (this.row().speed?.typical || 1)),
  );
  readonly processing = computed(() => this.elapsed() < 800);
  readonly output = computed(() =>
    this.complete()
      ? SIMULATED_RESPONSE
      : SIMULATED_RESPONSE.slice(
          0,
          Math.floor(
            (Math.max(0, this.elapsed() - 800) / 1000) *
              (this.row().speed?.typical || 0) *
              4,
          ),
        ),
  );
  readonly progress = computed(
    () => (this.output().length / SIMULATED_RESPONSE.length) * 100,
  );
  readonly complete = computed(
    () => this.started() && this.elapsed() >= this.totalSeconds() * 1000,
  );
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly chat = viewChild<ElementRef<HTMLElement>>("chat");
  constructor() {
    effect(() => {
      this.row().a.id;
      this.row().speed?.typical;
      this.s.profile();
      this.reset();
    });
    effect((onCleanup) => {
      this.output();
      const element = this.chat()?.nativeElement;
      if (!element) return;
      const follow =
        element.scrollHeight - element.scrollTop - element.clientHeight < 64;
      const frame = requestAnimationFrame(() => {
        if (follow) element.scrollTop = element.scrollHeight;
      });
      onCleanup(() => cancelAnimationFrame(frame));
    });
  }
  toggle() {
    if (this.running()) {
      this.stop();
      return;
    }
    if (!this.row().speed) return;
    if (this.complete()) this.reset();
    this.started.set(true);
    this.running.set(true);
    let last = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      this.elapsed.update((value) =>
        Math.min(this.totalSeconds() * 1000, value + now - last),
      );
      last = now;
      if (this.complete()) this.stop();
    }, 50);
  }
  private stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.running.set(false);
  }
  private reset() {
    this.stop();
    this.started.set(false);
    this.elapsed.set(0);
  }
  ngOnDestroy() {
    this.stop();
  }
}
