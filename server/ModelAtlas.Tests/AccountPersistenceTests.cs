using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.Identity;
using ModelAtlas.Api;
using SkiaSharp;
using Xunit;

namespace ModelAtlas.Tests;

public class AccountPersistenceTests
{
    [Fact]
    public async Task MigrationPersistsAccountsAndDeletionAnonymizesContributions()
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var options = new DbContextOptionsBuilder<CommunityDb>().UseSqlite(connection).Options;
        await using (var db = new CommunityDb(options))
        {
            await db.Database.MigrateAsync();
            db.Users.Add(new AccountUser { Id = "author", UserName = "Author", Email = "private@example.test", NormalizedEmail = "PRIVATE@EXAMPLE.TEST", Avatar = [1, 2] });
            db.Add(new CommunityPost { Id = "post", AuthorId = "author", Title = "Keep the thread", Body = "Public contribution" });
            db.Add(new CommunityComment { Id = "comment", PostId = "post", AuthorId = "author", Body = "Public answer" });
            db.Add(new CommunityLike { PostId = "post", UserId = "author" });
            db.Add(new CommunityNotification { UserId = "author", PostId = "post", EventKey = "comment" });
            await db.SaveChangesAsync();
        }
        await using (var db = new CommunityDb(options))
        {
            var user = await db.Users.SingleAsync();
            Assert.Equal("private@example.test", user.Email);
            Assert.Equal(new byte[] { 1, 2 }, user.Avatar);
            await using var transaction = await db.Database.BeginTransactionAsync();
            await CommunitySchema.DeleteAccountAsync(db, user.Id);
            db.Remove(user);
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        await using (var db = new CommunityDb(options))
        {
            Assert.Empty(await db.Users.ToListAsync());
            Assert.Null((await db.Set<CommunityPost>().SingleAsync()).AuthorId);
            Assert.Null((await db.Set<CommunityComment>().SingleAsync()).AuthorId);
            Assert.Empty(await db.Set<CommunityLike>().ToListAsync());
            Assert.Empty(await db.Set<CommunityNotification>().ToListAsync());
        }
    }

    [Fact]
    public void ModeratorNeedsConfirmedServerConfiguredEmail()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Accounts:ModeratorEmails:0"] = "mod@example.test" }).Build();
        var user = new AccountUser { Email = "MOD@example.test", EmailConfirmed = false };
        Assert.False(Accounts.IsModerator(user, config));
        user.EmailConfirmed = true;
        Assert.True(Accounts.IsModerator(user, config));
        user.Email = "visitor@example.test";
        Assert.False(Accounts.IsModerator(user, config));
    }

    [Fact]
    public void AvatarDecodesReencodesAndBoundsDimensions()
    {
        Assert.Throws<ArgumentException>(() => Accounts.DecodeAvatar("<svg onload='alert(1)'/>"u8.ToArray()));
        Assert.Throws<ArgumentException>(() => Accounts.DecodeAvatar(new byte[2_000_001]));
        using var bitmap = new SKBitmap(512, 256);
        using var image = SKImage.FromBitmap(bitmap);
        using var encoded = image.Encode(SKEncodedImageFormat.Png, 100);
        var bytes = Accounts.DecodeAvatar(encoded.ToArray());
        using var result = SKBitmap.Decode(bytes);
        Assert.Equal(256, result.Width);
        Assert.Equal(128, result.Height);
        using var wide = new SKBitmap(4097, 1);
        using var wideImage = SKImage.FromBitmap(wide);
        using var wideData = wideImage.Encode(SKEncodedImageFormat.Png, 100);
        Assert.Throws<ArgumentException>(() => Accounts.DecodeAvatar(wideData.ToArray()));
    }

    [Fact]
    public async Task SavingAndRemovingAvatarPersistsWithoutRevokingSession()
    {
        using var connection = new SqliteConnection("Data Source=:memory:");
        await connection.OpenAsync();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDbContext<CommunityDb>(options => options.UseSqlite(connection));
        services.AddIdentityCore<AccountUser>().AddEntityFrameworkStores<CommunityDb>();
        await using var provider = services.BuildServiceProvider();
        string latestUrl;
        string userId;
        await using (var scope = provider.CreateAsyncScope())
        {
            await scope.ServiceProvider.GetRequiredService<CommunityDb>().Database.MigrateAsync();
            var users = scope.ServiceProvider.GetRequiredService<UserManager<AccountUser>>();
            var user = new AccountUser { UserName = "avatarowner", Email = "avatar@example.test", Avatar = [1, 2] };
            Assert.True((await users.CreateAsync(user)).Succeeded);
            userId = user.Id;
            var originalUrl = Accounts.AvatarUrl(user.Id, user.ConcurrencyStamp, true);
            var securityStamp = user.SecurityStamp;
            user.Avatar = [3, 4];
            Assert.True((await users.UpdateAsync(user)).Succeeded);
            latestUrl = Accounts.AvatarUrl(user.Id, user.ConcurrencyStamp, true)!;
            Assert.NotEqual(originalUrl, latestUrl);
            Assert.Equal(securityStamp, user.SecurityStamp);
        }
        await using (var scope = provider.CreateAsyncScope())
        {
            var user = await scope.ServiceProvider.GetRequiredService<CommunityDb>().Users.SingleAsync(x => x.Id == userId);
            Assert.Equal(new byte[] { 3, 4 }, user.Avatar);
            Assert.Equal(latestUrl, Accounts.AvatarUrl(user.Id, user.ConcurrencyStamp, true));
            var securityStamp = user.SecurityStamp;
            user.Avatar = null;
            Assert.True((await scope.ServiceProvider.GetRequiredService<UserManager<AccountUser>>().UpdateAsync(user)).Succeeded);
            Assert.Equal(securityStamp, user.SecurityStamp);
        }
        await using (var scope = provider.CreateAsyncScope())
        {
            var user = await scope.ServiceProvider.GetRequiredService<CommunityDb>().Users.SingleAsync(x => x.Id == userId);
            Assert.Null(user.Avatar);
            Assert.Null(Accounts.AvatarUrl(user.Id, user.ConcurrencyStamp, user.Avatar is not null));
        }
    }
}
