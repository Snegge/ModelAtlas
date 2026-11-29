import {
  Component,
  TemplateRef,
  ViewChild,
  inject,
  signal,
} from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import {
  ActivatedRoute,
  Router,
  RouterLink,
  NavigationStart,
} from "@angular/router";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatSelectModule } from "@angular/material/select";
import { MatChipsModule } from "@angular/material/chips";
import { MatCheckboxModule } from "@angular/material/checkbox";
import { MatButtonToggleModule } from "@angular/material/button-toggle";
import { MatTabsModule } from "@angular/material/tabs";
import { MatTooltipModule } from "@angular/material/tooltip";
import { MatSnackBar } from "@angular/material/snack-bar";
import { MatDialog, MatDialogModule } from "@angular/material/dialog";
import {
  firstValueFrom,
  combineLatest,
  Subscription,
  Subject,
  debounceTime,
} from "rxjs";
import {
  CommunityApi,
  CommunityPost,
  CommunityComment,
  CommunityNotification,
  PostPage,
  Thread,
  NotificationPage,
} from "./community-api";
import { PostDialog } from "./post-dialog";
import { AtlasStore } from "../core/atlas.store";
const feedCache = new Map<
  string,
  { posts: CommunityPost[]; hasMore: boolean; scroll: number; revision: number }
>();

