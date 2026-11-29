using System.Security.Claims;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
namespace ModelAtlas.Api;

public sealed record CommunityPostInput(string Type, string Title, string Body, string? ModelId,
    int? Overall, double? AnswerQuality, double? InstructionFollowing, double? Speed, double? ResourceEfficiency,
    string? Variant, string? Usage, string? Hardware, string? Runtime, string? AccessMode);
public sealed record CommunityCommentInput(string Body, string? ParentId);
public sealed record CommunitySolvedInput(bool Solved);
public sealed record CommunityReportInput(string PostId, string? CommentId, string Reason);
public sealed record CommunityModerationInput(string Action);

public static class CommunityEndpoints
{
    static string? UserId(HttpContext h) => h.User.FindFirstValue(ClaimTypes.NameIdentifier);
    static IResult Error(string message, int code = 400) => Results.Json(new { message }, statusCode: code);
    static DateTime Utc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc);
    static DateTime? Utc(DateTime? value) => value.HasValue ? Utc(value.Value) : null;
    static IQueryable<CommunityPost> Visible(CommunityDb db) => db.Set<CommunityPost>().Where(p => !p.Hidden && !p.Deleted);
    internal static string[]? ResolveModelIds(IEnumerable<ModelRelease> releases, string[] modelIds, string[] families, string? modelId)
    {
        if (modelIds.Length > 0)
            return modelIds.Distinct(StringComparer.Ordinal).ToArray();
        if (!string.IsNullOrEmpty(modelId))
            return [modelId];
        return families.Length == 0 ? null : releases.Where(r => families.Contains(r.Family, StringComparer.OrdinalIgnoreCase)).Select(r => r.Id).ToArray();
    }

    static string[] QueryValues(HttpContext context, string key) => context.Request.Query[key]
        .SelectMany(value => (value ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)).ToArray();

    internal static IQueryable<CommunityPost> FeedQuery(CommunityDb db, string? q, string? type, string? modelId, string? sort, string? mine, string[]? modelIds = null)
    {
        var query = Visible(db).AsNoTracking();
        if (!string.IsNullOrWhiteSpace(q))
        {
            var search = q.Trim().ToLowerInvariant();
            query = query.Where(p => p.Title.ToLower().Contains(search) || p.Body.ToLower().Contains(search));
        }
        if (!string.IsNullOrEmpty(type))
            query = query.Where(p => p.Type == type);
        if (modelIds != null)
            query = query.Where(p => modelIds.Contains(p.ModelId!));
        else if (!string.IsNullOrEmpty(modelId))
            query = query.Where(p => p.ModelId == modelId);
        if (sort == "unanswered")
            query = query.Where(p => p.Type == "question" && !db.Set<CommunityComment>().Any(c => c.PostId == p.Id && !c.Deleted && !c.Hidden));
        if (mine != null)
            query = query.Where(p => p.AuthorId == mine);
        return query;
    }
    public static (double? Average, int Count) Rating(IEnumerable<int?> values)
    {
        var rated = values.Where(x => x.HasValue).Select(x => x!.Value).ToArray();
        return (rated.Length == 0 ? null : rated.Average(), rated.Length);
    }
    public static bool ValidRatings(CommunityPostInput p) => (p.Overall is null or >= 1 and <= 10) &&
        new[] { p.AnswerQuality, p.InstructionFollowing, p.Speed, p.ResourceEfficiency }
            .All(x => x is null || x >= 1 && x <= 10 && x * 2 == Math.Truncate(x.Value * 2));
    public static void MapCommunity(this WebApplication app)
    {
        var g = app.MapGroup("/api/community").RequireRateLimiting("community");
        g.AddEndpointFilter(async (context, next) =>
        {
            context.HttpContext.Response.Headers.CacheControl = "no-store";
            return await next(context);
        });
        g.MapGet("/posts", Feed);
        g.MapGet("/posts/{id}", Thread);
        g.MapPost("/posts", (CommunityPostInput input, HttpContext h, CommunityDb db, CatalogService catalog) => SavePost(null, input, h, db, catalog));
        g.MapPut("/posts/{id}", (string id, CommunityPostInput input, HttpContext h, CommunityDb db, CatalogService catalog) => SavePost(id, input, h, db, catalog));
        g.MapDelete("/posts/{id}", DeletePost);
        g.MapPut("/posts/{id}/like", (string id, HttpContext h, CommunityDb db) => Like(id, true, h, db));
        g.MapDelete("/posts/{id}/like", (string id, HttpContext h, CommunityDb db) => Like(id, false, h, db));
        g.MapPut("/posts/{id}/solved", Solved);
        g.MapPost("/posts/{id}/comments", AddComment);
        g.MapPut("/comments/{id}", EditComment);
        g.MapDelete("/comments/{id}", DeleteComment);
        g.MapGet("/models/{id}/ratings", Ratings);
        g.MapGet("/notifications", Notifications).RequireAuthorization();
        g.MapPut("/notifications/{id}/read", ReadNotification);
        g.MapPut("/notifications/read-all", ReadAll);
        g.MapPost("/reports", Report);
        g.MapGet("/reports", Reports).RequireAuthorization();
        g.MapPut("/reports/{id}", Moderate);
    }
    static async Task<AccountUser?> Writer(HttpContext h, CommunityDb db) => UserId(h) is { } id ? await db.Users.SingleOrDefaultAsync(x => x.Id == id && !x.IsBanned && x.EmailConfirmed) : null;
    static async Task<object> Author(string? id, CommunityDb db, IConfiguration config)
    {
        var user = id is null ? null : await db.Users.AsNoTracking().Where(x => x.Id == id).Select(x => new { x.Id, x.UserName, x.Email, x.EmailConfirmed, x.ConcurrencyStamp, HasAvatar = x.Avatar != null }).SingleOrDefaultAsync();
        return user is null ? new
        {
            id = (string?)null,
            username = "Deleted account",
            avatarUrl = (string?)null,
            isModerator = false
        }
            : new
            {
                id = (string?)user.Id,
                username = user.UserName ?? "Deleted account",
                avatarUrl = Accounts.AvatarUrl(user.Id, user.ConcurrencyStamp, user.HasAvatar),
                isModerator = user.EmailConfirmed && (config.GetSection("Accounts:ModeratorEmails").Get<string[]>() ?? []).Contains(user.Email, StringComparer.OrdinalIgnoreCase)
            };
    }
    static async Task<object> PostDto(CommunityPost p, HttpContext h, CommunityDb db, CatalogService catalog)
    {
        var uid = UserId(h);
        return new
        {
            p.Id,
            p.Type,
            p.Title,
            p.Body,
            p.ModelId,
            p.ModelName,
            modelAvailable = p.ModelId != null && catalog.Snapshot.Releases.Any(x => x.Id == p.ModelId),
            p.Overall,
            p.AnswerQuality,
            p.InstructionFollowing,
            p.Speed,
            p.ResourceEfficiency,
            p.Variant,
            p.Usage,
            p.Hardware,
            p.Runtime,
            p.AccessMode,
            createdAt = Utc(p.CreatedAt),
            editedAt = Utc(p.EditedAt),
            p.Solved,
            author = await Author(p.AuthorId, db, h.RequestServices.GetRequiredService<IConfiguration>()),
            liked = uid != null && await db.Set<CommunityLike>().AnyAsync(x => x.PostId == p.Id && x.UserId == uid),
            likeCount = await db.Set<CommunityLike>().CountAsync(x => x.PostId == p.Id),
            commentCount = await db.Set<CommunityComment>().CountAsync(x => x.PostId == p.Id && !x.Deleted && !x.Hidden)
        };
    }
    internal static async Task<object> CommentDto(CommunityComment c, HttpContext h, CommunityDb db)
    {
        var deleted = c.Deleted || c.Hidden;
        return new
        {
            c.Id,
            c.ParentId,
            author = deleted
                ? new
                {
                    id = (string?)null,
                    username = "Deleted comment",
                    avatarUrl = (string?)null,
                    isModerator = false
                }
                : await Author(c.AuthorId, db, h.RequestServices.GetRequiredService<IConfiguration>()),
            body = deleted ? "" : c.Body,
            createdAt = deleted ? (DateTime?)null : Utc(c.CreatedAt),
            editedAt = deleted ? null : Utc(c.EditedAt),
            deleted
        };
    }

    internal static async Task<List<CommunityComment>> ThreadComments(CommunityDb db, string postId)
    {
        var comments = await db.Set<CommunityComment>().AsNoTracking()
            .Where(c => c.PostId == postId && (!c.Deleted && !c.Hidden || c.ParentId == null &&
                db.Set<CommunityComment>().Any(reply => reply.PostId == postId && reply.ParentId == c.Id && !reply.Deleted && !reply.Hidden)))
            .OrderBy(c => c.CreatedAt).ThenBy(c => c.Id).ToListAsync();
        var replies = comments.Where(c => c.ParentId != null).ToLookup(c => c.ParentId);
        return comments.Where(c => c.ParentId == null)
            .SelectMany(parent => new[] { parent }.Concat(replies[parent.Id])).ToList();
    }
    static async Task<IResult> Feed(HttpContext h, CommunityDb db, CatalogService catalog, string? q, string? type, string? modelId, string? sort, bool? mine, int? offset, int? limit)
    {
        if (q?.Length > 200)
            return Error("Search is limited to 200 characters.");
        if (mine == true && UserId(h) == null)
            return Error("Sign in first.", 401);
        var requestedIds = QueryValues(h, "modelIds");
        var requestedFamilies = QueryValues(h, "families");
        if (requestedIds.Length > 100 || requestedFamilies.Length > 100 || requestedIds.Concat(requestedFamilies).Any(x => x.Length > 200))
            return Error("Select at most 100 models or families with identifiers up to 200 characters.");
        var modelIds = ResolveModelIds(catalog.Snapshot.Releases, requestedIds, requestedFamilies, modelId);
        var query = FeedQuery(db, q, type, null, sort, mine == true ? UserId(h) : null, modelIds);
        var now = DateTime.UtcNow;
        var take = Math.Clamp(limit ?? 20, 1, 50);
        var skip = Math.Max(offset ?? 0, 0);
        List<CommunityPost> rows;
        if (sort == "trending")
        {
            rows = await CommunityRanking.Query(db, now, q, type, null, mine == true ? UserId(h) : null, skip, take + 1, modelIds);
        }
        else
        {
            var ordered = sort == "highest" ? query.OrderByDescending(p => p.Overall) : sort == "lowest" ? query.OrderBy(p => p.Overall) : query.OrderByDescending(p => p.CreatedAt);
            rows = await ordered.ThenBy(p => p.Id).Skip(skip).Take(take + 1).ToListAsync();
        }
        var items = new List<object>();
        foreach (var p in rows.Take(take))
            items.Add(await PostDto(p, h, db, catalog));
        return Results.Ok(new
        {
            items,
            hasMore = rows.Count > take
        });
    }
    static async Task<IResult> Thread(string id, HttpContext h, CommunityDb db, CatalogService catalog)
    {
        var p = await Visible(db).SingleOrDefaultAsync(p => p.Id == id);
        if (p is null)
            return Error("Post not found.", 404);
        var comments = new List<object>();
        foreach (var c in await ThreadComments(db, id))
            comments.Add(await CommentDto(c, h, db));
        return Results.Ok(new
        {
            post = await PostDto(p, h, db, catalog),
            comments
        });
    }
    static async Task<IResult> SavePost(string? id, CommunityPostInput input, HttpContext h, CommunityDb db, CatalogService catalog)
    {
        var user = await Writer(h, db);
        if (user is null)
            return Error("A verified account is required.", 401);
        if (input.Type is not ("question" or "discussion" or "review") || string.IsNullOrWhiteSpace(input.Title) || input.Title.Length > 200 || string.IsNullOrWhiteSpace(input.Body) || input.Body.Length > 20000 || !ValidRatings(input) || new[] { input.Variant, input.Usage, input.Hardware, input.Runtime, input.AccessMode }.Any(x => x?.Length > 500))
            return Error("Check the post fields; overall must be 1–10 and detailed ratings must use steps of 0.5 from 1–10.");
        var model = catalog.Snapshot.Releases.FirstOrDefault(x => x.Id == input.ModelId);
        var p = id is null ? new CommunityPost { AuthorId = user.Id } : await Visible(db).SingleOrDefaultAsync(x => x.Id == id);
        if (p is null)
            return Error("Post not found.", 404);
        if (p.AuthorId != user.Id)
            return Error("Only the author can edit this post.", 403);
        if (id != null && (p.Type != input.Type || p.ModelId != input.ModelId))
            return Error("Post type and model cannot change.");
        if (input.ModelId != null && model is null && id is null)
            return Error("Model not found.");
        if (input.Type == "review" && (input.ModelId is null || input.Overall is null))
            return Error("Reviews need a model and overall rating.");
        p.Type = input.Type;
        p.Title = input.Title.Trim();
        p.Body = input.Body.Trim();
        p.ModelId = input.ModelId;
        p.ModelName ??= model?.Name;
        p.Overall = input.Type == "review" ? input.Overall : null;
        p.AnswerQuality = input.Type == "review" ? input.AnswerQuality : null;
        p.InstructionFollowing = input.Type == "review" ? input.InstructionFollowing : null;
        p.Speed = input.Type == "review" ? input.Speed : null;
        p.ResourceEfficiency = input.Type == "review" ? input.ResourceEfficiency : null;
        p.Variant = input.Variant;
        p.Usage = input.Usage;
        p.Hardware = input.Hardware;
        p.Runtime = input.Runtime;
        p.AccessMode = input.AccessMode;
        if (id is null)
            db.Add(p);
        else
            p.EditedAt = DateTime.UtcNow;
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException e) when (e.InnerException is SqliteException { SqliteExtendedErrorCode: 2067 })
        {
            return Error("You already have an active review for this model.", 409);
        }
        return Results.Ok(await PostDto(p, h, db, catalog));
    }
    static async Task<IResult> DeletePost(string id, HttpContext h, CommunityDb db)
    {
        var u = await Writer(h, db);
        if (u is null)
            return Error("Sign in first.", 401);
        var p = await Visible(db).SingleOrDefaultAsync(x => x.Id == id);
        if (p is null)
            return Error("Post not found.", 404);
        if (p.AuthorId != u.Id)
            return Error("Only the author can delete this post.", 403);
        p.Deleted = true;
        p.Body = "";
        p.Title = "Deleted post";
        db.RemoveRange(await db.Set<CommunityNotification>().Where(x => x.PostId == id).ToListAsync());
        await db.SaveChangesAsync();
        return Results.NoContent();
    }
    internal static async Task Notify(CommunityDb db, string? recipient, string actor, string postId, string kind, string text, string? commentId = null)
    {
        if (recipient is null || recipient == actor)
            return;
        var key = kind == "like" ? actor : commentId!;
        if (!await db.Set<CommunityNotification>().AnyAsync(x => x.UserId == recipient && x.PostId == postId && x.Kind == kind && x.EventKey == key))
            db.Add(new CommunityNotification { UserId = recipient, PostId = postId, Kind = kind, EventKey = key, Text = text, CommentId = commentId });
    }
    static async Task<IResult> Like(string id, bool value, HttpContext h, CommunityDb db)
    {
        var u = await Writer(h, db);
        if (u is null)
            return Error("Sign in first.", 401);
        await using var tx = await db.Database.BeginTransactionAsync();
        var p = await Visible(db).SingleOrDefaultAsync(x => x.Id == id);
        if (p is null)
            return Error("Post not found.", 404);
        var like = await db.Set<CommunityLike>().FindAsync(id, u.Id);
        if (value && like is null)
        {
            db.Add(new CommunityLike { PostId = id, UserId = u.Id });
            await Notify(db, p.AuthorId, u.Id, id, "like", "Your post received likes.");
        }
        if (!value && like != null)
            db.Remove(like);
        try
        {
            await db.SaveChangesAsync();
            await tx.CommitAsync();
        }
        catch (DbUpdateException e) when (e.InnerException is SqliteException { SqliteExtendedErrorCode: 1555 or 2067 })
        {
            await tx.RollbackAsync();
            return Results.NoContent();
        }
        return Results.NoContent();
    }
    static async Task<IResult> Solved(string id, CommunitySolvedInput input, HttpContext h, CommunityDb db)
    {
        var u = await Writer(h, db);
        if (u is null)
            return Error("Sign in first.", 401);
        var p = await Visible(db).SingleOrDefaultAsync(x => x.Id == id);
        if (p is null)
            return Error("Post not found.", 404);
        if (p.AuthorId != u.Id)
            return Error("Only the author can mark a solution.", 403);
        if (p.Type != "question")
            return Error("Only questions have a solved status.");
        p.Solved = input.Solved;
        await db.SaveChangesAsync();
        return Results.NoContent();
    }
    static async Task<IResult> AddComment(string id, CommunityCommentInput input, HttpContext h, CommunityDb db)
    {
        var u = await Writer(h, db);
        if (u is null)
            return Error("Sign in first.", 401);
        if (string.IsNullOrWhiteSpace(input.Body) || input.Body.Length > 10000)
            return Error("Comments need 1–10000 characters.");
        await using var tx = await db.Database.BeginTransactionAsync();
        var p = await Visible(db).SingleOrDefaultAsync(x => x.Id == id);
        if (p is null)
            return Error("Post not found.", 404);
        CommunityComment? parent = null;
        if (input.ParentId != null)
        {
            parent = await db.Set<CommunityComment>().SingleOrDefaultAsync(x => x.Id == input.ParentId && x.PostId == id && x.ParentId == null && !x.Hidden && !x.Deleted);
            if (parent is null)
                return Error("Reply to an active top-level comment.");
        }
        var c = new CommunityComment { PostId = id, ParentId = input.ParentId, AuthorId = u.Id, Body = input.Body.Trim() };
        db.Add(c);
        await Notify(db, p.AuthorId, u.Id, id, "comment", "New comments on your post.", c.Id);
        if (parent?.AuthorId != p.AuthorId)
            await Notify(db, parent?.AuthorId, u.Id, id, "reply", "New replies to your comments.", c.Id);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.Ok(await CommentDto(c, h, db));
    }
    static async Task<IResult> EditComment(string id, CommunityCommentInput input, HttpContext h, CommunityDb db)
    {
        var u = await Writer(h, db);
        if (u is null)
            return Error("Sign in first.", 401);
        var c = await db.Set<CommunityComment>().SingleOrDefaultAsync(x => x.Id == id && !x.Deleted && !x.Hidden && db.Set<CommunityPost>().Any(p => p.Id == x.PostId && !p.Deleted && !p.Hidden));
        if (c is null)
            return Error("Comment not found.", 404);
        if (c.AuthorId != u.Id)
            return Error("Only the author can edit this comment.", 403);
        if (string.IsNullOrWhiteSpace(input.Body) || input.Body.Length > 10000)
            return Error("Comments need 1–10000 characters.");
        c.Body = input.Body.Trim();
        c.EditedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Results.Ok(await CommentDto(c, h, db));
    }
    static async Task<IResult> DeleteComment(string id, HttpContext h, CommunityDb db)
    {
        var u = await Writer(h, db);
        if (u is null)
            return Error("Sign in first.", 401);
        var c = await db.Set<CommunityComment>().SingleOrDefaultAsync(x => x.Id == id && !x.Deleted);
        if (c is null)
            return Error("Comment not found.", 404);
        if (c.AuthorId != u.Id)
            return Error("Only the author can delete this comment.", 403);
        c.Deleted = true;
        c.Body = "";
        c.EditedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return Results.NoContent();
    }
    static async Task<IResult> Ratings(string id, HttpContext h, CommunityDb db)
    {
        var query = Visible(db).Where(x => x.ModelId == id && x.Type == "review");
        var totals = await query.GroupBy(x => 1).Select(g => new
        {
            OverallAverage = g.Average(x => (double?)x.Overall),
            OverallCount = g.Count(x => x.Overall != null),
            AnswerAverage = g.Average(x => (double?)x.AnswerQuality),
            AnswerCount = g.Count(x => x.AnswerQuality != null),
            FollowingAverage = g.Average(x => (double?)x.InstructionFollowing),
            FollowingCount = g.Count(x => x.InstructionFollowing != null),
            SpeedAverage = g.Average(x => (double?)x.Speed),
            SpeedCount = g.Count(x => x.Speed != null),
            ResourceAverage = g.Average(x => (double?)x.ResourceEfficiency),
            ResourceCount = g.Count(x => x.ResourceEfficiency != null)
        }).SingleOrDefaultAsync();
        var buckets = await query.GroupBy(x => x.Overall).Select(g => new { rating = g.Key, count = g.Count() }).ToListAsync();
        var myReviewId = UserId(h) is { } uid ? await query.Where(x => x.AuthorId == uid).Select(x => x.Id).FirstOrDefaultAsync() : null;
        return Results.Ok(new
        {
            overall = new
            {
                average = totals?.OverallAverage,
                count = totals?.OverallCount ?? 0
            },
            answerQuality = new
            {
                average = totals?.AnswerAverage,
                count = totals?.AnswerCount ?? 0
            },
            instructionFollowing = new
            {
                average = totals?.FollowingAverage,
                count = totals?.FollowingCount ?? 0
            },
            speed = new
            {
                average = totals?.SpeedAverage,
                count = totals?.SpeedCount ?? 0
            },
            resourceEfficiency = new
            {
                average = totals?.ResourceAverage,
                count = totals?.ResourceCount ?? 0
            },
            distribution = Enumerable.Range(1, 10).Select(n => buckets.FirstOrDefault(x => x.rating == n)?.count ?? 0),
            myReviewId
        });
    }
    static async Task<IResult> Notifications(HttpContext h, CommunityDb db, bool? unread, int? offset, int? limit)
    {
        var query = db.Set<CommunityNotification>().Where(x => x.UserId == UserId(h) && db.Set<CommunityPost>().Any(p => p.Id == x.PostId && !p.Hidden && !p.Deleted)
            && (x.CommentId == null || db.Set<CommunityComment>().Any(c => c.Id == x.CommentId && !c.Deleted && !c.Hidden)));
        var unreadCount = await query.Where(x => !x.Read).Select(x => new { x.PostId, Key = x.Kind == "like" ? "like" : x.Id }).Distinct().CountAsync();
        query = query.Where(x => x.Kind != "like" || !db.Set<CommunityNotification>().Any(n => n.UserId == x.UserId && n.PostId == x.PostId && n.Kind == "like" && (n.CreatedAt > x.CreatedAt || n.CreatedAt == x.CreatedAt && string.Compare(n.Id, x.Id) > 0)));
        if (unread == true)
            query = query.Where(x => !x.Read);
        var take = Math.Clamp(limit ?? 20, 1, 50);
        var rows = await query.OrderByDescending(x => x.CreatedAt).ThenBy(x => x.Id).Skip(Math.Max(offset ?? 0, 0)).Take(take + 1).Select(x => new { x.Id, x.PostId, x.CommentId, x.Text, x.CreatedAt, x.Read }).ToListAsync();
        return Results.Ok(new
        {
            items = rows.Take(take).Select(x => new { x.Id, x.PostId, x.CommentId, x.Text, createdAt = Utc(x.CreatedAt), x.Read }),
            hasMore = rows.Count > take,
            unreadCount
        });
    }
    static async Task<IResult> ReadNotification(string id, HttpContext h, CommunityDb db)
    {
        if (await Writer(h, db) is null)
            return Error("Sign in first.", 401);
        var n = await db.Set<CommunityNotification>().SingleOrDefaultAsync(x => x.Id == id && x.UserId == UserId(h));
        if (n is null)
            return Error("Notification not found.", 404);
        if (n.Kind == "like")
            await db.Set<CommunityNotification>().Where(x => x.UserId == n.UserId && x.PostId == n.PostId && x.Kind == "like").ExecuteUpdateAsync(s => s.SetProperty(x => x.Read, true));
        else
        {
            n.Read = true;
            await db.SaveChangesAsync();
        }
        return Results.NoContent();
    }
    static async Task<IResult> ReadAll(HttpContext h, CommunityDb db)
    {
        if (await Writer(h, db) is null)
            return Error("Sign in first.", 401);
        await db.Set<CommunityNotification>().Where(x => x.UserId == UserId(h)).ExecuteUpdateAsync(s => s.SetProperty(x => x.Read, true));
        return Results.NoContent();
    }
    static async Task<IResult> Report(CommunityReportInput input, HttpContext h, CommunityDb db)
    {
        var u = await Writer(h, db);
        if (u is null)
            return Error("Sign in first.", 401);
        if (string.IsNullOrWhiteSpace(input.Reason) || input.Reason.Length > 2000)
            return Error("A reason of at most 2000 characters is required.");
        if (!await Visible(db).AnyAsync(x => x.Id == input.PostId) || input.CommentId != null && !await db.Set<CommunityComment>().AnyAsync(x => x.Id == input.CommentId && x.PostId == input.PostId && !x.Deleted && !x.Hidden))
            return Error("Content not found.", 404);
        if (!await db.Set<CommunityReport>().AnyAsync(x => x.UserId == u.Id && x.PostId == input.PostId && x.CommentId == input.CommentId && x.Action == null))
        {
            db.Add(new CommunityReport { UserId = u.Id, PostId = input.PostId, CommentId = input.CommentId, Reason = input.Reason.Trim() });
            await db.SaveChangesAsync();
        }
        return Results.NoContent();
    }
    static async Task<bool> Moderator(HttpContext h, CommunityDb db) => await Writer(h, db) is { } u && Accounts.IsModerator(u, h.RequestServices.GetRequiredService<IConfiguration>());
    static async Task<IResult> Reports(HttpContext h, CommunityDb db, int? offset, int? limit)
    {
        if (!await Moderator(h, db))
            return Error("Moderator access required.", 403);
        var take = Math.Clamp(limit ?? 20, 1, 50);
        var rows = await db.Set<CommunityReport>().Where(x => x.Action == null).OrderBy(x => x.CreatedAt).ThenBy(x => x.Id).Skip(Math.Max(offset ?? 0, 0)).Take(take + 1).ToListAsync();
        foreach (var report in rows)
            report.CreatedAt = Utc(report.CreatedAt);
        return Results.Ok(new
        {
            items = rows.Take(take),
            hasMore = rows.Count > take
        });
    }
    static async Task<IResult> Moderate(string id, CommunityModerationInput input, HttpContext h, CommunityDb db)
    {
        if (!await Moderator(h, db))
            return Error("Moderator access required.", 403);
        if (input.Action is not ("hide" or "ban" or "dismiss"))
            return Error("Unknown moderation action.");
        await using var tx = await db.Database.BeginTransactionAsync();
        var r = await db.Set<CommunityReport>().FindAsync(id);
        if (r is null)
            return Error("Report not found.", 404);
        if (r.Action is not null)
            return Error("This report has already been resolved.", 409);
        var p = await db.Set<CommunityPost>().FindAsync(r.PostId);
        var c = r.CommentId is null ? null : await db.Set<CommunityComment>().FindAsync(r.CommentId);
        if (input.Action != "dismiss")
        {
            if (r.CommentId is not null && c is null)
                return Error("The reported comment is unavailable.", 404);
            var authorId = r.CommentId is null ? p?.AuthorId : c?.AuthorId;
            if (input.Action == "ban" && authorId is null)
                return Error("The reported author no longer has an account.", 409);
            if (input.Action == "ban" && authorId != null)
            {
                var author = await db.Users.FindAsync(authorId);
                if (author != null)
                {
                    if (Accounts.IsModerator(author, h.RequestServices.GetRequiredService<IConfiguration>()))
                        return Error("Moderator accounts cannot be banned here.", 403);
                    author.IsBanned = true;
                    author.SecurityStamp = Guid.NewGuid().ToString();
                }
            }
            if (c != null)
            {
                c.Hidden = true;
                c.Body = "";
            }
            else if (p != null)
                p.Hidden = true;
        }
        r.Action = input.Action;
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return Results.NoContent();
    }
}

