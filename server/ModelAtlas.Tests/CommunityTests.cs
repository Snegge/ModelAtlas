using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Http;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ModelAtlas.Api;
using Xunit;

namespace ModelAtlas.Tests;

public class CommunityTests
{
    [Fact]
    public async Task HalfStepMigrationPreservesExistingRatingsAndAggregatesFractionalAspects()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var db = new CommunityDb(new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options);
        await db.GetService<IMigrator>().MigrateAsync("20261129110352_InitialCommunity");
        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO CommunityPost (Id, Type, Title, Body, Overall, AnswerQuality, CreatedAt, Solved, Hidden, Deleted)
            VALUES ('existing', 'review', 'Existing review', 'Preserve me', 8, 9, '2026-11-29 00:00:00', 0, 0, 0)
            """);
        await using var backup = new SqliteConnection("Data Source=:memory:");
        await backup.OpenAsync();
        connection.BackupDatabase(backup);
        await db.Database.MigrateAsync();
        var existing = await db.Set<CommunityPost>().SingleAsync();
        Assert.Equal(8, existing.Overall);
        Assert.Equal(9d, existing.AnswerQuality);
        existing.AnswerQuality = 8.5;
        existing.Speed = 1.5;
        db.Add(new CommunityPost { Type = "review", Overall = 7, AnswerQuality = 9 });
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        Assert.Equal(8.5, (await db.Set<CommunityPost>().SingleAsync(p => p.Id == "existing")).AnswerQuality);
        Assert.Equal(8.75, await db.Set<CommunityPost>().AverageAsync(p => p.AnswerQuality));
        Assert.Equal(1, await db.Set<CommunityPost>().CountAsync(p => p.Speed != null));
        Assert.False(db.Database.HasPendingModelChanges());

        backup.BackupDatabase(connection);
        db.ChangeTracker.Clear();
        Assert.Equal(new[] { "20261129110352_InitialCommunity" }, await db.Database.GetAppliedMigrationsAsync());
        Assert.Equal(9d, (await db.Set<CommunityPost>().SingleAsync()).AnswerQuality);
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData(1d, true)]
    [InlineData(1.5, true)]
    [InlineData(9.5, true)]
    [InlineData(10d, true)]
    [InlineData(1.25, false)]
    [InlineData(0.5, false)]
    [InlineData(10.5, false)]
    [InlineData(double.NaN, false)]
    [InlineData(double.PositiveInfinity, false)]
    public void DetailedRatingsAcceptOnlyHalfStepsAndNull(double? value, bool valid)
    {
        var input = new CommunityPostInput("review", "Review", "Body", "model", 8, value, value, value, value, null, null, null, null, null);
        Assert.Equal(valid, CommunityEndpoints.ValidRatings(input));
        Assert.False(CommunityEndpoints.ValidRatings(input with { Overall = 0 }));
        Assert.False(CommunityEndpoints.ValidRatings(input with { Overall = 11 }));
    }

    [Fact]
    public async Task FeedModelListsAndFamiliesUseStableReleaseIdsAndExplicitModelsOverrideFamilies()
    {
        var releases = new CatalogService(Path.Combine(AppContext.BaseDirectory, "Data", "catalog.json")).Snapshot.Releases;
        var family = releases[0].Family;
        var expected = releases.Where(r => r.Family == family).Select(r => r.Id).ToArray();
        Assert.Equal(expected, CommunityEndpoints.ResolveModelIds(releases, [], [family], null));
        Assert.Equal(new[] { "specific" }, CommunityEndpoints.ResolveModelIds(releases, ["specific"], [family], "legacy"));
        Assert.Equal(new[] { "legacy" }, CommunityEndpoints.ResolveModelIds(releases, [], [family], "legacy"));
        Assert.Empty(CommunityEndpoints.ResolveModelIds(releases, [], ["unknown-family"], null)!);
        Assert.Null(CommunityEndpoints.ResolveModelIds(releases, [], [], null));

        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var db = new CommunityDb(new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        db.AddRange(new CommunityPost { Id = "first", ModelId = "a" }, new CommunityPost { Id = "second", ModelId = "b" }, new CommunityPost { Id = "third", ModelId = "c" }, new CommunityPost { Id = "unlinked" });
        await db.SaveChangesAsync();
        var rows = await CommunityEndpoints.FeedQuery(db, null, null, "legacy", "latest", null, ["a", "b"]).OrderBy(p => p.Id).Select(p => p.Id).ToListAsync();
        Assert.Equal(new[] { "first", "second" }, rows);
        var trending = await CommunityRanking.Query(db, DateTime.UtcNow, null, null, null, null, 0, 50, ["a", "b"]);
        Assert.Equal(new[] { "first", "second" }, trending.Select(p => p.Id).Order());
        Assert.Empty(await CommunityRanking.Query(db, DateTime.UtcNow, null, null, null, null, 0, 50, []));
    }

    [Fact]
    public async Task ThreadsDropDeletedLeavesGroupRepliesAndAnonymizeSurvivingParentPlaceholders()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        await using var db = new CommunityDb(new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        db.Add(new CommunityPost { Id = "post" });
        db.Add(new AccountUser { Id = "secret-author", UserName = "Secret identity" });
        var now = DateTime.UtcNow;
        var parent = new CommunityComment { Id = "parent", PostId = "post", AuthorId = "secret-author", Body = "secret", Deleted = true, CreatedAt = now };
        db.AddRange(parent,
            new CommunityComment { Id = "other-parent", PostId = "post", CreatedAt = now.AddMinutes(1) },
            new CommunityComment { Id = "reply", ParentId = "parent", PostId = "post", CreatedAt = now.AddMinutes(2) },
            new CommunityComment { Id = "deleted-leaf", PostId = "post", Deleted = true },
            new CommunityComment { Id = "hidden-leaf", PostId = "post", Hidden = true },
            new CommunityComment { Id = "hidden-reply", ParentId = "parent", PostId = "post", Hidden = true });
        await db.SaveChangesAsync();

        var rows = await CommunityEndpoints.ThreadComments(db, "post");
        Assert.Equal(new[] { "parent", "reply", "other-parent" }, rows.Select(c => c.Id));
        var dto = JsonSerializer.SerializeToElement(await CommunityEndpoints.CommentDto(parent, new DefaultHttpContext(), db));
        Assert.True(dto.GetProperty("deleted").GetBoolean());
        Assert.Equal("", dto.GetProperty("body").GetString());
        Assert.Equal(JsonValueKind.Null, dto.GetProperty("author").GetProperty("id").ValueKind);
        Assert.Equal("Deleted comment", dto.GetProperty("author").GetProperty("username").GetString());
        Assert.Equal(JsonValueKind.Null, dto.GetProperty("createdAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, dto.GetProperty("editedAt").ValueKind);

        db.ChangeTracker.Clear();
        var persisted = await db.Set<CommunityComment>().SingleAsync(c => c.Id == "reply");
        Assert.Equal(DateTimeKind.Unspecified, persisted.CreatedAt.Kind);
        using var services = new ServiceCollection().AddSingleton<IConfiguration>(new ConfigurationBuilder().Build()).BuildServiceProvider();
        var context = new DefaultHttpContext { RequestServices = services };
        var persistedDto = JsonSerializer.SerializeToElement(await CommunityEndpoints.CommentDto(persisted, context, db));
        Assert.EndsWith("Z", persistedDto.GetProperty("createdAt").GetString());
    }
    [Fact]
    public async Task UnansweredQueryExcludesDiscussionsReviewsAndVisibleAnswersAndSearchIgnoresCase()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new CommunityDb(new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        foreach (var (id, type) in new[] { ("question", "question"), ("discussion", "discussion"), ("review", "review"), ("answered", "question"), ("tombstone", "question") })
            db.Add(new CommunityPost { Id = id, Type = type, Title = "MiXeD search", Solved = id == "question" });
        db.Add(new CommunityComment { PostId = "answered", Body = "answer" });
        db.Add(new CommunityComment { PostId = "tombstone", Deleted = true });
        await db.SaveChangesAsync();
        var rows = await CommunityEndpoints.FeedQuery(db, "MIXED", null, null, "unanswered", null).OrderBy(x => x.Id).Select(x => x.Id).ToListAsync();
        Assert.Equal(new[] { "question", "tombstone" }, rows);
        Assert.Equal(5, await CommunityEndpoints.FeedQuery(db, "mixed", null, null, "latest", null).CountAsync());
    }
    [Fact]
    public async Task ProductionTrendingRanksRecentDistinctExternalActivityOnOldPostsAndPagesDeterministically()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new CommunityDb(new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        foreach (var id in new[] { "author", "reader", "other", "third" }) db.Add(new AccountUser { Id = id, UserName = id });
        var now = new DateTime(2026, 11, 29, 12, 0, 0, DateTimeKind.Utc);
        var old = new CommunityPost { Id = "old", AuthorId = "author", Title = "old question", CreatedAt = now.AddDays(-90) };
        var recent = new CommunityPost { Id = "recent", AuthorId = "author", CreatedAt = now.AddHours(-1) };
        var expired = new CommunityPost { Id = "expired", AuthorId = "author", CreatedAt = now.AddDays(-2) };
        db.AddRange(old, recent, expired);
        db.Add(new CommunityComment { PostId = old.Id, AuthorId = "reader", CreatedAt = now.AddHours(-1) });
        for (var n = 0; n < 10; n++) db.Add(new CommunityComment { PostId = recent.Id, AuthorId = "author", CreatedAt = now });
        db.Add(new CommunityLike { PostId = recent.Id, UserId = "reader", CreatedAt = now });
        db.Add(new CommunityLike { PostId = recent.Id, UserId = "other", CreatedAt = now });
        db.Add(new CommunityLike { PostId = recent.Id, UserId = "third", CreatedAt = now });
        db.Add(new CommunityComment { PostId = expired.Id, AuthorId = "reader", CreatedAt = now.AddDays(-8) });
        await db.SaveChangesAsync();
        var rows = await CommunityRanking.Query(db, now, null, null, null, null, 0, 2);
        Assert.Equal(new[] { "old", "recent" }, rows.Select(x => x.Id));
        db.Add(new CommunityComment { PostId = recent.Id, AuthorId = "reader", CreatedAt = now.AddDays(-6) });
        for (var n = 0; n < 10; n++) db.Add(new CommunityComment { PostId = recent.Id, AuthorId = "reader", CreatedAt = now.AddDays(-6) });
        await db.SaveChangesAsync();
        rows = await CommunityRanking.Query(db, now, null, null, null, null, 0, 2);
        Assert.Equal("old", rows[0].Id);
        Assert.Equal("recent", (await CommunityRanking.Query(db, now, null, null, null, null, 1, 1)).Single().Id);
        Assert.Equal("old", (await CommunityRanking.Query(db, now, "question", null, null, null, 0, 50)).Single().Id);
    }
    [Fact]
    public async Task NotificationsKeepDistinctRepliesAndNewLikeActorsWithoutRelikeChurnOrSelfNotifications()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new CommunityDb(new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        db.Add(new AccountUser { Id = "author", UserName = "author" });
        var p = new CommunityPost { AuthorId = "author" }; db.Add(p); await db.SaveChangesAsync();
        await CommunityEndpoints.Notify(db, "author", "author", p.Id, "like", "like");
        await db.SaveChangesAsync(); Assert.Empty(await db.Set<CommunityNotification>().ToListAsync());
        await CommunityEndpoints.Notify(db, "author", "reader", p.Id, "like", "like"); await db.SaveChangesAsync();
        var first = await db.Set<CommunityNotification>().SingleAsync(); first.Read = true; await db.SaveChangesAsync();
        await CommunityEndpoints.Notify(db, "author", "reader", p.Id, "like", "like"); await db.SaveChangesAsync();
        Assert.True((await db.Set<CommunityNotification>().SingleAsync()).Read);
        await CommunityEndpoints.Notify(db, "author", "second-reader", p.Id, "like", "like"); await db.SaveChangesAsync();
        Assert.Equal(1, await db.Set<CommunityNotification>().CountAsync(x => !x.Read));
        await CommunityEndpoints.Notify(db, "author", "reader", p.Id, "comment", "comment", "c1"); await db.SaveChangesAsync();
        await CommunityEndpoints.Notify(db, "author", "reader", p.Id, "comment", "comment", "c2"); await db.SaveChangesAsync();
        Assert.Equal(2, await db.Set<CommunityNotification>().CountAsync(x => x.Kind == "comment"));
    }

    [Fact]
    public void UnratedAspectsRemainNullAndDoNotDiluteAverages()
    {
        var empty = CommunityEndpoints.Rating(new int?[] { null, null });
        Assert.Null(empty.Average); Assert.Equal(0, empty.Count);
        var rated = CommunityEndpoints.Rating(new int?[] { null, 8, 10 });
        Assert.Equal(9, rated.Average); Assert.Equal(2, rated.Count);
    }

    [Fact]
    public async Task DatabaseEnforcesOneActiveReviewAndOneLikeAndAllowsDeletedReviewReplacement()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options;
        await using var db = new CommunityDb(options);
        await db.Database.EnsureCreatedAsync();
        db.Users.Add(new AccountUser { Id = "a", UserName = "author" });
        db.Users.Add(new AccountUser { Id = "b", UserName = "reader" });
        var p = new CommunityPost { AuthorId = "a", ModelId = "release", Type = "review", Overall = 8 };
        db.Add(p); await db.SaveChangesAsync();
        var duplicate = new CommunityPost { AuthorId = "a", ModelId = "release", Type = "review", Overall = 9 };
        db.Add(duplicate); await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        db.Entry(duplicate).State = EntityState.Detached;
        p.Deleted = true; await db.SaveChangesAsync();
        db.Add(duplicate); await db.SaveChangesAsync();
        db.Add(new CommunityLike { UserId = "b", PostId = duplicate.Id }); await db.SaveChangesAsync();
        await using var other = new CommunityDb(options);
        other.Add(new CommunityLike { UserId = "b", PostId = duplicate.Id });
        await Assert.ThrowsAsync<DbUpdateException>(() => other.SaveChangesAsync());
        Assert.Equal(1, await db.Set<CommunityLike>().CountAsync());
    }

    [Fact]
    public async Task AccountDeletionAnonymizesContentAndCascadesPrivateRecords()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:"); await connection.OpenAsync();
        await using var db = new CommunityDb(new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        var user = new AccountUser { Id = "a", UserName = "author" }; db.Add(user);
        var p = new CommunityPost { AuthorId = "a" }; db.Add(p);
        db.Add(new CommunityComment { AuthorId = "a", PostId = p.Id, Body = "retained" });
        db.Add(new CommunityLike { UserId = "a", PostId = p.Id });
        db.Add(new CommunityNotification { UserId = "a", PostId = p.Id });
        await db.SaveChangesAsync();
        await CommunitySchema.DeleteAccountAsync(db, "a");
        db.ChangeTracker.Clear(); db.Remove((await db.Users.FindAsync("a"))!); await db.SaveChangesAsync();
        Assert.Null((await db.Set<CommunityPost>().SingleAsync()).AuthorId);
        Assert.Null((await db.Set<CommunityComment>().SingleAsync()).AuthorId);
        Assert.Empty(await db.Set<CommunityLike>().ToListAsync());
        Assert.Empty(await db.Set<CommunityNotification>().ToListAsync());
    }
}
