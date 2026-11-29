using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ModelAtlas.Api;
using Xunit;

namespace ModelAtlas.Tests;

public class DemoSeedTests
{
    static CatalogSnapshot Catalog()
    {
        var catalog = new CatalogService(Path.Combine(AppContext.BaseDirectory, "Data", "catalog.json")).Snapshot;
        return catalog with { Releases = catalog.Releases.Take(2).ToList() };
    }

    static ServiceProvider Services(SqliteConnection connection) => new ServiceCollection()
        .AddLogging()
        .AddDbContext<CommunityDb>(options => options.UseSqlite(connection))
        .AddIdentityCore<AccountUser>(options =>
        {
            options.User.RequireUniqueEmail = true;
            options.Password.RequiredLength = 12;
        })
        .AddEntityFrameworkStores<CommunityDb>()
        .Services.BuildServiceProvider();

    static async Task<string> ContentSnapshot(CommunityDb db) => System.Text.Json.JsonSerializer.Serialize(new
    {
        posts = await db.Set<CommunityPost>().AsNoTracking().OrderBy(p => p.Id).ToListAsync(),
        comments = await db.Set<CommunityComment>().AsNoTracking().OrderBy(c => c.Id).ToListAsync(),
        likes = await db.Set<CommunityLike>().AsNoTracking().OrderBy(l => l.PostId).ThenBy(l => l.UserId).ToListAsync()
    });

    [Fact]
    public async Task SeedMeetsCountsUsesRealIdentityPasswordsAndPreservesEditsOnRerun()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        using var services = Services(connection);
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CommunityDb>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<AccountUser>>();
        await db.Database.EnsureCreatedAsync();
        var catalog = Catalog();
        var configuration = new ConfigurationBuilder().Build();

        var first = await DemoSeed.SeedAsync(db, users, catalog, configuration);
        Assert.Equal(24, first.AccountsAdded);
        Assert.Equal(30, first.PostsAdded);
        var seededPosts = await db.Set<CommunityPost>().ToListAsync();
        Assert.Equal(seededPosts.Sum(DemoSeed.CommentCount), first.CommentsAdded);
        Assert.Equal(seededPosts.Sum(DemoSeed.LikeCount), first.LikesAdded);
        Assert.True(seededPosts.Select(DemoSeed.CommentCount).Distinct().Count() >= 5);
        Assert.True(seededPosts.Select(DemoSeed.LikeCount).Distinct().Count() >= 5);
        Assert.Equal(5, await db.Users.CountAsync(u => u.Avatar != null));
        Assert.Equal(24, await db.Users.Select(u => u.UserName).Distinct().CountAsync());
        Assert.Equal(10, await db.Set<CommunityPost>().CountAsync(p => p.Type == "question"));
        Assert.Equal(10, await db.Set<CommunityPost>().CountAsync(p => p.Type == "discussion"));
        Assert.True(await CommunityEndpoints.FeedQuery(db, null, null, null, "unanswered", null).CountAsync() >= 4);
        Assert.Equal(2, await db.Set<CommunityPost>().CountAsync(p => p.Type == "question" && p.Solved));
        foreach (var release in catalog.Releases)
        {
            var reviews = await db.Set<CommunityPost>().Where(p => p.Type == "review" && p.ModelId == release.Id).ToListAsync();
            Assert.Equal(5, reviews.Count);
            Assert.Equal(5, reviews.Select(p => p.AuthorId).Distinct().Count());
            Assert.All(reviews, p => Assert.Equal(release.Name, p.ModelName));
        }
        var user = (await users.FindByNameAsync("Anna.Mueller"))!;
        Assert.True(user.EmailConfirmed);
        Assert.False(user.IsBanned);
        Assert.False(Accounts.IsModerator(user, configuration));
        Assert.True(await users.CheckPasswordAsync(user, DemoSeed.Password));
        Assert.False(await users.CheckPasswordAsync(user, "wrong-password"));
        Assert.NotEqual(DemoSeed.Password, user.PasswordHash);

        var snapshot = await ContentSnapshot(db);
        await using (var secondConnection = new SqliteConnection("Data Source=:memory:"))
        {
            await secondConnection.OpenAsync();
            using var secondServices = Services(secondConnection);
            using var secondScope = secondServices.CreateScope();
            var secondDb = secondScope.ServiceProvider.GetRequiredService<CommunityDb>();
            await secondDb.Database.EnsureCreatedAsync();
            await DemoSeed.SeedAsync(secondDb, secondScope.ServiceProvider.GetRequiredService<UserManager<AccountUser>>(),
                catalog with { Releases = catalog.Releases.AsEnumerable().Reverse().ToList() }, configuration);
            Assert.Equal(snapshot, await ContentSnapshot(secondDb));
        }

        var post = await db.Set<CommunityPost>().FirstAsync();
        post.Title = "My edited demo post";
        post.Body = "Keep my writing";
        user.UserName = "renamed-demo-user";
        Assert.True((await users.UpdateAsync(user)).Succeeded);
        await db.SaveChangesAsync();

