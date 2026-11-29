# Reproducible community demo data

From the repository root, run:

```powershell
dotnet run --project .\server\ModelAtlas.Api -- --seed-demo
```

On Linux or macOS:

```sh
dotnet run --project server/ModelAtlas.Api -- --seed-demo
```

The command uses the local Development launch profile, applies migrations, inserts
the versioned demo dataset and exits. Start the API normally afterwards. Stop the
running API before running this command to avoid build locks and concurrent edits.

The same tracked catalog and seed source create the same logical dataset on every
machine. Run the command again after synchronizing the repository on your laptop.
The SQLite database, session keys and backups stay local.

## Dataset

- 24 verified accounts with distinct names such as `Anna.Mueller`,
  `HannahCodes`, `Robin.LocalAI`, `TobiasWeber` and `SophieReads`.
- These five accounts use the supplied portrait images embedded in the repository.
- 10 questions and 10 discussions.
- Five reviews for every release currently present in the JSON catalog.
- With the current 44 releases this creates 220 reviews and 240 posts in total.
- Comments, one-level replies and likes for populated threads.
- At least four questions have no answers; two answered questions are marked solved.
- Each body identifies its content as synthetic demo material.

Sign in using a demo username (printed by the command) or its stable email
(`demo-atlas-01@example.test` through `demo-atlas-24@example.test`) and the shared
password `AtlasDemo-2026!`.
These credentials are intended for local demonstrations. The command is limited
to Development.

Content, scores, author assignments and IDs are deterministic. Timestamps use
2026-11-29 as their fixed reference date, so Trending activity eventually ages out.
The dataset does not represent real model testing or community opinions.

Demo v2 distributes 0–18 comments and 0–20 likes per thread. Review scores cluster
around a model-specific demo average, with five independent reviewers per release.
The pictures are embedded assets, so no files from the original computer are needed.

The first v2 run upgrades existing v1 fixtures: default usernames are renamed,
missing portraits filled, untouched review scores and generated interactions
rebalanced. Custom usernames, uploaded portraits, edited/hidden/deleted contents
and contributions from ordinary users are retained. Subsequent executions add missing
seed records without repeating the upgrade. Database constraints
still apply. A conflict aborts the seed transaction instead of reusing an unrelated
account or review.

The command prints the backup location and inserted record counts. Keep that
backup private. Follow [Community operations](COMMUNITY-OPERATIONS.md) for restoring
the database and its matching key ring.
