using HMC_.net.Data;
using HMC_.net.Services;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();

// Database configuration: PostgreSQL in Docker Compose, SQLite fallback for easy local Visual Studio runs.
var dbProvider = Environment.GetEnvironmentVariable("DATABASE_PROVIDER");
if (string.IsNullOrWhiteSpace(dbProvider))
    dbProvider = builder.Configuration["Database:Provider"];
dbProvider = (dbProvider ?? "sqlite").ToLowerInvariant();

var connectionString = Environment.GetEnvironmentVariable("CONNECTION_STRING");
if (string.IsNullOrWhiteSpace(connectionString))
    connectionString = Environment.GetEnvironmentVariable("DATABASE_URL");
if (string.IsNullOrWhiteSpace(connectionString))
    connectionString = builder.Configuration.GetConnectionString("DefaultConnection");

// Auto-detect PostgreSQL if cloud provider supplies a postgres:// DATABASE_URL without DATABASE_PROVIDER.
if (!string.IsNullOrWhiteSpace(connectionString) &&
    (connectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
     connectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)))
{
    dbProvider = "postgres";
    connectionString = ConvertPostgresUriToConnectionString(connectionString);
}

builder.Services.AddDbContext<HospitalDbContext>(options =>
{
    if (dbProvider is "postgres" or "postgresql" or "npgsql")
    {
        var pgConn = string.IsNullOrWhiteSpace(connectionString)
            ? "Host=localhost;Port=5432;Database=hmc_db;Username=hmc_user;Password=hmc_password"
            : connectionString;
        options.UseNpgsql(pgConn);
    }
    else
    {
        var sqliteConn = string.IsNullOrWhiteSpace(connectionString)
            ? "Data Source=hospital.db"
            : connectionString;
        options.UseSqlite(sqliteConn);
    }
});

// Services
builder.Services.AddScoped<TokenService>();
builder.Services.AddHttpClient<GroqChatService>(client =>
{
    client.Timeout = TimeSpan.FromSeconds(30);
});

// CORS for local React dev and optional separate frontend hosting (e.g., Vercel)
var corsOriginsEnv = Environment.GetEnvironmentVariable("CORS_ORIGINS");
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        if (!string.IsNullOrWhiteSpace(corsOriginsEnv) && corsOriginsEnv.Trim() == "*")
        {
            policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
        }
        else
        {
            var origins = new List<string>
            {
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:3000",
                "http://localhost:8080"
            };
            if (!string.IsNullOrWhiteSpace(corsOriginsEnv))
            {
                origins.AddRange(corsOriginsEnv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries));
            }
            policy.WithOrigins(origins.ToArray()).AllowAnyHeader().AllowAnyMethod();
        }
    });
});

var app = builder.Build();

// Initialize DB & seed departments/sample tokens on startup.
var logger = app.Services.GetRequiredService<ILogger<Program>>();
await DbInitializer.InitializeAsync(app.Services, logger);

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("AllowFrontend");
app.UseAuthorization();

// Serve bundled React SPA if wwwroot/index.html is present (used in single-container cloud deployment).
var spaIndexPath = Path.Combine(app.Environment.WebRootPath ?? Path.Combine(app.Environment.ContentRootPath, "wwwroot"), "index.html");
var hasSpa = File.Exists(spaIndexPath);
if (hasSpa)
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
}

app.MapControllers();

if (hasSpa)
{
    app.MapFallbackToFile("index.html");
}

app.Run();

static string ConvertPostgresUriToConnectionString(string uriString)
{
    var uri = new Uri(uriString);
    var userInfo = uri.UserInfo.Split(':', 2);
    var username = Uri.UnescapeDataString(userInfo[0]);
    var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;
    var database = uri.AbsolutePath.TrimStart('/');
    var port = uri.Port > 0 ? uri.Port : 5432;
    var sslMode = uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase) || uri.Host == "db"
        ? "Disable"
        : "Require";

    return $"Host={uri.Host};Port={port};Database={database};Username={username};Password={password};SSL Mode={sslMode};Trust Server Certificate=true";
}
