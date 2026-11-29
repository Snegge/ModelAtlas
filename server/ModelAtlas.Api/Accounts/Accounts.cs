using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SkiaSharp;

namespace ModelAtlas.Api;

public static class Accounts
{
    public static string? AvatarUrl(string id, string? revision, bool hasAvatar) => hasAvatar
        ? $"/api/account/avatars/{Uri.EscapeDataString(id)}?v={Uri.EscapeDataString(revision ?? "")}" : null;

    public static bool IsModerator(AccountUser user, IConfiguration config) => user.EmailConfirmed &&
        (config.GetSection("Accounts:ModeratorEmails").Get<string[]>() ?? []).Contains(user.Email, StringComparer.OrdinalIgnoreCase);

    public static object UserDto(AccountUser user, IConfiguration config) => new
    {
        id = user.Id, username = user.UserName, avatarUrl = AvatarUrl(user.Id, user.ConcurrencyStamp, user.Avatar is not null), isModerator = IsModerator(user, config)
    };

    private static IResult Session(HttpContext context, AccountUser? user, IAntiforgery antiforgery, IConfiguration config)
    {
        context.Response.Headers.CacheControl = "no-store";
        return Results.Ok(new { user = user is null ? null : new { user.Id, username = user.UserName, user.Email, user.EmailConfirmed,
            avatarUrl = AvatarUrl(user.Id, user.ConcurrencyStamp, user.Avatar is not null), isModerator = IsModerator(user, config) },
            csrfToken = antiforgery.GetAndStoreTokens(context).RequestToken });
    }

    private static IResult Invalid(IdentityResult result) => Results.BadRequest(new { message = string.Join(" ", result.Errors.Select(x => x.Description)) });
    private static IResult Message(string message) => Results.Ok(new { message });
    private static IResult LoginFailure() => Results.Json(new { message = "Unable to sign in. Check your credentials and verify your email, or try again later." }, statusCode: 401);