        Assert.Equal(new DemoSeedResult(0, 0, 0, 0), await DemoSeed.SeedAsync(db, users, catalog, configuration));
        db.ChangeTracker.Clear();
        Assert.Equal("My edited demo post", (await db.Set<CommunityPost>().FindAsync(post.Id))!.Title);
        Assert.Equal("Keep my writing", (await db.Set<CommunityPost>().FindAsync(post.Id))!.Body);
        Assert.Equal("renamed-demo-user", (await users.FindByIdAsync(user.Id))!.UserName);
        Assert.Equal(24, await db.Users.CountAsync());
    }

    [Fact]
    public void EveryCatalogReleaseHasFiveValidClearlySyntheticReviewPerspectives()
    {
        var catalog = new CatalogService(Path.Combine(AppContext.BaseDirectory, "Data", "catalog.json")).Snapshot;
        foreach (var release in catalog.Releases)
        {
            var reviews = Enumerable.Range(0, 5).Select(i => DemoContent.Post("review", i, release)).ToArray();
            Assert.Equal(5, reviews.Select(p => p.Title).Distinct().Count());
            Assert.All(reviews, p =>
            {
                Assert.InRange(p.Title.Length, 1, 200);
                Assert.InRange(p.Body.Length, 1, 20000);
                Assert.Contains("synthetic", p.Body, StringComparison.OrdinalIgnoreCase);
                Assert.True(p.Overall is >= 1 and <= 10);
                Assert.True(p.AccessMode is null or "local" or "hosted");
                Assert.True(CommunityEndpoints.ValidRatings(new CommunityPostInput(p.Type, p.Title, p.Body, release.Id,
                    p.Overall, p.AnswerQuality, p.InstructionFollowing, p.Speed, p.ResourceEfficiency,
                    p.Variant, p.Usage, p.Hardware, p.Runtime, p.AccessMode)));
            });
        }
    }

    [Fact]
    public async Task VersionOneUpgradeRenamesAccountsAddsPicturesAndRebalancesOldInteractionsOnce()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        using var services = Services(connection);
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CommunityDb>();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<AccountUser>>();
        await db.Database.EnsureCreatedAsync();
        var configuration = new ConfigurationBuilder().Build();
        await DemoSeed.SeedAsync(db, users, Catalog(), configuration);
        var user = (await users.FindByNameAsync("Anna.Mueller"))!;
        user.Avatar = null;
        EnsureIdentity(await users.SetUserNameAsync(user, "demo-atlas-01"));
        var claims = await db.Set<IdentityUserClaim<string>>().Where(c => c.ClaimType == "modelatlas.demo" && c.ClaimValue == "v2").ToListAsync();
        db.RemoveRange(claims);
        var post = (await db.Set<CommunityPost>().ToListAsync()).First(p => DemoSeed.CommentCount(p) == 0 && DemoSeed.LikeCount(p) == 0);
        var commenter = (await db.Users.FirstAsync(u => u.Id != post.AuthorId)).Id;
        string OldId(int i) => "demo-v1-" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{post.Id}:comment:{i}")))[..32].ToLowerInvariant();
        for (var i = 0; i < 3; i++)
            db.Add(new CommunityComment { Id = OldId(i), PostId = post.Id, AuthorId = commenter, ParentId = i == 2 ? OldId(0) : null,
                Body = DemoContent.Comment(i, i == 2) });
        db.Add(new CommunityLike { PostId = post.Id, UserId = commenter });
        await db.SaveChangesAsync();
        await DemoSeed.SeedAsync(db, users, Catalog(), configuration);
        Assert.Equal("Anna.Mueller", (await users.FindByIdAsync(user.Id))!.UserName);
        Assert.NotNull((await users.FindByIdAsync(user.Id))!.Avatar);
        Assert.Empty(await db.Set<CommunityComment>().Where(c => c.PostId == post.Id).ToListAsync());
        Assert.Empty(await db.Set<CommunityLike>().Where(l => l.PostId == post.Id).ToListAsync());
        Assert.Equal(new DemoSeedResult(0, 0, 0, 0), await DemoSeed.SeedAsync(db, users, Catalog(), configuration));
    }

    static void EnsureIdentity(IdentityResult result) => Assert.True(result.Succeeded, string.Join(", ", result.Errors.Select(e => e.Description)));

    [Fact]
    public async Task ConflictingPostRollsBackAccountsContentAndInteractions()
    {
        await using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        using var services = Services(connection);
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CommunityDb>();
        await db.Database.EnsureCreatedAsync();
        var catalog = Catalog();
        var release = catalog.Releases.OrderBy(r => r.Id, StringComparer.Ordinal).First();
        var id = "demo-v1-" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"review:{release.Id}:0")))[..32].ToLowerInvariant();
        db.Add(new CommunityPost { Id = id, Type = "discussion", Title = "Existing content" });
        await db.SaveChangesAsync();

        await Assert.ThrowsAsync<InvalidOperationException>(() => DemoSeed.SeedAsync(db,
            scope.ServiceProvider.GetRequiredService<UserManager<AccountUser>>(), catalog, new ConfigurationBuilder().Build()));
        db.ChangeTracker.Clear();
        Assert.Empty(await db.Users.ToListAsync());
        Assert.Empty(await db.Set<CommunityComment>().ToListAsync());
        Assert.Empty(await db.Set<CommunityLike>().ToListAsync());
        Assert.Empty(await db.Set<IdentityUserClaim<string>>().ToListAsync());
        Assert.Equal("Existing content", (await db.Set<CommunityPost>().SingleAsync()).Title);
    }

    [Fact]
    public async Task SeedCommandRefusesProductionBeforeResolvingDatabase()
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Production" });
        await using var app = builder.Build();
        Assert.Equal(1, await DemoSeed.RunCommandAsync(app));
    }
}
