using HMC_.net.DTOs;
using HMC_.net.Services;
using Microsoft.AspNetCore.Mvc;

namespace HMC_.net.Controllers;

[ApiController]
[Route("api/[controller]")]
public class DepartmentsController : ControllerBase
{
    private readonly TokenService _tokenService;

    public DepartmentsController(TokenService tokenService)
    {
        _tokenService = tokenService;
    }

    [HttpGet]
    public async Task<ActionResult<List<DepartmentDto>>> GetAll([FromQuery] string? date)
    {
        var targetDate = TokenService.ParseDateOrToday(date);
        var departments = await _tokenService.GetDepartmentsAsync(targetDate);
        return Ok(departments);
    }

    [HttpGet("{id:int}/slots")]
    public async Task<ActionResult<DepartmentSlotsResponse>> GetSlots(int id, [FromQuery] string? date)
    {
        var targetDate = TokenService.ParseDateOrToday(date);
        var slots = await _tokenService.GetAvailableSlotsAsync(id, targetDate);
        if (slots is null) return NotFound(new { message = "Department not found." });
        return Ok(slots);
    }
}
