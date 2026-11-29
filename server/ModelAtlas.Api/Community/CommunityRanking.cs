using Microsoft.EntityFrameworkCore;
using System.Text.Json;
namespace ModelAtlas.Api;

public static class CommunityRanking
{
    public static Task<List<CommunityPost>> Query(CommunityDb db, DateTime now, string? q, string? type,
        string? modelId, string? mine, int offset, int limit, string[]? modelIds = null)
    {
        var cutoff = now.AddDays(-7);
        var search = q?.Trim() ?? ""; var kind = type ?? ""; var model = modelId ?? ""; var author = mine ?? "";
        var selectedModels = modelIds is null ? null : JsonSerializer.Serialize(modelIds);
        return db.Set<CommunityPost>().FromSqlInterpolated($"""
            SELECT p.*,
              (SELECT COALESCE(SUM(4.0 / (1.0 + MAX(0, julianday({now}) - julianday(c.LastAt)))), 0)
               FROM (SELECT MAX(CreatedAt) AS LastAt FROM CommunityComment
                     WHERE PostId = p.Id AND Hidden = 0 AND Deleted = 0 AND AuthorId IS NOT NULL
                     AND AuthorId IS NOT p.AuthorId AND CreatedAt >= {cutoff} GROUP BY AuthorId) c)
              + (SELECT COALESCE(SUM(1.0 / (1.0 + MAX(0, julianday({now}) - julianday(l.CreatedAt)))), 0)
                 FROM CommunityLike l WHERE l.PostId = p.Id AND l.UserId IS NOT p.AuthorId AND l.CreatedAt >= {cutoff}) AS ActivityScore
            FROM CommunityPost p
            WHERE p.Hidden = 0 AND p.Deleted = 0
              AND ({search} = '' OR instr(lower(p.Title), lower({search})) > 0 OR instr(lower(p.Body), lower({search})) > 0)
              AND ({kind} = '' OR p.Type = {kind}) AND ({model} = '' OR p.ModelId = {model})
              AND ({selectedModels} IS NULL OR p.ModelId IN (SELECT value FROM json_each({selectedModels})))
              AND ({author} = '' OR p.AuthorId = {author})
            ORDER BY ActivityScore DESC, p.CreatedAt DESC, p.Id ASC
            LIMIT {limit} OFFSET {offset}
            """).AsNoTracking().ToListAsync();
    }
}
