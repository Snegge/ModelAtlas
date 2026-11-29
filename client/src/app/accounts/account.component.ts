import { Component, inject, signal } from "@angular/core";
import { FormControl, FormsModule, NgForm } from "@angular/forms";
import { DatePipe } from "@angular/common";
import { ActivatedRoute, Router, RouterLink, UrlTree } from "@angular/router";
import { MatButtonModule } from "@angular/material/button";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatInputModule } from "@angular/material/input";
import { MatIconModule } from "@angular/material/icon";
import { ErrorStateMatcher } from "@angular/material/core";
import { CommunityApi, CommunityError } from "../community/community-api";
import { accountReturnUrl } from "./account-navigation";
import { MatDialog } from "@angular/material/dialog";
import { firstValueFrom } from "rxjs";
import { AvatarEditorComponent } from "./avatar-editor.component";
import { DeleteAccountDialogComponent } from "./delete-account-dialog.component";

interface Report {
  id: string;
  postId: string;
  commentId: string | null;
  reason: string;
  createdAt: string;
}

@Component({
  standalone: true,
  imports: [
    AvatarEditorComponent,
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
  ],
  styleUrl: "./accounts.css",
  template: ` <section
    class="account-page surface"
    [class.auth-page]="mode() !== 'account' && mode() !== 'moderation'"
  >
    <h1>{{ title() }}</h1>
    @if (
      error() && (["moderation", "verify"].includes(mode()) || completed())
    ) {
      <p role="alert" class="account-error">{{ error() }}</p>
    }
    @if (message() && mode() !== "account") {
      <p role="status">{{ message() }}</p>
    }
    @if (mode() === "moderation") {
      @if (api.user()?.isModerator) {
        <button mat-stroked-button (click)="loadReports()" [disabled]="busy()">
          Refresh reports
        </button>
        @for (report of reports(); track report.id) {
          <article class="account-report">
            <p>{{ report.reason }}</p>
            <p>{{ report.createdAt | date: "medium" }}</p>
            <a
              [routerLink]="['/community/posts', report.postId]"
              [fragment]="
                report.commentId ? 'comment-' + report.commentId : undefined
              "
              >View reported content</a
            >
            <div class="actions">
              @for (action of ["hide", "ban", "dismiss"]; track action) {
                <button
                  mat-stroked-button
                  [disabled]="busy()"
                  (click)="moderate(report.id, action)"
                >
                  {{ action }}
                </button>
              }
            </div>
          </article>
        } @empty {
          <p>No open reports.</p>
        }
        @if (moreReports()) {
          <button
            mat-stroked-button
            (click)="loadReports(true)"
            [disabled]="busy()"
          >
            Load more reports
          </button>
        }
      } @else {
        <p>Moderator access is required.</p>
      }
    } @else if (mode() === "account") {
      @if (api.user(); as user) {
        <atlas-avatar-editor
          [username]="username || user.username"
          [avatarUrl]="user.avatarUrl"
          [persist]="true"
          (busyChange)="avatarBusy.set($event)"
        />
        <form
          #profileForm="ngForm"
          (ngSubmit)="profileForm.valid && saveProfile()"
        >
          <mat-form-field appearance="outline" subscriptSizing="dynamic"
            ><mat-label>Username</mat-label
            ><input
              matInput
              name="username"
              [(ngModel)]="username"
              required
              minlength="3"
              maxlength="32"
              pattern="[A-Za-z0-9._-]+"
              autocomplete="username"
            /><mat-error
              >Use 3?32 letters, numbers, periods, underscores or
              hyphens.</mat-error
            ></mat-form-field
          >
          <mat-form-field appearance="outline" subscriptSizing="dynamic"
            ><mat-label>Email</mat-label
            ><input
              matInput
              name="email"
              [(ngModel)]="email"
              type="email"
              email
              required
              autocomplete="email"
            /><mat-error
              >Enter a valid email address.</mat-error
            ></mat-form-field
          >
          <p class="privacy-note">
            Your username and picture are public. Your email address stays
            private.
          </p>
          @if (message()) {
            <p role="status">{{ message() }}</p>
          }
          @if (error()) {
            <p role="alert" class="account-error">{{ error() }}</p>
          }
          <button
            mat-flat-button
            class="auth-primary"
            [disabled]="busy() || avatarBusy() || profileForm.invalid"
          >
            Save changes<mat-icon iconPositionEnd fontIcon="check"></mat-icon>
          </button>
        </form>
        
        <button
          mat-flat-button
          class="auth-primary delete-account destructive-action"
          [disabled]="busy() || avatarBusy()"
          (click)="openDeleteDialog()"
        >
          Delete account<mat-icon
            iconPositionEnd
            fontIcon="delete_outline"
          ></mat-icon>
        </button>
        <div class="actions account-secondary">
          <a routerLink="/forgot">Reset password</a>
          @if (!user.emailConfirmed) {
            <button mat-button [disabled]="busy()" (click)="resend()">
              Send verification email
            </button>
          }
        </div>
      } @else {
        <p>Sign in to manage your account.</p>
        <a mat-flat-button routerLink="/login">Sign in</a>
      }
    } @else if (mode() === "verify") {
      @if (completed()) {
        <a mat-flat-button routerLink="/login" [queryParams]="returnParams()"
          >Continue to sign in</a
        >
      } @else if (hasToken()) {
        <p>Confirm your email to finish setting up your account.</p>
        <button mat-flat-button [disabled]="busy()" (click)="verify()">
          Verify email
        </button>
      } @else {
        <p>
          This verification link is incomplete. Request a new email from the
          sign-in page.
        </p>
        <a mat-flat-button routerLink="/login" [queryParams]="returnParams()"
          >Go to sign in</a
        >
      }
    } @else {
      @if (completed()) {
        @if (developmentLink()) {
          <h2>Finish creating your account</h2>
          <p>
            Local development: verify your account with one click to sign in.
          </p>
          <button mat-flat-button [disabled]="busy()" (click)="verifyLocally()">
            Verify account
          </button>
        } @else if (mode() === "register") {
          <h2>Check your email</h2>
          <p>
            Open the verification link sent to <strong>{{ email }}</strong
            >, then sign in. Check your spam folder if it does not arrive.
          </p>
        }
        @if (!developmentLink()) {
          <div class="actions">
            <a
              mat-stroked-button
              routerLink="/login"
              [queryParams]="returnParams()"
              >Continue to sign in</a
            >
          </div>
        }
      } @else {
        @if (mode() === "register") {
          <p>
            Create your account to join discussions and review models. Verify
            your email before signing in.
          </p>
        }
        @if (mode() === "forgot") {
          <p>
            Enter your account email. We will send a link to choose a new
            password.
          </p>
        }
        @if (mode() === "reset" && !hasToken()) {
          <p role="alert">
            This password reset link is incomplete.
            <a routerLink="/forgot">Request a new reset email</a>.
          </p>
        }
        <form #form="ngForm" (ngSubmit)="submit(form)">
          @if (mode() === "register") {
            <mat-form-field appearance="outline" subscriptSizing="dynamic"
              ><mat-label>Public username</mat-label
              ><input
                matInput
                name="username"
                [(ngModel)]="username"
                required
                minlength="3"
                maxlength="32"
                pattern="[A-Za-z0-9._-]+"
                autocomplete="username"
              /><mat-hint
                >3–32 letters, numbers, periods, underscores or
                hyphens.</mat-hint
              ><mat-error
                >Use 3–32 letters, numbers, periods, underscores or
                hyphens.</mat-error
              ></mat-form-field
            >
          }
          @if (mode() === "login") {
            <mat-form-field appearance="outline" subscriptSizing="dynamic"
              ><mat-label>Email or username</mat-label
              ><input
                matInput
                name="identifier"
                [(ngModel)]="identifier"
                (ngModelChange)="clearLoginError()"
                [errorStateMatcher]="loginErrorState"
                required
                autocomplete="username"
            /></mat-form-field>
          } @else if (mode() !== "reset") {
            <mat-form-field appearance="outline" subscriptSizing="dynamic"
              ><mat-label>Email</mat-label
              ><input
                matInput
                name="email"
                [(ngModel)]="email"
                type="email"
                email
                required
                autocomplete="email"
              /><mat-error
                >Enter a valid email address.</mat-error
              ></mat-form-field
            >
          }
          @if (mode() !== "forgot") {
            <mat-form-field appearance="outline" subscriptSizing="dynamic"
              ><mat-label>Password</mat-label
              ><input
                matInput
                name="password"
                [(ngModel)]="password"
                (ngModelChange)="clearLoginError()"
                [errorStateMatcher]="
                  mode() === 'login' ? loginErrorState : defaultErrorState
                "
                [type]="showPassword() ? 'text' : 'password'"
                required
                [minlength]="mode() === 'login' ? 1 : 12"
                [pattern]="mode() === 'login' ? '' : passwordPattern"
                maxlength="128"
                [autocomplete]="
                  mode() === 'login' ? 'current-password' : 'new-password'
                "
              /><button
                mat-icon-button
                matSuffix
                type="button"
                [attr.aria-label]="
                  showPassword() ? 'Hide password' : 'Show password'
                "
                [attr.aria-pressed]="showPassword()"
                (click)="showPassword.set(!showPassword())"
              >
                <mat-icon
                  [fontIcon]="showPassword() ? 'visibility_off' : 'visibility'"
                ></mat-icon></button
              ><mat-error
                >Use 12–128 characters with uppercase and lowercase letters, a
                number and a symbol.</mat-error
              ></mat-form-field
            >
            @if (mode() !== "login") {
              <mat-form-field appearance="outline" subscriptSizing="dynamic"
                ><mat-label>Confirm password</mat-label
                ><input
                  matInput
                  name="passwordConfirmation"
                  [(ngModel)]="passwordConfirmation"
                  [type]="showConfirmation() ? 'text' : 'password'"
                  [errorStateMatcher]="confirmationErrorState"
                  required
                  autocomplete="new-password"
                /><button
                  mat-icon-button
                  matSuffix
                  type="button"
                  [attr.aria-label]="
                    showConfirmation()
                      ? 'Hide confirmation password'
                      : 'Show confirmation password'
                  "
                  [attr.aria-pressed]="showConfirmation()"
                  (click)="showConfirmation.set(!showConfirmation())"
                >
                  <mat-icon
                    [fontIcon]="
                      showConfirmation() ? 'visibility_off' : 'visibility'
                    "
                  ></mat-icon></button
                ><mat-error>{{
                  passwordConfirmation
                    ? "Passwords do not match."
                    : "Confirm your password."
                }}</mat-error></mat-form-field
              >
            }
            @if (mode() === "register") {
              <atlas-avatar-editor
                [username]="username"
                (changed)="avatarPreview.set($event || '')"
                (busyChange)="avatarBusy.set($event)"
              />
            }
          }
          @if (error()) {
            <p role="alert" class="account-error">{{ error() }}</p>
          }
          <button
            mat-flat-button
            class="auth-primary"
            [disabled]="
              busy() ||
              avatarBusy() ||
              form.invalid ||
              (mode() !== 'login' &&
                mode() !== 'forgot' &&
                password !== passwordConfirmation) ||
              (mode() === 'reset' && !hasToken())
            "
          >
            {{ busy() ? "Please wait…" : title() }}
            <mat-icon
              iconPositionEnd
              [fontIcon]="
                mode() === 'login'
                  ? 'login'
                  : mode() === 'register'
                    ? 'person_add'
                    : 'mail'
              "
            ></mat-icon>
          </button>
        </form>
      }
      @if (mode() === "register" && message() && !developmentLink()) {
        <button mat-stroked-button [disabled]="busy()" (click)="resend()">
          Resend verification email
        </button>
      }
      @if (!completed()) {
        <div
          class="actions auth-links"
          [class.auth-links-centered]="mode() !== 'login'"
        >
          @if (mode() === "login") {
            <a routerLink="/register" [queryParams]="returnParams()"
              >Create account</a
            ><a routerLink="/forgot" [queryParams]="returnParams()"
              >Forgot password?</a
            >
          } @else {
            <a routerLink="/login" [queryParams]="returnParams()"
              >Already have an account? Sign in</a
            >
          }
        </div>
      }
      @if (mode() === "login") {
        <details>
          <summary>Need another verification email?</summary>
          <form
            #verificationForm="ngForm"
            (ngSubmit)="verificationForm.valid && resend(verificationEmail)"
          >
            <mat-form-field appearance="outline" subscriptSizing="dynamic"
              ><mat-label>Verification email address</mat-label
              ><input
                matInput
                name="verificationEmail"
                [(ngModel)]="verificationEmail"
                type="email"
                email
                required
                autocomplete="email" /></mat-form-field
            ><button
              mat-stroked-button
              [disabled]="busy() || verificationForm.invalid"
            >
              Resend verification email
            </button>
          </form>
        </details>
      }
    }
  </section>`,
})
export class AccountComponent {
  private readonly dialogs = inject(MatDialog);
  readonly api = inject(CommunityApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly busy = signal(false);
  readonly error = signal("");
  readonly message = signal("");
  readonly showPassword = signal(false);
  readonly showConfirmation = signal(false);
  readonly passwordPattern =
    "(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{12,128}";
  readonly confirmationErrorState = {
    isErrorState: (control: FormControl | null) =>
      !!control?.touched &&
      (control.invalid || this.password !== this.passwordConfirmation),
  };
  readonly loginRejected = signal(false);
  readonly defaultErrorState = inject(ErrorStateMatcher);
  readonly loginErrorState = { isErrorState: () => this.loginRejected() };
  readonly avatarPreview = signal("");
  readonly avatarBusy = signal(false);
  readonly completed = signal(false);
  readonly developmentLink = signal<UrlTree | null>(null);
  readonly reports = signal<Report[]>([]);
  readonly moreReports = signal(false);
  username = "";
  email = "";
  identifier = "";
  password = "";
  passwordConfirmation = "";
  verificationEmail = "";
  clearLoginError() {
    if (this.mode() === "login" && this.loginRejected()) {
      this.loginRejected.set(false);
      this.error.set("");
    }
  }
  mode() {
    return this.route.snapshot.url.at(-1)?.path ?? "account";
  }
  returnParams() {
    return { returnUrl: this.route.snapshot.queryParamMap.get("returnUrl") };
  }
  hasToken() {
    return (
      !!this.route.snapshot.queryParamMap.get("userId") &&
      !!this.route.snapshot.queryParamMap.get("token")
    );
  }
  title() {
    return (
      (
        {
          login: "Sign in",
          register: "Create account",
          forgot: "Send reset email",
          reset: "Reset password",
          verify: "Verify email",
          moderation: "Moderation",
          account: "Your account",
        } as Record<string, string>
      )[this.mode()] ?? "Your account"
    );
  }
  constructor() {
    void this.api
      .refreshSession()
      .then(() => {
        if (this.mode() === "account") {
          if (!this.username) this.username = this.api.user()?.username ?? "";
          if (!this.email) this.email = this.api.user()?.email ?? "";
        }
        if (this.mode() === "moderation" && this.api.user()?.isModerator)
          void this.loadReports();
      })
      .catch(() =>
        this.error.set("Unable to load your session. Please retry."),
      );
  }
  private async run(action: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set("");
    this.message.set("");
    try {
      await action();
    } catch (e) {
      if (
        this.mode() === "login" &&
        e instanceof CommunityError &&
        [400, 401, 403].includes(e.status)
      ) {
        this.loginRejected.set(true);
        this.error.set(
          "Unable to sign in. Check your email or username and password, and verify your email before signing in.",
        );
        return;
      }
      this.error.set(
        e instanceof Error ? e.message : "Request failed. Please retry.",
      );
    } finally {
      this.busy.set(false);
    }
  }
  submit(form: NgForm) {
    if (
      form.invalid ||
      (this.mode() !== "login" &&
        this.mode() !== "forgot" &&
        this.password !== this.passwordConfirmation) ||
      (this.mode() === "reset" && !this.hasToken())
    ) {
      form.control.markAllAsTouched();
      return;
    }
    return this.run(async () => {
      const mode = this.mode();
      const body =
        mode === "login"
          ? { identifier: this.identifier, password: this.password }
          : mode === "register"
            ? {
                username: this.username,
                email: this.email,
                password: this.password,
                avatarBase64: this.avatarPreview().split(",")[1] ?? null,
              }
            : mode === "forgot"
              ? { email: this.email }
              : {
                  userId: this.route.snapshot.queryParamMap.get("userId"),
                  token: this.route.snapshot.queryParamMap.get("token"),
                  password: this.password,
                };
      const result = await this.api.write<{
        message?: string;
        delivery?: string;
        verificationUrl?: string;
      }>("POST", "/api/account/" + mode, body);
      this.password = "";
      this.passwordConfirmation = "";
      if (mode === "login") {
        await this.api.refreshSession();
        const target = this.route.snapshot.queryParamMap.get("returnUrl");
        await this.router.navigateByUrl(accountReturnUrl(target));
      } else {
        this.completed.set(true);
        if (
          mode === "register" &&
          result?.delivery === "local" &&
          result.verificationUrl
        ) {
          const link = new URL(result.verificationUrl, location.origin);
          if (link.pathname === "/verify") {
            const tree = this.router.parseUrl(link.pathname + link.search);
            const returnUrl =
              this.route.snapshot.queryParamMap.get("returnUrl");
            if (returnUrl)
              tree.queryParams["returnUrl"] = accountReturnUrl(returnUrl);
            this.developmentLink.set(tree);
          }
        }
        this.message.set(
          result?.message ??
            (mode === "register"
              ? "Account created. Check your inbox to verify your email, then sign in."
              : mode === "forgot"
                ? "If that address has an account, a reset email has been sent."
                : "Password reset. You can now sign in."),
        );
      }
    });
  }
  saveProfile() {
    return this.run(async () => {
      const result = await this.api.write<{ message?: string }>(
        "PUT",
        "/api/account/profile",
        { username: this.username, email: this.email },
      );
      await this.api.refreshSession();
      this.message.set(
        result?.message ??
          "Profile saved. Check your inbox if your email changed.",
      );
    });
  }
  resend(email = this.email) {
    return this.run(async () => {
      const result = await this.api.write<{ message?: string }>(
        "POST",
        "/api/account/resend-verification",
        { email },
      );
      this.message.set(result?.message ?? "Verification email requested.");
    });
  }
  verifyLocally() {
    const link = this.developmentLink();
    if (!link) return;
    return this.run(async () => {
      await this.api.write("POST", "/api/account/verify-local", {
        userId: link.queryParams["userId"],
        token: link.queryParams["token"],
      });
      await this.api.refreshSession();
      await this.router.navigateByUrl(
        accountReturnUrl(this.route.snapshot.queryParamMap.get("returnUrl")),
      );
    });
  }
  verify() {
    if (!this.hasToken()) {
      this.error.set(
        "This verification link is incomplete. Request a new verification email.",
      );
      return;
    }
    return this.run(async () => {
      await this.api.write("POST", "/api/account/verify", {
        userId: this.route.snapshot.queryParamMap.get("userId"),
        token: this.route.snapshot.queryParamMap.get("token"),
      });
      await this.api.refreshSession();
      this.message.set("Email verified. You can now sign in.");
      this.completed.set(true);
    });
  }
  async openDeleteDialog() {
    const deleted = await firstValueFrom(
      this.dialogs
        .open(DeleteAccountDialogComponent, {
          width: "480px",
          maxWidth: "calc(100vw - 32px)",
          ariaLabel: "Delete account confirmation",
        })
        .afterClosed(),
    );
    if (deleted) await this.router.navigateByUrl("/");
  }
  loadReports(append = false) {
    return this.run(async () => {
      const offset = append ? this.reports().length : 0;
      const result = await this.api.get<{ items: Report[]; hasMore: boolean }>(
        "/api/community/reports?offset=" + offset,
      );
      this.reports.update((items) =>
        append ? [...items, ...result.items] : result.items,
      );
      this.moreReports.set(result.hasMore);
    });
  }
  moderate(id: string, action: string) {
    return this.run(async () => {
      if (
        action === "ban" &&
        !window.confirm("Ban this account from community participation?")
      )
        return;
      await this.api.write(
        "PUT",
        "/api/community/reports/" + encodeURIComponent(id),
        { action },
      );
      this.reports.update((items) => items.filter((item) => item.id !== id));
      this.message.set("Report resolved.");
    });
  }
}