    public static void MapAccounts(this WebApplication app)
    {
        var group = app.MapGroup("/api/account").RequireRateLimiting("account");
        group.MapGet("/session", async (HttpContext context, UserManager<AccountUser> users, IAntiforgery csrf, IConfiguration config) =>
            Session(context, await users.GetUserAsync(context.User), csrf, config)).RequireRateLimiting("community");
        group.MapPost("/register", async (RegisterInput input, UserManager<AccountUser> users, AccountMail mail, CommunityDb db) =>
        {
            if (string.IsNullOrWhiteSpace(input.Username) || input.Username.Length > 40 || string.IsNullOrWhiteSpace(input.Email) || input.Email.Length > 254 || !new EmailAddressAttribute().IsValid(input.Email) || input.Password is null || input.Password.Length > 128)
                return Results.BadRequest(new { message = "Enter a username (up to 40 characters), a valid email and a password (12–128 characters)." });
            var user = new AccountUser { UserName = input.Username.Trim(), Email = input.Email.Trim() };
            if (input.AvatarBase64 is not null)
            {
                try
                {
                    if (input.AvatarBase64.Length > 2_666_668) return Results.BadRequest(new { message = "Profile image must be up to 2 MB." });
                    user.Avatar = DecodeAvatar(Convert.FromBase64String(input.AvatarBase64));
                }
                catch (Exception exception) when (exception is FormatException or ArgumentException or InvalidOperationException)
                {
                    return Results.BadRequest(new { message = "Use a valid static PNG or JPEG up to 2 MB, 4096 pixels per side and 8 megapixels." });
                }
            }
            await using var transaction = await db.Database.BeginTransactionAsync();
            var result = await users.CreateAsync(user, input.Password);
            if (!result.Succeeded) return Invalid(result);
            var verificationUrl = mail.Link("verify", user, await users.GenerateEmailConfirmationTokenAsync(user));
            await mail.SendAsync(user.Email!, "Verify your Model Atlas email", verificationUrl);
            await transaction.CommitAsync();
            if (mail.UsesLocalDelivery) return Results.Ok(new { message = "Account created. Local development saves mail to App_Data/mail instead of sending it. Use the verification link to continue.", delivery = "local", verificationUrl });
            return Message("Account created. Check your email to verify it before signing in.");
        });
        group.MapPost("/login", async (LoginInput input, UserManager<AccountUser> users, SignInManager<AccountUser> signin, HttpContext context) =>
        {
            if (string.IsNullOrWhiteSpace(input.Identifier) || input.Identifier.Length > 254 || input.Password is null || input.Password.Length > 128)
                return Results.BadRequest(new { message = "Enter your username or email and password." });
            var identifier = input.Identifier.Trim();
            var user = await users.FindByNameAsync(identifier) ?? await users.FindByEmailAsync(identifier);
            if (user is null || user.IsBanned) return LoginFailure();
            var result = await signin.PasswordSignInAsync(user, input.Password, false, true);
            return result.Succeeded ? Message("Signed in.") : LoginFailure();
        });
        group.MapPost("/logout", async (SignInManager<AccountUser> signin) => { await signin.SignOutAsync(); return Message("Signed out."); });
        group.MapPost("/forgot", async (ForgotInput input, UserManager<AccountUser> users, AccountMail mail) =>
        {
            if (!string.IsNullOrWhiteSpace(input.Email) && input.Email.Length <= 254)
            {
                var user = await users.FindByEmailAsync(input.Email);
                if (user is { EmailConfirmed: true, IsBanned: false })
                    await mail.SendAsync(user.Email!, "Reset your Model Atlas password", mail.Link("reset", user, await users.GeneratePasswordResetTokenAsync(user)));
            }
            return Message(mail.UsesLocalDelivery
                ? "If that verified account exists, a reset message was saved locally in the API's App_Data/mail folder. Local development does not send email."
                : "If that verified account exists, a reset email has been sent.");
        });
        group.MapPost("/resend-verification", async (ForgotInput input, UserManager<AccountUser> users, AccountMail mail) =>
        {
            if (!string.IsNullOrWhiteSpace(input.Email) && input.Email.Length <= 254)
            {
                var user = await users.FindByEmailAsync(input.Email);
                if (user is { EmailConfirmed: false, IsBanned: false })
                    await mail.SendAsync(user.Email!, "Verify your Model Atlas email", mail.Link("verify", user, await users.GenerateEmailConfirmationTokenAsync(user)));
            }
            return Message(mail.UsesLocalDelivery
                ? "If that account exists and needs verification, a message was saved locally in the API's App_Data/mail folder. Open its verification link; local development does not send email."
                : "If that account exists and needs verification, an email has been sent.");
        });
        group.MapPost("/verify-local", async (TokenInput input, UserManager<AccountUser> users, SignInManager<AccountUser> signin, AccountMail mail) =>
        {
            if (!mail.UsesLocalDelivery) return Results.NotFound();
            if (string.IsNullOrEmpty(input.UserId) || string.IsNullOrEmpty(input.Token) || input.Token.Length > 4096)
                return Results.BadRequest(new { message = "Invalid verification link." });
            var user = await users.FindByIdAsync(input.UserId);
            if (user is null || user.IsBanned || user.EmailConfirmed || user.PendingEmail is not null)
                return Results.BadRequest(new { message = "This verification link is unavailable. Sign in or request a new link." });
            var result = await users.ConfirmEmailAsync(user, input.Token);
            if (!result.Succeeded) return Invalid(result);
            await signin.SignInAsync(user, false);
            return Message("Account verified. You are signed in.");
        });
        group.MapPost("/verify", async (TokenInput input, UserManager<AccountUser> users) =>
        {
            if (string.IsNullOrEmpty(input.UserId) || string.IsNullOrEmpty(input.Token) || input.Token.Length > 4096) return Results.BadRequest(new { message = "Invalid verification link." });
            var user = await users.FindByIdAsync(input.UserId);
            if (user is null || user.IsBanned) return Results.BadRequest(new { message = "Invalid verification link." });
            var result = user.PendingEmail is { } pendingEmail
                ? await users.ChangeEmailAsync(user, pendingEmail, input.Token)
                : await users.ConfirmEmailAsync(user, input.Token);
            if (result.Succeeded && user.PendingEmail is not null)
            {
                user.PendingEmail = null;
                await users.UpdateAsync(user);
                await users.UpdateSecurityStampAsync(user);
            }
            return result.Succeeded ? Message("Email verified. You can sign in.") : Invalid(result);
        });
        group.MapPost("/reset", async (ResetInput input, UserManager<AccountUser> users) =>
        {
            if (string.IsNullOrEmpty(input.UserId) || string.IsNullOrEmpty(input.Token) || input.Token.Length > 4096 || input.Password is null || input.Password.Length > 128)
                return Results.BadRequest(new { message = "Invalid reset request." });
            var user = await users.FindByIdAsync(input.UserId);
            if (user is null || !user.EmailConfirmed || user.IsBanned) return Results.BadRequest(new { message = "Invalid reset link." });
            var result = await users.ResetPasswordAsync(user, input.Token, input.Password);
            return result.Succeeded ? Message("Password reset. Sign in with your new password.") : Invalid(result);
        });
        group.MapPut("/profile", async (ProfileInput input, HttpContext context, UserManager<AccountUser> users, SignInManager<AccountUser> signin, AccountMail mail) =>
        {
            var user = await users.GetUserAsync(context.User);
            if (user is null) return Results.Unauthorized();
            if (string.IsNullOrWhiteSpace(input.Username) || input.Username.Length > 40) return Results.BadRequest(new { message = "Username must contain 1–40 characters." });
            if (string.IsNullOrWhiteSpace(input.Email) || input.Email.Length > 254 || !new EmailAddressAttribute().IsValid(input.Email))
                return Results.BadRequest(new { message = "Enter a valid email." });
            var email = input.Email.Trim();
            if (!string.Equals(email, user.Email, StringComparison.OrdinalIgnoreCase))
            {
                var existing = await users.FindByEmailAsync(email);
                if (existing is not null && existing.Id != user.Id) return Results.BadRequest(new { message = "Email is unavailable." });
                await mail.SendAsync(email, "Confirm your new Model Atlas email", mail.Link("verify", user, await users.GenerateChangeEmailTokenAsync(user, email)));
                user.PendingEmail = email;
            }
            var result = await users.SetUserNameAsync(user, input.Username.Trim());
            if (!result.Succeeded) return Invalid(result);
            await signin.RefreshSignInAsync(user);
            return Message(user.PendingEmail is null ? "Profile updated." : "Profile updated. Verify your new email before it replaces your current address.");
        }).RequireAuthorization();
        group.MapPost("/avatar", UploadAvatar).RequireAuthorization();
        group.MapDelete("/avatar", async (HttpContext context, UserManager<AccountUser> users) =>
        {
            var user = await users.GetUserAsync(context.User);
            if (user is null) return Results.Unauthorized();
            user.Avatar = null;
            var result = await users.UpdateAsync(user);
            return result.Succeeded ? Message("Profile image removed.") : Invalid(result);
        }).RequireAuthorization();
        group.MapGet("/avatars/{id}", async (string id, CommunityDb db, HttpContext context) =>
        {
            var bytes = await db.Users.Where(x => x.Id == id && !x.IsBanned).Select(x => x.Avatar).FirstOrDefaultAsync();
            context.Response.Headers.XContentTypeOptions = "nosniff";
            context.Response.Headers.CacheControl = "no-store";
            return bytes is null ? Results.NotFound() : Results.File(bytes, "image/png");
        });
        group.MapDelete("", async ([Microsoft.AspNetCore.Mvc.FromBody] DeleteInput input, HttpContext context, UserManager<AccountUser> users, SignInManager<AccountUser> signin, CommunityDb db) =>
        {
            var user = await users.GetUserAsync(context.User);
            if (user is null) return Results.Unauthorized();
            if (input.Confirmation != "DELETE" || input.Password is null || input.Password.Length > 128 || !await users.CheckPasswordAsync(user, input.Password))
                return Results.BadRequest(new { message = "Confirm deletion with DELETE and your current password." });
            await using var transaction = await db.Database.BeginTransactionAsync();
            await CommunitySchema.DeleteAccountAsync(db, user.Id);
            var result = await users.DeleteAsync(user);
            if (!result.Succeeded) return Invalid(result);
            await transaction.CommitAsync();
            await signin.SignOutAsync();
            return Message("Account deleted. Published contributions remain anonymously.");
        }).RequireAuthorization();
    }

