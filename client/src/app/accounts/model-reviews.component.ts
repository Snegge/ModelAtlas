import {
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  TemplateRef,
  ViewChild,
} from "@angular/core";
import { DatePipe, DecimalPipe } from "@angular/common";
import { RouterLink } from "@angular/router";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatSelectModule } from "@angular/material/select";
import {
  CommunityApi,
  CommunityPost,
  PostPage,
  Ratings,
  Thread,
} from "../community/community-api";
import { PostDialog } from "../community/post-dialog";
import { MatIconModule } from "@angular/material/icon";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import { MatDialog, MatDialogModule } from "@angular/material/dialog";
import { MatSnackBar } from "@angular/material/snack-bar";
import { firstValueFrom } from "rxjs";

@Component({
  selector: "atlas-model-reviews",
  standalone: true,
  imports: [
    MatIconModule,
    MatTooltipModule,
    MatProgressBarModule,
    MatDialogModule,
    DatePipe,
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
  ],
  templateUrl: "./model-reviews.component.html",
  styleUrl: "./model-reviews.component.css",
})
export class ModelReviewsComponent {
  readonly modelId = input.required<string>();
  readonly summaryChange = output<Ratings | null>();
  readonly api = inject(CommunityApi);
  readonly busy = signal(false);
  private readonly snackbar = inject(MatSnackBar);
  private readonly dialogs = inject(MatDialog);
  @ViewChild("deleteDialog") deleteDialog!: TemplateRef<unknown>;
  private readonly dialog = inject(PostDialog);
  readonly ratings = signal<Ratings | null>(null);
  readonly reviews = signal<CommunityPost[]>([]);
  readonly sort = signal("latest");
  readonly hasMore = signal(false);
  readonly loading = signal(false);
  readonly error = signal("");
  readonly aspects: {
    key:
      "answerQuality" | "instructionFollowing" | "speed" | "resourceEfficiency";
    label: string;
  }[] = [
    { key: "answerQuality", label: "Answer quality" },
    { key: "instructionFollowing", label: "Instruction following" },
    { key: "speed", label: "Speed" },
    { key: "resourceEfficiency", label: "Resource efficiency" },
  ];
  private generation = 0;
  constructor() {
    effect(() => {
      this.modelId();
      this.api.user();
      this.dialog.saved();
      void this.load();
    });
  }
  async load(append = false) {
    const generation = ++this.generation;
    const id = this.modelId();
    this.loading.set(true);
    this.error.set("");
    if (!append) {
      this.reviews.set([]);
      this.ratings.set(null);
      this.summaryChange.emit(null);
    }
    try {
      const [ratings, page] = await Promise.all([
        this.api.get<Ratings>(
          "/api/community/models/" + encodeURIComponent(id) + "/ratings",
        ),
        this.api.get<PostPage>(
          "/api/community/posts?type=review&modelId=" +
            encodeURIComponent(id) +
            "&sort=" +
            this.sort() +
            "&offset=" +
            (append ? this.reviews().length : 0) +
            "&limit=10",
        ),
      ]);
      if (generation === this.generation) {
        this.ratings.set(ratings);
        this.summaryChange.emit(ratings);
        this.reviews.update((items) =>
          append ? [...items, ...page.items] : page.items,
        );
        this.hasMore.set(page.hasMore);
      }
    } catch (e) {
      if (generation === this.generation)
        this.error.set(
          e instanceof Error ? e.message : "Could not load reviews.",
        );
    } finally {
      if (generation === this.generation) this.loading.set(false);
    }
  }
  async compose(post?: CommunityPost) {
    if (!this.api.user()) return;
    try {
      if (!post && this.ratings()?.myReviewId) {
        post = (
          await this.api.get<Thread>(
            "/api/community/posts/" +
              encodeURIComponent(this.ratings()!.myReviewId!),
          )
        ).post;
      }
      await this.dialog.open({ post, modelId: this.modelId() });
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : "Unable to open review.");
    }
  }
  async like(review: CommunityPost) {
    if (!this.api.user()) {
      this.snackbar.open(
        "You need an account to like posts. Please sign in.",
        "Close",
        { duration: 6000 },
      );
      return;
    }
    this.busy.set(true);
    try {
      await this.api.write(
        review.liked ? "DELETE" : "PUT",
        "/api/community/posts/" + review.id + "/like",
      );
      this.reviews.update((items) =>
        items.map((item) =>
          item.id === review.id
            ? {
                ...item,
                liked: !item.liked,
                likeCount: item.likeCount + (item.liked ? -1 : 1),
              }
            : item,
        ),
      );
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : "Could not update like.",
      );
    } finally {
      this.busy.set(false);
    }
  }
  async copy(review: CommunityPost) {
    try {
      await navigator.clipboard.writeText(
        location.origin + "/community/posts/" + review.id,
      );
      this.snackbar.open("Link copied.", "Close", { duration: 6000 });
    } catch {
      this.error.set(
        "Could not copy the link. Open the review and copy its URL.",
      );
    }
  }
  async remove(review: CommunityPost) {
    if (
      !(await firstValueFrom(
        this.dialogs
          .open(this.deleteDialog, {
            ariaLabel: "Delete your review",
            restoreFocus: true,
          })
          .afterClosed(),
      ))
    )
      return;
    this.busy.set(true);
    try {
      await this.api.write("DELETE", "/api/community/posts/" + review.id);
      await this.load();
    } catch (error) {
      this.error.set(
        error instanceof Error ? error.message : "Could not delete review.",
      );
    } finally {
      this.busy.set(false);
    }
  }
}
