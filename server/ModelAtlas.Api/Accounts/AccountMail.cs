using System.Net;
using System.Net.Mail;
using System.Text.Json;

namespace ModelAtlas.Api;

public sealed class AccountMail(IConfiguration config, IWebHostEnvironment environment)
{
    public bool UsesLocalDelivery => environment.IsDevelopment() && string.IsNullOrWhiteSpace(config["Accounts:Smtp:Host"]);

    public async Task SendAsync(string email, string subject, string body)
    {
        var host = config["Accounts:Smtp:Host"];
        if (string.IsNullOrWhiteSpace(host))
        {
            if (!environment.IsDevelopment()) throw new SmtpException("SMTP delivery is not configured.");
            var directory = config["Accounts:MailDirectory"] ?? Path.Combine(environment.ContentRootPath, "App_Data", "mail");
            Directory.CreateDirectory(directory);
            await File.WriteAllTextAsync(Path.Combine(directory, Guid.NewGuid() + ".json"), JsonSerializer.Serialize(new { to = email, subject, body }));
            return;
        }
        using var client = new SmtpClient(host, config.GetValue("Accounts:Smtp:Port", 587)) { EnableSsl = true };
        if (config["Accounts:Smtp:Username"] is { Length: > 0 } username)
            client.Credentials = new NetworkCredential(username, config["Accounts:Smtp:Password"]);
        using var message = new MailMessage(config["Accounts:Smtp:From"] ?? throw new SmtpException("SMTP sender is missing."), email, subject, body);
        await client.SendMailAsync(message);
    }

    public string Link(string action, AccountUser user, string token)
    {
        var origin = config["Accounts:PublicOrigin"] ?? (environment.IsDevelopment() ? "http://localhost:4200" : throw new SmtpException("Public origin is missing."));
        if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri) || (uri.Scheme != "https" && (!environment.IsDevelopment() || uri.Scheme != "http")) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment) || !string.IsNullOrEmpty(uri.UserInfo))
            throw new SmtpException("Public origin must be an HTTPS URL without credentials, query or fragment.");
        return $"{origin.TrimEnd('/')}/{action}?userId={Uri.EscapeDataString(user.Id)}&token={Uri.EscapeDataString(token)}";
    }
}
