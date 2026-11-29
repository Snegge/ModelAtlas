using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace ModelAtlas.Api;

public static class AccountHosting
{
    public static void AddAccounts(this WebApplicationBuilder builder)
    {
        var data = Path.Combine(builder.Environment.ContentRootPath, "App_Data");
        builder.Services.AddDbContext<CommunityDb>(options => options.UseSqlite(builder.Configuration.GetConnectionString("Community") ?? $"Data Source={Path.Combine(data, "community.db")}"));
        builder.Services.AddDataProtection().SetApplicationName("ModelAtlas").PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(data, "keys")));
        builder.Services.AddIdentity<AccountUser, IdentityRole>(options =>
        {
            options.User.RequireUniqueEmail = true;
            options.User.AllowedUserNameCharacters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._";
            options.Password.RequiredLength = 12;
            options.SignIn.RequireConfirmedEmail = true;
            options.Lockout.MaxFailedAccessAttempts = 5;
            options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
        }).AddEntityFrameworkStores<CommunityDb>().AddDefaultTokenProviders();
        builder.Services.Configure<DataProtectionTokenProviderOptions>(options => options.TokenLifespan = TimeSpan.FromHours(2));
        builder.Services.ConfigureApplicationCookie(options =>
        {
            options.Cookie.Name = "ModelAtlas.Session";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
            options.ExpireTimeSpan = TimeSpan.FromHours(8);
            options.SlidingExpiration = false;
            options.Events.OnRedirectToLogin = context => { context.Response.StatusCode = 401; return context.Response.WriteAsJsonAsync(new { message = "Sign in to continue." }); };
            options.Events.OnRedirectToAccessDenied = context => { context.Response.StatusCode = 403; return context.Response.WriteAsJsonAsync(new { message = "Access denied." }); };
            options.Events.OnValidatePrincipal = async context =>
            {
                if (!context.Request.Path.StartsWithSegments("/api/account") && !context.Request.Path.StartsWithSegments("/api/community")) return;
                var signin = context.HttpContext.RequestServices.GetRequiredService<SignInManager<AccountUser>>();
                var user = await signin.ValidateSecurityStampAsync(context.Principal);
                if (user is null || user.IsBanned || !user.EmailConfirmed)
                {
                    context.RejectPrincipal();
                    await context.HttpContext.SignOutAsync(IdentityConstants.ApplicationScheme);
                }
            };
        });
        builder.Services.AddAntiforgery(options =>
        {
            options.HeaderName = "X-CSRF-TOKEN";
            options.Cookie.Name = "ModelAtlas.Csrf";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Strict;
            options.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
        });
        builder.Services.AddAuthorization();
        builder.Services.AddScoped<AccountMail>();
        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = 429;
            options.OnRejected = async (context, token) => await context.HttpContext.Response.WriteAsJsonAsync(new { message = "Too many requests. Try again in a minute." }, token);
            options.AddPolicy("account", context => RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new FixedWindowRateLimiterOptions
            { PermitLimit = builder.Configuration.GetValue("Accounts:RateLimit", 60), Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
            options.AddPolicy("community", context => RateLimitPartition.GetFixedWindowLimiter(context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown", _ => new FixedWindowRateLimiterOptions
            { PermitLimit = 120, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
        });
    }

    public static async Task UseAccountsAsync(this WebApplication app)
    {
        try
        {
            Directory.CreateDirectory(Path.Combine(app.Environment.ContentRootPath, "App_Data"));
            using var scope = app.Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<CommunityDb>().Database.MigrateAsync();
        }
        catch (Exception exception) when (exception is SqliteException or IOException or UnauthorizedAccessException)
        {
            app.Logger.LogError(exception, "Community database unavailable; catalog remains available.");
        }
        app.Use(async (context, next) =>
        {
            var community = context.Request.Path.StartsWithSegments("/api/account") || context.Request.Path.StartsWithSegments("/api/community");
            // The cookie validator skips catalog requests to preserve database independence.
            if (!community) { await next(); return; }
            context.Response.Headers.CacheControl = "no-store";
            var bodyLimit = context.Features.Get<IHttpMaxRequestBodySizeFeature>();
            if (bodyLimit is { IsReadOnly: false }) bodyLimit.MaxRequestBodySize = 3_000_000;
            try
            {
                await next();
            }
            catch (DbUpdateException exception) when (context.Request.Path.StartsWithSegments("/api/account") && exception.InnerException is SqliteException { SqliteErrorCode: 19 })
            {
                context.Response.StatusCode = 409;
                await context.Response.WriteAsJsonAsync(new { message = "Account update conflicts with an existing account. Choose another username or email." });
            }
            catch (Exception exception) when (exception is SqliteException or DbUpdateException or System.Net.Mail.SmtpException or IOException)
            {
                app.Logger.LogError(exception, "Account/community operation failed.");
                if (!context.Response.HasStarted)
                {
                    context.Response.StatusCode = 503;
                    await context.Response.WriteAsJsonAsync(new { message = "Community service is temporarily unavailable. Try again later." });
                }
            }
        });
        app.UseAuthentication();
        app.Use(async (context, next) =>
        {
            if ((context.Request.Path.StartsWithSegments("/api/account") || context.Request.Path.StartsWithSegments("/api/community")) && context.Request.Method is "POST" or "PUT" or "PATCH" or "DELETE")
            {
                if (context.Request.ContentLength > 3_000_000) { context.Response.StatusCode = 413; await context.Response.WriteAsJsonAsync(new { message = "Request is too large." }); return; }
                try { await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context); }
                catch (AntiforgeryValidationException)
                {
                    context.Response.StatusCode = context.User.Identity?.IsAuthenticated == true ? 400 : 401;
                    await context.Response.WriteAsJsonAsync(new { message = "Refresh your session and try again (invalid CSRF token).", code = "invalid_csrf" });
                    return;
                }
            }
            await next();
        });
        app.UseAuthorization();
        app.UseRateLimiter();
    }
}
