import { Component, inject } from "@angular/core";
import { ViewportScroller } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { ComparisonPanelComponent } from "./workspace/comparison-panel.component";
import { WorkspaceStore } from "./workspace/workspace.store";
import { AccountMenuComponent } from "./accounts/account-menu.component";
import { CommunityApi } from "./community/community-api";
import { PostDialog } from "./community/post-dialog";
@Component({
  selector: "atlas-app",
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, ComparisonPanelComponent, AccountMenuComponent],
  template: `
    <div class="app-page" [class.panel-docked]="s.panelOpen() && !s.panelModal()" [attr.inert]="s.panelOpen() && s.panelModal() ? '' : null">
    <a class="skip-link" href="#main-content">Skip to workspace</a>
    <header class="app-header">
      <a class="brand" routerLink="/" aria-label="Model Atlas explorer"
        ><img src="/atlas.svg" alt="" width="32" height="32" /><span
          >MODEL <strong>ATLAS</strong></span
        ><span class="prototype-tag">INTERACTION LAB</span></a
      >
      <nav aria-label="Main navigation">
        <a
          routerLink="/"
          routerLinkActive="active"
          [routerLinkActiveOptions]="{ exact: true }"
          >Explorer</a
        ><a routerLink="/discover" routerLinkActive="active">Discover</a
        ><a routerLink="/favourites" routerLinkActive="active">Favourites</a
        ><a routerLink="/community" routerLinkActive="active">Community</a
        ><a routerLink="/methodology" routerLinkActive="active"
          >Method & data</a
        >
      </nav>
      <atlas-account-menu />
    </header>
    <main id="main-content" tabindex="-1"><router-outlet /></main>
    </div>
    <atlas-comparison-panel />
  `,
})
export class AppComponent {
  readonly s = inject(WorkspaceStore);
  constructor() {
    inject(PostDialog);
    void inject(CommunityApi).refreshSession().catch(() => {});
    inject(ViewportScroller).setOffset(() => [0, (document.querySelector('.app-header')?.getBoundingClientRect().height ?? 96) + 16]);
  }
}
