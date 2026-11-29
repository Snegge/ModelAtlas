# Community and accounts

## Integration plan

The Angular router maps models/:id to WorkspaceComponent. Keep the mounted comparison panel and all local storage intact. The API currently uses a JSON CatalogService and has no database. Add an independent SQLite database using Identity and EF Core. Preserve the catalog endpoints.

| Owner | Files and responsibility |
|---|---|
| Accounts backend | API Accounts/, project dependencies, migrations and Program.cs integration |
| Community backend | API Community/, community entities, schema mapping, transactions and queries |
| Community UI | Angular community/ excluding community-api.ts; feed, thread, notifications, draft dialog |
| Account and review UI | Angular accounts/, workspace detail integration |
| Integration lead | Angular community/community-api.ts, main.ts, app.component.ts, header layout, integration checks and this document |

Use same-origin JSON, camelCase, UTC timestamps, string IDs, errors with a message. GET /api/account/session returns {user,csrfToken}; writes send X-CSRF-TOKEN. User {id,username,avatarUrl,isModerator}. Account POST register/login/logout/forgot/reset/verify, PUT profile, POST avatar, DELETE account under /api/account (delete at group root). Login {identifier,password}, reset {userId,token,password}, verify {userId,token}. 

Under /api/community: GET/POST posts, GET/PUT/DELETE posts/{id}, PUT/DELETE posts/{id}/like, PUT posts/{id}/solved {solved}, POST posts/{id}/comments, PUT/DELETE comments/{id}. Post input {type,title,body,modelId,overall,answerQuality,instructionFollowing,speed,resourceEfficiency,variant,usage,hardware,runtime,accessMode}. Types question/discussion/review. GET posts takes q,type,modelId,sort,mine,offset,limit; returns {items,hasMore}. Post adds id,author,createdAt,editedAt,modelName,modelAvailable,liked,likeCount,commentCount,solved. Thread returns {post,comments}; comment {id,parentId,author,body,createdAt,editedAt,deleted}. Model reviews GET models/{id}/ratings returns {overall,answerQuality,instructionFollowing,speed,resourceEfficiency,distribution,myReviewId}, metrics {average,count}, distribution array counts from 1–10. Reviews use posts endpoint with sort latest/highest/lowest. Notifications GET notifications?unread=&offset=&limit= returns {items,hasMore,unreadCount}, items {id,postId,commentId,text,createdAt,read}; PUT notifications/{id}/read, PUT notifications/read-all. POST reports {postId,commentId,reason}, GET reports, PUT reports/{id} {action} (hide/ban/dismiss).

## Verification and progress

- Inventory complete. Existing uncommitted workspace changes carried onto feature/community-accounts. Runtime provides six agent slots. Root model variant unverified.
- Validate ownership, CSRF, private notifications, concurrency, trending, rating aggregation and persistence against a real API. Run existing server tests, client tests, build and Playwright including responsive layouts, panel and keyboard behavior.
- Local configuration selects gpt-6.2-astra (medium). All five implementation and acceptance agents started with explicit gpt-6.1-sol/medium overrides. The initial 68 client unit tests passed. Router, header and typed API integration are in place.

## Implemented behavior

The community and model review sections read the same posts and thread IDs. Reviews store the release ID and the model name at publication. SQLite enforces one visible review per author and release and one like per author and post. Public metrics exclude hidden and deleted reviews. Each aspect aggregates its own non-null samples. The catalog estimator continues to read the JSON snapshot independently.

Trending uses the last seven days of activity on posts of any age. Each distinct external commenter contributes once using their most recent visible comment. A commenter's weight is 4 / (1 + age in days), and each external like contributes 1 / (1 + age in days). Ties use post creation time descending and then post ID ascending. Ranking, filtering and pagination run in SQLite.

The shared composer keeps drafts in session storage by owner and context. After login, a guest draft transfers to the signed-in account. Reauthentication of an existing author's draft requires that same account. Model detail submissions refresh the reviews and summary together. The feed remembers loaded pages and scroll across thread navigation, subject to the current identity and review changes.

Identity sessions, verified moderator configuration, local development mail, migration commands, and backup/restore procedures are described in [Community operations](COMMUNITY-OPERATIONS.md). Account deletion anonymizes published contributions and removes private account data.

