using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace ModelAtlas.Api;

public sealed class AccountUser : IdentityUser
{
    public bool IsBanned { get; set; }
    public byte[]? Avatar { get; set; }
    public string? PendingEmail { get; set; }
}

public sealed class CommunityDb(DbContextOptions<CommunityDb> options) : IdentityDbContext<AccountUser>(options)
{
    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.Entity<AccountUser>().HasIndex(x => x.NormalizedEmail).IsUnique();
        CommunitySchema.Configure(builder);
    }
}
