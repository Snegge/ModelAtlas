import { bootstrapApplication } from "@angular/platform-browser";
import { provideHttpClient } from "@angular/common/http";
import { provideRouter, withInMemoryScrolling } from "@angular/router";
import { AppComponent } from "./app/app.component";
import { DiscoverComponent } from "./app/discover.component";
import { WorkspaceComponent } from "./app/workspace/workspace.component";
import { MethodologyComponent } from "./app/methodology.component";
import { FavouritesPageComponent } from "./app/workspace/favourites-page.component";
import { CommunityComponent } from "./app/community/community.component";
import { AccountComponent } from "./app/accounts/account.component";
bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(),
    provideRouter(
      [
        { path: "", component: WorkspaceComponent },
        { path: "favourites", component: FavouritesPageComponent },
        { path: "discover", component: DiscoverComponent },
        { path: "models/:id", component: WorkspaceComponent },
        { path: "methodology", component: MethodologyComponent },
        { path: "community", component: CommunityComponent },
        { path: "community/mine", component: CommunityComponent },
        { path: "community/posts/:id", component: CommunityComponent },
        { path: "notifications", component: CommunityComponent },
        ...["login", "register", "account", "forgot", "reset", "verify", "moderation"]
          .map(path => ({ path, component: AccountComponent })),
        { path: "**", redirectTo: "" },
      ],
      withInMemoryScrolling({ anchorScrolling: "enabled" }),
    ),
  ],
}).catch(console.error);
