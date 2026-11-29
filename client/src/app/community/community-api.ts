import { Injectable, signal } from "@angular/core";

export interface Author {
  id: string | null;
  username: string;
  avatarUrl: string | null;
}
export interface AccountUser extends Author {
  id: string;
  isModerator: boolean;
  email?: string;
  emailConfirmed?: boolean;
}
export interface PostInput {
  type: "question" | "discussion" | "review";
  title: string;
  body: string;
  modelId: string | null;
  overall: number | null;
  answerQuality: number | null;
  instructionFollowing: number | null;
  speed: number | null;
  resourceEfficiency: number | null;
  variant: string | null;
  usage: string | null;
  hardware: string | null;
  runtime: string | null;
  accessMode: string | null;
}
export interface CommunityPost extends PostInput {
  id: string;
  author: Author;
  createdAt: string;
  editedAt: string | null;
  modelName: string | null;
  modelAvailable: boolean;
  liked: boolean;
  likeCount: number;
  commentCount: number;
  solved: boolean;
}
export interface CommunityComment {
  id: string;
  parentId: string | null;
  author: Author;
  body: string;
  createdAt: string | null;
  editedAt: string | null;
  deleted: boolean;
}
export interface PostPage {
  items: CommunityPost[];
  hasMore: boolean;
}
export interface Thread {
  post: CommunityPost;
  comments: CommunityComment[];
}
export interface Metric {
  average: number | null;
  count: number;
}
export interface Ratings {
  overall: Metric;
  answerQuality: Metric;
  instructionFollowing: Metric;
  speed: Metric;
  resourceEfficiency: Metric;
  distribution: number[];
  myReviewId: string | null;
}
export interface CommunityNotification {
  id: string;
  postId: string;
  commentId: string | null;
  text: string;
  createdAt: string;
  read: boolean;
}
export interface NotificationPage {
  items: CommunityNotification[];
  hasMore: boolean;
  unreadCount: number;
}

export class CommunityError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

@Injectable({ providedIn: "root" })
export class CommunityApi {
  readonly user = signal<AccountUser | null>(null);
  private csrfToken = "";
  private pendingSession?: Promise<void>;

  refreshSession(): Promise<void> {
    return (this.pendingSession ??= this.get<{
      user: AccountUser | null;
      csrfToken: string;
    }>("/api/account/session")
      .then((session) => {
        this.csrfToken = session.csrfToken;
        this.user.set(session.user);
      })
      .finally(() => {
        this.pendingSession = undefined;
      }));
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>(path, {});
  }

  async write<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.csrfToken) await this.refreshSession();
    const owner = this.user()?.id;
    const headers: Record<string, string> = { "X-CSRF-TOKEN": this.csrfToken };
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const init = { method, headers, body: payload };
    try {
      return await this.request<T>(path, init);
    } catch (error) {
      if (!(error instanceof CommunityError) || error.code !== "invalid_csrf")
        throw error;
      await this.refreshSession();
      if (owner !== this.user()?.id) {
        throw new CommunityError(
          401,
          "Your session changed. Sign in to continue with your draft.",
        );
      }
      headers["X-CSRF-TOKEN"] = this.csrfToken;
      return this.request<T>(path, init);
    }
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    let response: Response;
    try {
      response = await fetch(path, {
        ...init,
        credentials: "same-origin",
        cache: "no-store",
      });
    } catch {
      throw new CommunityError(
        0,
        "Could not connect. Check your connection and try again.",
      );
    }
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      if (response.status === 401) {
        this.user.set(null);
        this.csrfToken = "";
      }
      throw new CommunityError(
        response.status,
        detail.message ||
          detail.title ||
          "The request failed. Please try again.",
        detail.code,
      );
    }
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
}
