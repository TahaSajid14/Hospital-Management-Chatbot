using HMC_.net.DTOs;
using HMC_.net.Services;
using Microsoft.AspNetCore.Mvc;

namespace HMC_.net.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ChatController : ControllerBase
{
    private readonly GroqChatService _chatService;

    public ChatController(GroqChatService chatService)
    {
        _chatService = chatService;
    }

    [HttpPost]
    public async Task<ActionResult<ChatResponse>> SendMessage([FromBody] ChatRequest request, CancellationToken ct)
    {
        var response = await _chatService.HandleChatAsync(request, ct);
        return Ok(response);
    }
}