    private static async Task<IResult> UploadAvatar(HttpContext context, UserManager<AccountUser> users)
    {
        var user = await users.GetUserAsync(context.User);
        if (user is null) return Results.Unauthorized();
        if (!context.Request.HasFormContentType || context.Request.ContentLength is null or > 2_200_000)
            return Results.BadRequest(new { message = "Upload one PNG or JPEG image up to 2 MB." });
        var form = await context.Request.ReadFormAsync();
        var file = form.Files.GetFile("file");
        if (file is null || form.Files.Count != 1 || file.Length is 0 or > 2_000_000)
            return Results.BadRequest(new { message = "Upload one PNG or JPEG image up to 2 MB." });
        try
        {
            using var input = new MemoryStream();
            await file.CopyToAsync(input);
            user.Avatar = DecodeAvatar(input.ToArray());
            var result = await users.UpdateAsync(user);
            return result.Succeeded ? Message("Profile image updated.") : Invalid(result);
        }
        catch (Exception exception) when (exception is ArgumentException or InvalidOperationException)
        {
            return Results.BadRequest(new { message = "Use a valid static PNG or JPEG up to 2 MB, 4096 pixels per side and 8 megapixels." });
        }
    }

    internal static byte[] DecodeAvatar(byte[] bytes)
    {
            if (bytes.Length is 0 or > 2_000_000) throw new ArgumentException("Image size is invalid.");
            using var data = SKData.CreateCopy(bytes);
            using var codec = SKCodec.Create(data);
            if (codec is null || codec.EncodedFormat is not (SKEncodedImageFormat.Png or SKEncodedImageFormat.Jpeg))
                throw new ArgumentException("Only PNG and JPEG images are accepted.");
            var info = codec.Info;
            if (info.Width > 4096 || info.Height > 4096 || (long)info.Width * info.Height > 8_000_000 || codec.FrameCount > 1)
                throw new ArgumentException("Image dimensions are invalid.");
            using var bitmap = new SKBitmap(info.Width, info.Height);
            if (codec.GetPixels(bitmap.Info, bitmap.GetPixels()) != SKCodecResult.Success) throw new ArgumentException("The image could not be decoded.");
            var ratio = Math.Min(1d, 256d / Math.Max(info.Width, info.Height));
            using var resized = bitmap.Resize(new SKImageInfo(Math.Max(1, (int)(info.Width * ratio)), Math.Max(1, (int)(info.Height * ratio))), SKSamplingOptions.Default);
            using var image = SKImage.FromBitmap(resized);
            using var output = image.Encode(SKEncodedImageFormat.Png, 100);
            return output.ToArray();
    }

    public sealed record RegisterInput(string Username, string Email, string Password, string? AvatarBase64 = null);
    public sealed record LoginInput(string Identifier, string Password);
    public sealed record ForgotInput(string Email);
    public sealed record TokenInput(string UserId, string Token);
    public sealed record ResetInput(string UserId, string Token, string Password);
    public sealed record ProfileInput(string Username, string Email);
    public sealed record DeleteInput(string Password, string Confirmation);
}
