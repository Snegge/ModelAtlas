using System.Buffers.Binary;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace ModelAtlas.Api;

public sealed record DemoSeedResult(int AccountsAdded, int PostsAdded, int CommentsAdded, int LikesAdded);

public static class DemoSeed
{
    public const string Password = "AtlasDemo-2026!";
    public const int AccountCount = 24;
    public static readonly DateTime Epoch = new(2026, 11, 29, 12, 0, 0, DateTimeKind.Utc);
    const string Marker = "modelatlas.demo";
    public static readonly string[] Names = [
        "Anna.Mueller", "HannahCodes", "Robin.LocalAI", "TobiasWeber", "SophieReads",
        "Max.Token", "LeaLang", "JonasBuilds", "MiraWrites", "FelixData", "NoraAI", "DavidDev",
        "ClaraContext", "BenReasoning", "EmilOpen", "LinaLearns", "PaulPrompt", "ZoeResearch",
        "OskarGPU", "AmiraChat", "TheoTools", "JuliaTests", "SamSmallModels", "AlexAtlas"
    ];
    static readonly string[] Pictures = ["anna", "hannah", "robin", "tobias", "sophie"];

    static byte[]? Avatar(int index)
    {
        if (index >= Pictures.Length) return null;
        using var stream = typeof(DemoSeed).Assembly.GetManifestResourceStream($"ModelAtlas.Api.Demo.Avatars.{Pictures[index]}.png")
            ?? throw new InvalidOperationException("Demo avatar asset is missing.");
        using var bytes = new MemoryStream();
        stream.CopyTo(bytes);
        return Accounts.DecodeAvatar(bytes.ToArray());
    }

    internal static int CommentCount(CommunityPost post)
    {
        if (post.Type == "question" && Enumerable.Range(0, 4).Any(i => post.Id == Id($"question:general:{i}"))) return 0;
        return new[] { 0, 1, 2, 3, 5, 8, 13, 18 }[Number(post.Id) % 8];
    }
    internal static int LikeCount(CommunityPost post) => new[] { 0, 0, 1, 2, 4, 7, 12, 20 }[Number(post.Id + ":likes") % 8];

