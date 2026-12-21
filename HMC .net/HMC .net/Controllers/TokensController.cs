using HMC_.net.Data;
using HMC_.net.DTOs;
using HMC_.net.Models;
using HMC_.net.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace HMC_.net.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TokensController : ControllerBase
{
    private readonly HospitalDbContext _db;
    private readonly TokenService _tokenService;

    public TokensController(HospitalDbContext db, TokenService tokenService)
    {
        _db = db;
        _tokenService = tokenService;
    }

    [HttpGet]
    public async Task<ActionResult<List<TokenDto>>> GetAll(
        [FromQuery] string? date,
        [FromQuery] int? departmentId,
        [FromQuery] string? status,
        [FromQuery] string? search)
    {
        var query = _db.Tokens
            .Include(t => t.Department)
            .Include(t => t.Patient)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(date) && DateOnly.TryParse(date, out var parsedDate))
        {
            query = query.Where(t => t.AppointmentDate == parsedDate);
        }

        if (departmentId.HasValue && departmentId.Value > 0)
        {
            query = query.Where(t => t.DepartmentId == departmentId.Value);
        }

        if (!string.IsNullOrWhiteSpace(status) && Enum.TryParse<TokenStatus>(status, true, out var parsedStatus))
        {
            query = query.Where(t => t.Status == parsedStatus);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            var normalizedCnic = TokenService.NormalizeCnic(search).ToLower();
            query = query.Where(t =>
                t.TokenNumber.ToLower().Contains(term)
                || t.Patient.FullName.ToLower().Contains(term)
                || t.Patient.FatherName.ToLower().Contains(term)
                || t.Patient.Cnic.ToLower().Contains(term)
                || t.Patient.Cnic.ToLower().Contains(normalizedCnic)
                || t.Patient.PhoneNumber.ToLower().Contains(term));
        }

        var items = await query
            .OrderByDescending(t => t.AppointmentDate)
            .ThenBy(t => t.DepartmentId)
            .ThenBy(t => t.SequenceNumber)
            .Take(200)
            .ToListAsync();

        return Ok(items.Select(TokenService.MapToDto).ToList());
    }

    [HttpGet("stats")]
    public async Task<ActionResult<DashboardStatsDto>> GetStats([FromQuery] string? date)
    {
        var targetDate = TokenService.ParseDateOrToday(date);
        var departments = await _db.Departments.Where(d => d.IsActive).OrderBy(d => d.Id).ToListAsync();
        var tokens = await _db.Tokens.Where(t => t.AppointmentDate == targetDate).ToListAsync();

        var byDept = departments.Select(d =>
        {
            var dt = tokens.Where(t => t.DepartmentId == d.Id).ToList();
            return new DepartmentStatDto(
                d.Id,
                d.Code,
                d.Name,
                dt.Count,
                dt.Count(t => t.Status == TokenStatus.Waiting),
                dt.Count(t => t.Status == TokenStatus.InProgress),
                dt.Count(t => t.Status == TokenStatus.Completed),
                dt.Count(t => t.Status == TokenStatus.Cancelled)
            );
        }).ToList();

        return Ok(new DashboardStatsDto(
            targetDate.ToString("yyyy-MM-dd"),
            tokens.Count,
            tokens.Count(t => t.Status == TokenStatus.Waiting),
            tokens.Count(t => t.Status == TokenStatus.InProgress),
            tokens.Count(t => t.Status == TokenStatus.Completed),
            tokens.Count(t => t.Status == TokenStatus.Cancelled),
            byDept
        ));
    }

    [HttpGet("{tokenNumber}")]
    public async Task<ActionResult<TokenDto>> GetByTokenNumber(string tokenNumber)
    {
        var term = tokenNumber.Trim().ToUpperInvariant();
        var token = await _db.Tokens
            .Include(t => t.Department)
            .Include(t => t.Patient)
            .OrderByDescending(t => t.CreatedAt)
            .FirstOrDefaultAsync(t => t.TokenNumber.ToUpper() == term);

        if (token is null) return NotFound(new { message = $"Token '{tokenNumber}' was not found." });
        return Ok(TokenService.MapToDto(token));
    }

    [HttpPost]
    public async Task<ActionResult<TokenDto>> Create([FromBody] CreateTokenRequest request)
    {
        var (token, error) = await _tokenService.CreateTokenAsync(request);
        if (error is not null || token is null)
        {
            return BadRequest(new { message = error ?? "Could not create token." });
        }

        return CreatedAtAction(nameof(GetByTokenNumber), new { tokenNumber = token.TokenNumber }, token);
    }

    [HttpPatch("{id:int}/status")]
    public async Task<ActionResult<TokenDto>> UpdateStatus(int id, [FromBody] UpdateTokenStatusRequest request)
    {
        if (!Enum.TryParse<TokenStatus>(request.Status, true, out var parsedStatus))
        {
            return BadRequest(new { message = "Status must be Waiting, InProgress, Completed, or Cancelled." });
        }

        var token = await _db.Tokens
            .Include(t => t.Department)
            .Include(t => t.Patient)
            .FirstOrDefaultAsync(t => t.Id == id);

        if (token is null) return NotFound(new { message = "Token not found." });

        token.Status = parsedStatus;
        token.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(TokenService.MapToDto(token));
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var token = await _db.Tokens.FirstOrDefaultAsync(t => t.Id == id);
        if (token is null) return NotFound(new { message = "Token not found." });

        _db.Tokens.Remove(token);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