The real HTTP acceptance runner starts its own API process and SQLite database. Browser tests verify accounts through the development mail directory. Set MODELATLAS_MAIL_DIRECTORY if using an alternate location. The existing browser suite also exercises catalog and workspace regressions. Integration fixed a rendering failure caused by accessing the model review component before Angular created it. The compact summary now receives updates from the loaded review section.

## Acceptance

### Shared filled-button colors

Material filled-button container/label tokens are bound globally on body to
primary/paper, so dialogs and new controls inherit the same colors. Enabled hover
uses primary-hover; destructive-action selects danger and preserves Material disabled
states. Removed the old three-class primary overrides and excluded filled actions
from Discover's secondary hover rule. Style guide and contract checks enforce the
shared tokens. 115 unit/style tests, the dedicated rendered button-color case,
three Material consistency cases and three responsive visual-contract cases pass.

### Detail page refresh

The active Workspace detail view now shares numeric summary, avatar metadata,
setup groups and icon actions with the community. Review rows support the same
post likes, discussion links, clipboard action and owner edit/delete. The rating
summary updates after deletion. Distribution bars use Angular Material with a
separate count for each aspect. Obsolete detail/textarea/chat rules were removed,
quality-score precision aligned to the catalog, and the layout responds to content
width when the comparison panel is docked.

The fixed Python sorting prompt/answer simulation has its own component, synchronized
variant selection, visible hardware, a simulated 0.8-second processing phase,
pause/resume, character-based token pacing, progress and Replay. Paused time is
excluded. Variant/hardware changes reset playback and missing speed disables Play.

114 frontend unit/style tests and the production build pass. The full browser run
passed 89 cases with five failures from a pause-render assertion, shared-IP rate
limits and old guest-creation assumptions. The affected five passed on rerun after
updating assertions; the final four responsive/playback/unavailable-speed cases and
review action/aggregate case passed. Screenshots inspected at 390, 768, 1440 and with
a docked panel; keyboard playback and reduced motion are covered. Review action
coverage uses mocked responses; responsive reviews use the local seeded API.

### Reproducible demo dataset

Demo v2 updates the original fixture once: distinct usernames, five embedded
user-supplied portraits, varied thread interactions and clustered per-model scores.
The v1 identifiers and emails remain stable. Seed claims record the applied upgrade.
57 backend tests pass including v1 upgrade, fresh/rerun reproducibility and
preservation checks. The existing local database was upgraded after automatic
backup. A second run added zero records. Non-demo account/post/comment/like rows
matched the pre-upgrade backup. Renamed login and all five PNG avatar HTTP endpoints
were verified on the running API.

The explicit Development command `--seed-demo` creates 24 verified demo identities,
10 questions, 10 discussions and five reviews for each JSON catalog release.
The current catalog produces 240 posts, 708 comments and 1200 likes. Four questions
remain unanswered and two are solved. Stable IDs, content and a fixed UTC anchor
make the logical dataset reproducible across devices. Existing seeded edits are
preserved and unrelated conflicts roll back the insert transaction.

The seed command backs up SQLite before migrations or inserts and exits without
binding a server port. 56 backend tests pass, including repeat-run preservation,
rollback and cross-database reproducibility. CLI validation produced all 44 release
review groups, rejected Production and added zero rows on rerun. The local database
was populated after automatic backup. Comparison against the original backup found
all pre-existing account/post/comment/like rows unchanged. Demo sign-in and own-post
API access were verified on the running local instance.

See [Demo data](DEMO-DATA.md) for the portable command and demo credentials.

### Second usability review in progress
Final validation passed 52 backend tests and 107 client unit/style tests.
The full browser run passed 84 cases with four failures caused by an obsolete
slider ARIA assertion or shared-IP rate limiting from concurrent runs. All six
affected/filter/responsive cases then passed sequentially. Production builds pass.

Accounts UI owns avatar auto-save/delete, compact profile layout, password confirmation
dialog for deletion and contextual auth validation. Community dialog owner implements
half-step optional aspect sliders and prominent Overall chips. Community view owner
implements live search, category tabs, filter dialog with multiple releases/families
and clickable posts. Backend community owner adds half-step persistence migration
and repeated modelIds/families query parameters. Integration backend owner aligns
error tokens, removes avatar and hides the workspace panel on account routes.
Specific model selections override family filters. Overall remains integer 1–10.

