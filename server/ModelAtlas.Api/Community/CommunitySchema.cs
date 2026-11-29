using Microsoft.EntityFrameworkCore;
namespace ModelAtlas.Api;

public sealed class CommunityPost
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string? AuthorId { get; set; }
    public string Type { get; set; } = "discussion";
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public string? ModelId { get; set; }
    public string? ModelName { get; set; }
    public int? Overall { get; set; }
    public double? AnswerQuality { get; set; }
    public double? InstructionFollowing { get; set; }
    public double? Speed { get; set; }
    public double? ResourceEfficiency { get; set; }
    public string? Variant { get; set; }
    public string? Usage { get; set; }
    public string? Hardware { get; set; }
    public string? Runtime { get; set; }
    public string? AccessMode { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? EditedAt { get; set; }
    public bool Solved { get; set; }
    public bool Hidden { get; set; }
    public bool Deleted { get; set; }
}
public sealed class CommunityComment
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string PostId { get; set; } = "";
    public string? ParentId { get; set; }
    public string? AuthorId { get; set; }
    public string Body { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? EditedAt { get; set; }
    public bool Deleted { get; set; }
    public bool Hidden { get; set; }
}
public sealed class CommunityLike
{
    public string PostId { get; set; } = "";
    public string UserId { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public sealed class CommunityNotification
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string UserId { get; set; } = "";
    public string PostId { get; set; } = "";
    public string? CommentId { get; set; }
    public string Kind { get; set; } = "comment";
    public string EventKey { get; set; } = "";
    public string Text { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool Read { get; set; }
}
public sealed class CommunityReport
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N");
    public string UserId { get; set; } = "";
    public string PostId { get; set; } = "";
    public string? CommentId { get; set; }
    public string Reason { get; set; } = "";
    public string? Action { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
public static class CommunitySchema
{
    public static void Configure(ModelBuilder b)
    {
        b.Entity<CommunityPost>().HasKey(x => x.Id);
        b.Entity<CommunityPost>().HasIndex(x => new { x.AuthorId, x.ModelId }).IsUnique()
            .HasFilter("\"Type\" = 'review' AND \"Deleted\" = 0 AND \"Hidden\" = 0");
        b.Entity<CommunityPost>().HasIndex(x => new { x.Hidden, x.Deleted, x.CreatedAt });
        b.Entity<CommunityPost>().HasOne<AccountUser>().WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.SetNull);
        b.Entity<CommunityComment>().HasKey(x => x.Id);
        b.Entity<CommunityComment>().HasOne<CommunityPost>().WithMany().HasForeignKey(x => x.PostId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<CommunityComment>().HasOne<CommunityComment>().WithMany().HasForeignKey(x => x.ParentId).OnDelete(DeleteBehavior.Restrict);
        b.Entity<CommunityComment>().HasOne<AccountUser>().WithMany().HasForeignKey(x => x.AuthorId).OnDelete(DeleteBehavior.SetNull);
        b.Entity<CommunityLike>().HasKey(x => new { x.PostId, x.UserId });
        b.Entity<CommunityLike>().HasOne<CommunityPost>().WithMany().HasForeignKey(x => x.PostId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<CommunityLike>().HasOne<AccountUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<CommunityNotification>().HasKey(x => x.Id);
        b.Entity<CommunityNotification>().HasIndex(x => new { x.UserId, x.PostId, x.Kind, x.EventKey }).IsUnique();
        b.Entity<CommunityNotification>().HasOne<AccountUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<CommunityNotification>().HasOne<CommunityPost>().WithMany().HasForeignKey(x => x.PostId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<CommunityReport>().HasKey(x => x.Id);
        b.Entity<CommunityReport>().HasOne<AccountUser>().WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        b.Entity<CommunityReport>().HasOne<CommunityPost>().WithMany().HasForeignKey(x => x.PostId).OnDelete(DeleteBehavior.Cascade);
    }
    public static async Task DeleteAccountAsync(CommunityDb db, string userId)
    {
        await db.Set<CommunityNotification>().Where(x => x.Kind == "like" && x.EventKey == userId).ExecuteDeleteAsync();
        await db.Set<CommunityPost>().Where(x => x.AuthorId == userId).ExecuteUpdateAsync(s => s.SetProperty(x => x.AuthorId, (string?)null));
        await db.Set<CommunityComment>().Where(x => x.AuthorId == userId).ExecuteUpdateAsync(s => s.SetProperty(x => x.AuthorId, (string?)null));
    }
}
