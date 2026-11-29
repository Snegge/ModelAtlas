using System.Net.Mail;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using ModelAtlas.Api;
using Xunit;

namespace ModelAtlas.Tests;

public class AccountMailTests
{
    [Fact]
    public async Task DevelopmentWritesMailLocallyAndBuildsFrontendVerificationLink()
    {
        var directory = Path.Combine(Path.GetTempPath(), "atlas-mail-" + Guid.NewGuid());
        try
        {
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Accounts:MailDirectory"] = directory }).Build();
            var mail = new AccountMail(config, new EnvironmentStub { EnvironmentName = "Development" });
            Assert.True(mail.UsesLocalDelivery);
            var link = mail.Link("verify", new AccountUser { Id = "test-id" }, "token+with/slash");
            Assert.StartsWith("http://localhost:4200/verify?", link);
            Assert.Contains("token=token%2Bwith%2Fslash", link);
            await mail.SendAsync("test@example.test", "Verify", link);
            using var saved = JsonDocument.Parse(await File.ReadAllTextAsync(Directory.GetFiles(directory).Single()));
            Assert.Equal(link, saved.RootElement.GetProperty("body").GetString());
            Assert.Equal("test@example.test", saved.RootElement.GetProperty("to").GetString());
        }
        finally
        {
            if (Directory.Exists(directory)) Directory.Delete(directory, true);
        }
    }

    [Fact]
    public async Task ProductionNeverFallsBackToLocalDelivery()
    {
        var mail = new AccountMail(new ConfigurationBuilder().Build(), new EnvironmentStub { EnvironmentName = "Production" });
        Assert.False(mail.UsesLocalDelivery);
        await Assert.ThrowsAsync<SmtpException>(() => mail.SendAsync("test@example.test", "Verify", "link"));
        Assert.Throws<SmtpException>(() => mail.Link("verify", new AccountUser(), "token"));
    }

    private sealed class EnvironmentStub : IWebHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "ModelAtlas.Tests";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = "";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
    }
}
