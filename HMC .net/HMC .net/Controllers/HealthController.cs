using HMC_.net.Data;
using Microsoft.AspNetCore.Mvc;

namespace HMC_.net.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController : ControllerBase
{
    private readonly HospitalDbContext _db;
    private readonly IConfiguration _configuration;

    public HealthController(HospitalDbContext db, IConfiguration configuration)
    {
        _db = db;
        _configuration = configuration;
    }

    [HttpGet]
    public async Task<IActionResult> Check()
    {
        var dbHealthy = await _db.Database.CanConnectAsync();
        var groqKey = Environment.GetEnvironmentVariable("GROQ_API_KEY");
        if (string.IsNullOrWhiteSpace(groqKey))
            groqKey = _configuration["Groq:ApiKey"];
        var groqConfigured = !string.IsNullOrWhiteSpace(groqKey)
                             && !groqKey.Contains("your_groq_api_key", StringComparison.OrdinalIgnoreCase);

        return Ok(new
        {
            status = dbHealthy ? "healthy" : "degraded",
            database = dbHealthy ? "connected" : "disconnected",
            groqConfigured,
            timestamp = DateTime.UtcNow
        });
    }
}