    public static async Task<int> RunCommandAsync(WebApplication app)
    {
        if (!app.Environment.IsDevelopment())
        {
            Console.Error.WriteLine("Demo seeding requires the Development environment.");
            return 1;
        }

        try
        {
            using var scope = app.Services.CreateScope();
            var services = scope.ServiceProvider;
            var db = services.GetRequiredService<CommunityDb>();
            var path = Path.GetFullPath(new SqliteConnectionStringBuilder(db.Database.GetConnectionString()).DataSource);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            if (File.Exists(path))
            {
                var backupPath = path + $".demo-backup-{DateTime.UtcNow:yyyyMMddTHHmmssfffffff}.db";
                await using var source = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = path, Mode = SqliteOpenMode.ReadOnly, Pooling = false }.ToString());
                await using var backup = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = backupPath, Pooling = false }.ToString());
                await source.OpenAsync();
                await backup.OpenAsync();
                source.BackupDatabase(backup);
                Console.WriteLine($"SQLite backup: {backupPath}");
            }
            else
            {
                Console.WriteLine($"Creating demo database: {path}");
            }

            await db.Database.MigrateAsync();
            var result = await SeedAsync(db, services.GetRequiredService<UserManager<AccountUser>>(),
                services.GetRequiredService<CatalogService>().Snapshot, app.Configuration);
            Console.WriteLine($"Demo v2 applied; added: {result.AccountsAdded} accounts, {result.PostsAdded} posts, {result.CommentsAdded} comments, {result.LikesAdded} likes.");
            Console.WriteLine($"Dataset: {AccountCount} demo accounts, 10 questions, 10 discussions, 5 reviews per catalog release. Fixed UTC anchor: {Epoch:O}.");
            Console.WriteLine($"Sign in: {string.Join(", ", Names)}; password: {Password}");
            return 0;
        }
        catch (Exception error) when (error is SqliteException or DbUpdateException or InvalidOperationException or IOException or UnauthorizedAccessException)
        {
            Console.Error.WriteLine($"Demo seed failed; inserted demo rows were rolled back. {error.Message}");
            return 1;
        }
    }

    public static async Task<DemoSeedResult> SeedAsync(CommunityDb db, UserManager<AccountUser> users,
        CatalogSnapshot catalog, IConfiguration configuration)
    {
        var moderators = configuration.GetSection("Accounts:ModeratorEmails").Get<string[]>() ?? [];
        var accounts = Enumerable.Range(1, AccountCount).Select(i => new AccountUser
        {
            Id = $"demo-v1-user-{i:00}",
            UserName = Names[i - 1],
            Email = $"demo-atlas-{i:00}@example.test",
            Avatar = Avatar(i - 1),
            EmailConfirmed = true
        }).ToArray();
        if (accounts.Any(a => moderators.Contains(a.Email, StringComparer.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Demo emails must not be configured as moderators.");

        await using var transaction = await db.Database.BeginTransactionAsync();
        var accountsAdded = 0;
        var upgrade = false;
        foreach (var account in accounts)
        {
            var existing = await users.FindByIdAsync(account.Id);
            if (existing != null)
            {
                if (!(await users.GetClaimsAsync(existing)).Any(c => c.Type == Marker && c.Value == "v1"))
                    throw new InvalidOperationException($"Reserved demo account ID conflict: {account.Id}");
                if (!(await users.GetClaimsAsync(existing)).Any(c => c.Type == Marker && c.Value == "v2"))
                {
                    upgrade = true;
                    if (existing.UserName == existing.Email!.Split('@')[0])
                        Ensure(await users.SetUserNameAsync(existing, account.UserName!));
                    if (existing.Avatar is null && account.Avatar is not null)
                    {
                        existing.Avatar = account.Avatar;
                        Ensure(await users.UpdateAsync(existing));
                    }
                }
                continue;
            }

            Ensure(await users.CreateAsync(account, Password));
            Ensure(await users.AddClaimAsync(account, new Claim(Marker, "v1")));
            upgrade = true;
            accountsAdded++;
        }

        var posts = new List<CommunityPost>();
        var releases = catalog.Releases.OrderBy(r => r.Id, StringComparer.Ordinal).ToArray();
        foreach (var type in new[] { "question", "discussion" })
        {
            for (var index = 0; index < 10; index++)
                posts.Add(Post(type, index, null, accounts));
        }
        foreach (var release in releases)
        {
            for (var index = 0; index < 5; index++)
                posts.Add(Post("review", index, release, accounts));
        }

        var postsAdded = 0;
        var commentsAdded = 0;
        var likesAdded = 0;
        foreach (var post in posts)
        {
            var existing = await db.Set<CommunityPost>().FindAsync(post.Id);
            if (existing is null)
            {
                db.Add(post);
                postsAdded++;
            }
            else if (existing.Type != post.Type || existing.ModelId != post.ModelId || existing.AuthorId != null && existing.AuthorId != post.AuthorId)
            {
                throw new InvalidOperationException($"Reserved demo post ID conflict: {post.Id}");
            }
            if (existing is { Deleted: true } or { Hidden: true })
                continue;
            if (upgrade && existing is { EditedAt: null } && post.Type == "review")
            {
                existing.Overall = post.Overall;
                existing.AnswerQuality = post.AnswerQuality;
                existing.InstructionFollowing = post.InstructionFollowing;
                existing.Speed = post.Speed;
                existing.ResourceEfficiency = post.ResourceEfficiency;
                const string ratingSentence = "The overall ";
                var sentenceStart = existing.Body.LastIndexOf(ratingSentence, StringComparison.Ordinal);
                if (sentenceStart >= 0)
                    existing.Body = existing.Body[..sentenceStart] + post.Body[post.Body.LastIndexOf(ratingSentence, StringComparison.Ordinal)..];
            }

            var authorIndex = Array.FindIndex(accounts, a => a.Id == post.AuthorId);
            var parentId = Id($"{post.Id}:comment:0");
            var commentCount = CommentCount(post);
            if (upgrade)
            {
                var desired = Enumerable.Range(0, commentCount).Select(i => Id($"{post.Id}:comment:{i}")).ToHashSet();
                var oldComments = await db.Set<CommunityComment>().Where(c => c.PostId == post.Id).ToListAsync();
                var removable = oldComments.Where(c => !desired.Contains(c.Id) && c.EditedAt is null && !c.Deleted && !c.Hidden &&
                    c.AuthorId != null && c.AuthorId.StartsWith("demo-v1-user-") &&
                    Enumerable.Range(0, 3).Any(i => c.Id == Id($"{post.Id}:comment:{i}")) &&
                    Enumerable.Range(0, 3).Any(i => c.Body == DemoContent.Comment(i, i == 2))).ToArray();
                foreach (var old in removable)
                {
                    if (!oldComments.Any(c => c.ParentId == old.Id && !removable.Contains(c))) db.Remove(old);
                }
                var oldLikes = await db.Set<CommunityLike>().Where(l => l.PostId == post.Id && l.UserId.StartsWith("demo-v1-user-")).ToListAsync();
                var desiredLikes = Enumerable.Range(1, LikeCount(post)).Select(i => accounts[(authorIndex + i) % AccountCount].Id).ToHashSet();
                db.RemoveRange(oldLikes.Where(l => !desiredLikes.Contains(l.UserId)));
            }
            for (var index = 0; index < commentCount; index++)
            {
                var comment = new CommunityComment
                {
                    Id = Id($"{post.Id}:comment:{index}"),
                    PostId = post.Id,
                    ParentId = index > 0 && index % 3 == 2 ? parentId : null,
                    AuthorId = accounts[(authorIndex + index + 1) % AccountCount].Id,
                    Body = DemoContent.Comment(index + (int)(Number(post.Id) % 6), index > 0 && index % 3 == 2),
                    CreatedAt = post.CreatedAt.AddMinutes(index + 1)
                };
                var previous = await db.Set<CommunityComment>().FindAsync(comment.Id);
                if (previous is null)
                {
                    db.Add(comment);
                    commentsAdded++;
                }
                else if (previous.PostId != comment.PostId || previous.ParentId != comment.ParentId || previous.AuthorId != null && previous.AuthorId != comment.AuthorId)
                {
                    throw new InvalidOperationException($"Reserved demo comment ID conflict: {comment.Id}");
                }
                else if (upgrade && previous.EditedAt is null && !previous.Deleted && !previous.Hidden &&
                    previous.Body == DemoContent.Comment(index, index == 2))
                {
                    previous.Body = comment.Body;
                }
            }
            for (var index = 1; index <= LikeCount(post); index++)
            {
                var userId = accounts[(authorIndex + index) % AccountCount].Id;
                if (await db.Set<CommunityLike>().FindAsync(post.Id, userId) != null)
                    continue;
                db.Add(new CommunityLike { PostId = post.Id, UserId = userId, CreatedAt = post.CreatedAt.AddMinutes(5 + index) });
                likesAdded++;
            }
        }
        foreach (var account in accounts)
        {
            var user = (await users.FindByIdAsync(account.Id))!;
            if (!(await users.GetClaimsAsync(user)).Any(c => c.Type == Marker && c.Value == "v2"))
                Ensure(await users.AddClaimAsync(user, new Claim(Marker, "v2")));
        }
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return new DemoSeedResult(accountsAdded, postsAdded, commentsAdded, likesAdded);
    }

    static CommunityPost Post(string type, int index, ModelRelease? release, AccountUser[] accounts)
    {
        var key = $"{type}:{release?.Id ?? "general"}:{index}";
        var post = DemoContent.Post(type, index, release);
        post.Id = Id(key);
        post.Type = type;
        post.AuthorId = accounts[(Number(release?.Id ?? type) + (uint)index) % AccountCount].Id;
        post.ModelId = release?.Id;
        post.ModelName = release?.Name;
        post.Solved = type == "question" && index >= 8;
        post.CreatedAt = Epoch.AddMinutes(-60 - Number(key) % (6 * 24 * 60));
        return post;
    }

    static string Id(string value) => "demo-v1-" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)))[..32].ToLowerInvariant();
    static uint Number(string value) => BinaryPrimitives.ReadUInt32BigEndian(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    static void Ensure(IdentityResult result)
    {
        if (!result.Succeeded)
            throw new InvalidOperationException(string.Join(" ", result.Errors.Select(e => e.Description)));
    }
}