@Component({
  standalone: true,
  selector: "atlas-community",
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatChipsModule,
    MatCheckboxModule,
    MatButtonToggleModule,
    MatTabsModule,
    MatTooltipModule,
    MatDialogModule,
  ],
  templateUrl: "./community.component.html",
  styleUrl: "./community.component.css",
  host: { "[style.--community-header-height]": "headerHeight() + 'px'" },
})
export class CommunityComponent {
  readonly headerHeight = signal(0);
  private headerObserver?: ResizeObserver;
  readonly api = inject(CommunityApi);
  readonly catalog = inject(AtlasStore);
  readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly editor = inject(PostDialog);
  private readonly dialogs = inject(MatDialog);
  @ViewChild("actionDialog") actionDialog!: TemplateRef<unknown>;
  @ViewChild("filterDialog") filterDialog!: TemplateRef<unknown>;
  readonly posts = signal<CommunityPost[]>([]);
  readonly thread = signal<Thread | null>(null);
  readonly notifications = signal<CommunityNotification[]>([]);
  readonly unreadCount = signal(0);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal("");
  readonly hasMore = signal(false);
  private readonly snackbar = inject(MatSnackBar);
  q = "";
  type = "";
  modelIds: string[] = [];
  families: string[] = [];
  sort = "trending";
  unread = false;
  mine = false;
  isNotifications = false;
  comment = "";
  commentSearch = "";
  replyTo: CommunityComment | null = null;
  editingComment: CommunityComment | null = null;
  actionTitle = "";
  actionDescription = "";
  filterSort = "trending";
  filterModels: string[] = [];
  filterFamilies: string[] = [];
  modelSearch = "";
  readonly categories = [
    { value: "", label: "All" },
    { value: "question", label: "Questions" },
    { value: "discussion", label: "Discussions" },
    { value: "review", label: "Reviews" },
  ];
  private readonly search = new Subject<string>();
  private request = 0;
  private readonly subscriptions = new Subscription();
  private readonly notificationTimer = window.setInterval(() => {
    if (
      this.isNotifications &&
      document.visibilityState === "visible" &&
      this.api.user() &&
      !this.loading() &&
      !this.busy()
    )
      void this.refreshNotifications();
  }, 30000);
  private readonly feedCache = feedCache;
  private feedKey = "";
  readonly reviewMetrics = [
    { key: "answerQuality", label: "Answer quality", rating: true },
    {
      key: "instructionFollowing",
      label: "Instruction following",
      rating: true,
    },
    { key: "speed", label: "Speed", rating: true },
    { key: "resourceEfficiency", label: "Resource efficiency", rating: true },
  ] as const;
  readonly experienceFields = [
    { key: "usage", label: "Usage" },
    { key: "variant", label: "Variant / quantization" },
    { key: "runtime", label: "Runtime" },
    { key: "accessMode", label: "Access mode" },
    { key: "hardware", label: "Hardware" },
  ] as const;
  routeIsThread() {
    return !!this.route.snapshot.paramMap.get("id");
  }
  constructor() {
    const header = document.querySelector(".app-header");
    if (header) {
      this.headerObserver = new ResizeObserver(() =>
        this.headerHeight.set(header.getBoundingClientRect().height),
      );
      this.headerObserver.observe(header);
    }
    this.subscriptions.add(
      this.search.pipe(debounceTime(300)).subscribe(() => this.filters(true)),
    );
    this.subscriptions.add(
      this.router.events.subscribe((event) => {
        if (
          event instanceof NavigationStart &&
          !this.routeIsThread() &&
          !this.isNotifications &&
          this.feedKey &&
          !this.loading()
        ) {
          this.feedCache.clear();
          this.feedCache.set(this.feedKey, {
            posts: this.posts(),
            hasMore: this.hasMore(),
            scroll: window.scrollY,
            revision: this.editor.saved(),
          });
        }
      }),
    );
    this.subscriptions.add(
      combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(
        ([params, query]) => {
          this.q = query.get("q") ?? "";
          this.type = query.get("type") ?? "";
          this.modelIds = [
            ...new Set(
              (query.getAll("modelIds").length
                ? query.getAll("modelIds")
                : query.getAll("modelId")
              )
                .flatMap((value) => value.split(","))
                .filter(Boolean),
            ),
          ].slice(0, 100);
          this.families = [
            ...new Set(
              query
                .getAll("families")
                .flatMap((value) => value.split(","))
                .filter(Boolean),
            ),
          ].slice(0, 100);
          this.sort = query.get("sort") ?? "trending";
          this.mine =
            this.route.snapshot.routeConfig?.path === "community/mine";
          this.isNotifications =
            this.route.snapshot.routeConfig?.path === "notifications";
          this.unread = query.get("unread") === "true";
          this.comment = "";
          this.replyTo = null;
          this.editingComment = null;
          this.thread.set(null);
          this.error.set("");
          const id = params.get("id");
          void this.load(false, id);
        },
      ),
    );
  }
  ngOnDestroy() {
    this.subscriptions.unsubscribe();
    this.request++;
    window.clearInterval(this.notificationTimer);
    this.headerObserver?.disconnect();
  }
  private async refreshNotifications() {
    try {
      const page = await this.api.get<NotificationPage>(
        `/api/community/notifications?unread=${this.unread}&offset=0&limit=${Math.max(20, this.notifications().length)}`,
      );
      this.notifications.set(page.items);
      this.hasMore.set(page.hasMore);
      this.unreadCount.set(page.unreadCount);
    } catch (e) {
      this.error.set(this.message(e));
    }
  }
  private message(e: unknown) {
    return e instanceof Error
      ? e.message
      : "The request failed. Please try again.";
  }
  private feedUrl() {
    const params = new URLSearchParams({ sort: this.sort });
    if (this.q) params.set("q", this.q);
    if (this.type) params.set("type", this.type);
    this.modelIds.forEach((id) => params.append("modelIds", id));
    this.families.forEach((family) => params.append("families", family));
    if (this.mine) params.set("mine", "true");
    return "/api/community/posts?" + params;
  }
  async load(more = false, id = this.route.snapshot.paramMap.get("id")) {
    const request = ++this.request;
    this.loading.set(true);
    this.error.set("");
    try {
      await this.api.refreshSession();
      if (request !== this.request) return;
      if (id) {
        const thread = await this.api.get<Thread>(
          "/api/community/posts/" + encodeURIComponent(id),
        );
        if (request !== this.request) return;
        this.thread.set(thread);
        const commentId = this.route.snapshot.fragment;
        if (commentId)
          setTimeout(() =>
            document
              .getElementById(commentId)
              ?.scrollIntoView({ block: "center" }),
          );
      } else if (this.isNotifications) {
        if (!this.api.user()) {
          this.notifications.set([]);
          return;
        }
        const page = await this.api.get<NotificationPage>(
          `/api/community/notifications?unread=${this.unread}&offset=${more ? this.notifications().length : 0}&limit=20`,
        );
        if (request !== this.request) return;
        this.notifications.set(
          more ? [...this.notifications(), ...page.items] : page.items,
        );
        this.hasMore.set(page.hasMore);
        this.unreadCount.set(page.unreadCount);
      } else {
        this.feedKey = (this.api.user()?.id ?? "guest") + ":" + this.feedUrl();
        if (this.mine && !this.api.user()) {
          this.posts.set([]);
          return;
        }
        const cached = !more ? this.feedCache.get(this.feedKey) : null;
        if (cached && cached.revision === this.editor.saved()) {
          this.posts.set(cached.posts);
          this.hasMore.set(cached.hasMore);
          setTimeout(() => window.scrollTo(0, cached.scroll));
          return;
        }
        const page = await this.api.get<PostPage>(
          this.feedUrl() + `&offset=${more ? this.posts().length : 0}&limit=20`,
        );
        if (request !== this.request) return;
        this.posts.set(more ? [...this.posts(), ...page.items] : page.items);
        this.hasMore.set(page.hasMore);
      }
    } catch (e) {
      if (request === this.request) this.error.set(this.message(e));
    } finally {
      if (request === this.request) this.loading.set(false);
    }
  }
  filters(replaceUrl = false) {
    if (this.sort === "unanswered") this.type = "question";
    this.feedCache.delete(
      (this.api.user()?.id ?? "guest") + ":" + this.feedUrl(),
    );
    void this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl,
      queryParams: {
        q: this.q || null,
        type: this.type || null,
        modelIds: this.modelIds.length ? this.modelIds : null,
        families: this.families.length ? this.families : null,
        sort: this.sort,
        unread: this.unread || null,
      },
    });
  }
  category(type: string) {
    if (this.type === type) return;
    this.type = type;
    if (type !== "question" && this.sort === "unanswered") this.sort = "latest";
    this.filters();
  }
  searchChanged(value: string) {
    this.q = value;
    this.search.next(value);
  }
  async openFilters() {
    this.filterSort = this.sort;
    this.filterModels = [...this.modelIds];
    this.filterFamilies = [...this.families];
    this.modelSearch = "";
    const apply = await firstValueFrom(
      this.dialogs
        .open(this.filterDialog, {
          width: "680px",
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "90dvh",
          ariaLabel: "Filter community posts",
          restoreFocus: true,
        })
        .afterClosed(),
    );
    if (!apply) return;
    this.sort = this.filterSort;
    this.modelIds = [...this.filterModels];
    this.families = [...this.filterFamilies];
    this.filters();
  }
  matchingModels() {
    const term = this.modelSearch.trim().toLocaleLowerCase();
    return (this.catalog.catalog()?.releases ?? []).filter(
      (model) =>
        !term ||
        (model.name + " " + model.publisher).toLocaleLowerCase().includes(term),
    );
  }
  catalogFamilies() {
    return [
      ...new Set(
        (this.catalog.catalog()?.releases ?? []).map((model) => model.family),
      ),
    ].sort();
  }
  modelName(id: string) {
    return this.catalog.release(id)?.name ?? id;
  }
  toggleFilterModel(id: string, selected: boolean) {
    this.filterModels = selected
      ? [...this.filterModels, id].slice(0, 100)
      : this.filterModels.filter((value) => value !== id);
  }
  accessLabel(value: string | null) {
    return value === "local"
      ? "Tested locally"
      : value === "hosted"
        ? "Hosted service"
        : value;
  }
  retry() {
    this.feedCache.clear();
    void this.load();
  }
  login() {
    void this.router.navigate(["/login"], {
      queryParams: { returnUrl: this.router.url },
    });
  }
  owner(post: { author: { id: string | null } }) {
    return !!this.api.user() && this.api.user()!.id === post.author.id;
  }
  async compose(post?: CommunityPost) {
    if (!this.api.user()) return;
    const result = await this.editor.open({ post });
    if (result) {
      this.feedCache.clear();
      if (this.thread()?.post.id === result.id) {
        await this.load();
        return;
      }
      await this.router.navigate(["/community/posts", result.id], {
        queryParams: {
          from: this.routeIsThread() ? this.backLink() : this.router.url,
        },
      });
    }
  }
  async mutate(work: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    this.feedCache.clear();
    try {
      await work();
      this.feedCache.clear();
    } catch (e) {
      this.error.set(this.message(e));
    } finally {
      this.busy.set(false);
    }
  }
  like(post: CommunityPost) {
    if (!this.api.user()) {
      this.snackbar.open("You need an account to like posts. Please sign in.", "Close", { duration: 6000 });
      return;
    }
    void this.mutate(async () => {
      await this.api.write(
        post.liked ? "DELETE" : "PUT",
        `/api/community/posts/${post.id}/like`,
      );
      const updated = {
        ...post,
        liked: !post.liked,
        likeCount: post.likeCount + (post.liked ? -1 : 1),
      };
      this.posts.update((items) =>
        items.map((item) => (item.id === post.id ? updated : item)),
      );
      this.thread.update((t) => (t ? { ...t, post: updated } : null));
    });
  }
  solved(post: CommunityPost) {
    void this.mutate(async () => {
      await this.api.write("PUT", `/api/community/posts/${post.id}/solved`, {
        solved: !post.solved,
      });
      await this.load();
    });
  }
  async confirm(title: string, description: string) {
    this.actionTitle = title;
    this.actionDescription = description;
    return firstValueFrom(
      this.dialogs
        .open(this.actionDialog, {
          width: "480px",
          maxWidth: "95vw",
          ariaLabel: title,
          restoreFocus: true,
        })
        .afterClosed(),
    );
  }
  async removePost(post: CommunityPost) {
    if (
      !(await this.confirm(
        "Delete post?",
        "This permanently removes the post and its discussion.",
      ))
    )
      return;
    void this.mutate(async () => {
      await this.api.write("DELETE", `/api/community/posts/${post.id}`);
      await this.router.navigate(["/community"]);
    });
  }
  reply(comment: CommunityComment) {
    this.editingComment = null;
    this.replyTo = comment;
    this.comment = "";
    document.getElementById("comment-body")?.focus();
  }
  editComment(comment: CommunityComment) {
    this.editingComment = comment;
    this.replyTo = null;
    this.comment = comment.body;
    document.getElementById("comment-body")?.focus();
  }
  async removeComment(comment: CommunityComment) {
    if (
      !(await this.confirm(
        "Delete comment?",
        "The comment text will be removed. Replies stay available.",
      ))
    )
      return;
    void this.mutate(async () => {
      await this.api.write("DELETE", `/api/community/comments/${comment.id}`);
      await this.load();
    });
  }
  sendComment() {
    if (!this.comment.trim() || !this.thread()) return;
    const body = this.comment;
    void this.mutate(async () => {
      if (this.editingComment)
        await this.api.write(
          "PUT",
          `/api/community/comments/${this.editingComment.id}`,
          { body },
        );
      else
        await this.api.write(
          "POST",
          `/api/community/posts/${this.thread()!.post.id}/comments`,
          {
            body,
            parentId: this.replyTo?.parentId ?? this.replyTo?.id ?? null,
          },
        );
      this.comment = "";
      this.editingComment = null;
      this.replyTo = null;
      await this.load();
      this.snackbar.open("Comment saved.", "Close", { duration: 6000 });
    });
  }
  parentName(comment: CommunityComment) {
    return (
      this.thread()?.comments.find((item) => item.id === comment.parentId)
        ?.author.username ?? "deleted member"
    );
  }
  visibleComments() {
    const term = this.commentSearch.trim().toLocaleLowerCase();
    return (
      this.thread()?.comments.filter(
        (c) =>
          !term ||
          (!c.deleted &&
            (c.body + " " + c.author.username)
              .toLocaleLowerCase()
              .includes(term)),
      ) ?? []
    );
  }
  async readNotification(item: CommunityNotification) {
    await this.mutate(async () => {
      if (!item.read)
        await this.api.write(
          "PUT",
          `/api/community/notifications/${item.id}/read`,
        );
      await this.router.navigate(["/community/posts", item.postId], {
        fragment: item.commentId ? "comment-" + item.commentId : undefined,
        queryParams: { from: "/notifications" },
      });
    });
  }
  readAll() {
    void this.mutate(async () => {
      await this.api.write("PUT", "/api/community/notifications/read-all");
      await this.load();
    });
  }
  backLink() {
    const from = this.route.snapshot.queryParamMap.get("from");
    return from && /^\/(community(?:\/mine)?|notifications)(?:\?|$)/.test(from)
      ? from
      : "/community";
  }
  backUrl() {
    return this.router.parseUrl(this.backLink());
  }
  async copyLink(post: CommunityPost) {
    try {
      await navigator.clipboard.writeText(
        new URL(
          "/community/posts/" + encodeURIComponent(post.id),
          location.origin,
        ).href,
      );
      this.snackbar.open("Link copied.", "Close", { duration: 6000 });
    } catch {
      this.error.set(
        "Could not copy the link. Copy this discussion URL from your browser address bar.",
      );
    }
  }
  initials(name: string) {
    return name.slice(0, 2).toUpperCase();
  }
}
