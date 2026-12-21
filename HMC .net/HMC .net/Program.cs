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
    connectionString = builder.Configuration.GetConnectionString("DefaultConnection");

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

// CORS for local React development
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowFrontend", policy =>
    {
        policy.WithOrigins(
                "http://localhost:5173",
                "http://127.0.0.1:5173",
                "http://localhost:3000",
                "http://localhost:8080")
            .AllowAnyHeader()
            .AllowAnyMethod();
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
app.MapControllers();

app.Run();