The integrated backend passes 52 tests, including upgrading an initial-schema
database with existing reviews and restoring its backup. The frontend passes
107 unit/style tests. Production builds succeed. Focused browser checks verified
account/avatar errors, auto upload/delete, password confirmation errors and the
deletion dialog at 390 and 1440 pixels without page errors or horizontal overflow.

The targeted production-browser test verifies debounce search, repeated URL filters,
multi-model selection, family selection and explicit-model precedence, removal
fallback and browser-back restoration. The review test confirms 6.5 persists through
the real API. Native Material slider values are checked through their value property.

### Usability review follow-up

Community changes follow the user's review: Home opens Trending, thread content
starts without a page heading or back button, compact filters and icon actions
keep posts prominent. The composer uses white surfaces, type chips, searchable
models, integer 1–10 rating choices and a visible optional Detailed rating section.
Close silently retains the draft. Publish handles authentication using the existing
return flow. Report actions are removed from the public post UI. The global footer
is removed. Accounts gain avatar previews, contextual links and field-level errors.
Model details place the complete reviews area below the model content with a compact
numeric summary beside the model heading.

Avatar replacement now changes the image URL using the public Identity concurrency
revision. A storage roundtrip confirmed the upload persisted; the previous stable
URL could retain stale pixels in already mounted images. Registration and profile
pickers now show a preview; profile replacements require an explicit Save avatar.
Rating choices remain integer values from 1 through 10, selected through numbered
chips. Optional values can be cleared back to null.

Verification of this review: 40 server tests and 87 client unit/style tests passed.
Production builds succeeded. Full Playwright suite passed 86 cases with one
rating-chip accessible-name failure; after fixing the chip input binding the final
nine community/account cases all passed. Avatar checks compare actual rendered
pixels and persisted PNG bytes after replacement and relogin. Responsive populated
feed and dialog checks cover 390, 768 and 1440 pixels.

### Account recovery follow-up

Reproduced on the user's live 4200/5050 instance: registration succeeded, but required verification was only delivered to a local JSON file while the UI told the user to check their inbox. New Development registrations now show a same-origin verification action. Production retains email delivery. Registration rolls back if delivery fails. Existing accounts can request another verification message from the login page.

Session reads now use the community read limit rather than consuming the account action quota. The UI preserves typed values during asynchronous session loading and adds validation, password confirmation, a separate successful-registration view and actionable verification errors. Default local launch settings select Development on port 5050. The live API was restarted using the existing database and key directory.

- Locked NuGet restore and migration-snapshot consistency checked. Release builds succeeded for ASP.NET Core and Angular. The application uses the existing Angular dependencies.
- 37 .NET tests passed. 18 Python tests passed, including five real HTTP integration scenarios using real cookies, verification messages, parallel writes, private notifications, ratings, moderator actions and a server restart. A separate failure-isolation check confirmed that a previously authenticated catalog reader receives a catalog response even when the community database cannot be opened.
- 87 frontend unit and style tests passed. Browser acceptance covers real sign-up with an avatar, login by username and email, account-specific drafts, expired sessions, offline retry, shared review identity, paging, filtered back navigation, focus and content widths with the existing workspace.
- Moderators receive a paginated report queue with direct links to comments. An author who has deleted their account cannot be banned through an old report. A report against their comment cannot affect the post author's account. Resolved reports reject further actions.
- The existing Discover test now checks the catalog counts displayed by the working tree's Method page. Its old assertion referenced a section already removed in the pre-existing edits. Existing comparison fixtures intercept only catalog/evaluation operations.
- Development delivery was tested through the local mail directory. A live SMTP relay, production hosting and the Linux native image runtime were outside the executed validation.
- Final Playwright run: **86 passed, 0 failed** on the production Angular bundle with the Release API and an isolated SQLite database. The moderator queue rendering regression uses a deterministic paginated response fixture; server authorization, report resolution and bans are exercised over real HTTP. Local test servers used separate ports from the existing developer instance.
