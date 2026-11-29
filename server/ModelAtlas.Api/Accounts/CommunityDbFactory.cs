using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace ModelAtlas.Api;

public sealed class CommunityDbFactory : IDesignTimeDbContextFactory<CommunityDb>
{
    public CommunityDb CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<CommunityDb>()
        .UseSqlite(Environment.GetEnvironmentVariable("ConnectionStrings__Community") ?? "Data Source=App_Data/community.db").Options);
}
