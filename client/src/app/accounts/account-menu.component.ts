import { Component, effect, inject, OnDestroy, signal } from "@angular/core";
import { DatePipe } from "@angular/common";
import { NavigationEnd, Router, RouterLink } from "@angular/router";
import { toSignal } from "@angular/core/rxjs-interop";
import { filter, map } from "rxjs";
import { MatMenuModule } from "@angular/material/menu";
import { MatButtonModule } from "@angular/material/button";
import { MatIconModule } from "@angular/material/icon";
import {
  CommunityApi,
  NotificationPage,
  CommunityNotification,
} from "../community/community-api";

@Component({
  selector: "atlas-account-menu",
  standalone: true,
  imports: [
    RouterLink,
    MatMenuModule,
    MatButtonModule,
    MatIconModule,
    DatePipe,
  ],
  styles: [
    `
      :host,
      .account-controls {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        min-width: 0;
      }
      .header-account {
        display: inline-flex;
        align-items: center;
        gap: var(--space-8);
        min-height: 44px;
        text-decoration: none;
        padding-inline: var(--space-8);
      }
      .account-name {
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .account-mini-avatar {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        object-fit: cover;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--accent);
        color: var(--link);
        font-size: var(--text-caption);
      }
      .notification-text {
        display: block;
        white-space: normal;
        overflow-wrap: anywhere;
      }
      .notification-preview {
        max-width: 320px;
      }
      .notification-error {
        padding: var(--space-16);
        color: var(--danger);
      }
      .unread-count {
        color: var(--link);
        font-size: var(--text-caption);
      }
    `,
  ],
  template: `<div class="account-controls">
    @if (api.user(); as user) {
      <button
        mat-icon-button
        [matMenuTriggerFor]="notifications"
        (menuOpened)="poll()"
        [attr.aria-label]="'Notifications, ' + unread() + ' unread'"
        title="Notifications"
      >
        <mat-icon fontIcon="notifications"></mat-icon>
        @if (unread()) {
          <span class="unread-count">{{
            unread() > 99 ? "99+" : unread()
          }}</span>
        }
      </button>
      <a class="header-account" routerLink="/account" aria-label="Your account"
        ><span class="account-name">{{ user.username }}</span>
        @if (user.avatarUrl) {
          <img class="account-mini-avatar" [src]="user.avatarUrl" alt="" />
        } @else {
          <span class="account-mini-avatar" aria-hidden="true">{{
            user.username.slice(0, 2).toUpperCase()
          }}</span>
        }
      </a>
      @if (user.isModerator) {
        <a
          mat-icon-button
          routerLink="/moderation"
          aria-label="Moderation"
          title="Moderation"
          ><mat-icon fontIcon="admin_panel_settings"></mat-icon
        ></a>
      }
      <button
        mat-icon-button
        (click)="logout()"
        aria-label="Sign out"
        title="Sign out"
      >
        <mat-icon fontIcon="logout"></mat-icon>
      </button>
      <mat-menu #notifications="matMenu">
        @if (error()) {
          <p class="notification-error" role="alert">{{ error() }}</p>
        }
        @for (item of preview(); track item.id) {
          <a
            mat-menu-item
            class="notification-preview"
            [routerLink]="['/community/posts', item.postId]"
            [fragment]="item.commentId ? 'comment-' + item.commentId : ''"
            (click)="markRead(item)"
            ><span class="notification-text"
              >{{ item.read ? "" : "Unread: " }}{{ item.text }}</span
            ><small>{{ item.createdAt | date: "short" }}</small></a
          >
        } @empty {
          <button mat-menu-item disabled>No notifications yet</button>
        }
        <a mat-menu-item routerLink="/notifications">View all notifications</a>
      </mat-menu>
    } @else {
      <a mat-button routerLink="/login" [queryParams]="{returnUrl: currentUrl()}">Log in</a
      ><a mat-stroked-button routerLink="/register" [queryParams]="{returnUrl: currentUrl()}">Sign up</a>
    }
    @if (error() && !api.user()) {
      <span role="alert">{{ error() }}</span>
    }
  </div>`,
})
export class AccountMenuComponent implements OnDestroy {
  readonly router = inject(Router);
  readonly currentUrl = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(event => event.urlAfterRedirects),
  ), {initialValue: this.router.url});
  readonly api = inject(CommunityApi);
  readonly preview = signal<CommunityNotification[]>([]);
  readonly unread = signal(0);
  readonly error = signal("");
  private pollingId: string | null = null;
  private readonly timer = setInterval(() => {
    if (document.visibilityState === "visible") void this.poll();
  }, 30000);
  private readonly visible = () => {
    if (document.visibilityState === "visible") void this.poll();
  };
  constructor() {
    document.addEventListener("visibilitychange", this.visible);
    effect(() => {
      const user = this.api.user();
      this.preview.set([]);
      this.unread.set(0);
      this.error.set("");
      if (user) void this.poll();
    });
  }
  async poll() {
    const id = this.api.user()?.id;
    if (!id || this.pollingId === id) return;
    this.pollingId = id;
    try {
      const data = await this.api.get<NotificationPage>(
        "/api/community/notifications?limit=5",
      );
      if (id === this.api.user()?.id) {
        this.preview.set(data.items);
        this.unread.set(data.unreadCount);
        this.error.set("");
      }
    } catch (e) {
      if (id === this.api.user()?.id)
        this.error.set(
          e instanceof Error ? e.message : "Unable to load notifications.",
        );
    } finally {
      if (this.pollingId === id) this.pollingId = null;
    }
  }
  async markRead(item: CommunityNotification) {
    try {
      if (!item.read)
        await this.api.write(
          "PUT",
          "/api/community/notifications/" +
            encodeURIComponent(item.id) +
            "/read",
        );
      await this.poll();
    } catch (e) {
      this.error.set(
        e instanceof Error ? e.message : "Unable to mark notification read.",
      );
    }
  }
  async logout() {
    try {
      await this.api.write("POST", "/api/account/logout");
      await this.api.refreshSession();
      this.error.set("");
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : "Unable to sign out.");
    }
  }
  ngOnDestroy() {
    clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.visible);
  }
}
