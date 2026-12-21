using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using HMC_.net.DTOs;

namespace HMC_.net.Services;

public class GroqChatService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly TokenService _tokenService;
    private readonly ILogger<GroqChatService> _logger;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    public GroqChatService(
        HttpClient httpClient,
        IConfiguration configuration,
        TokenService tokenService,
        ILogger<GroqChatService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _tokenService = tokenService;
        _logger = logger;
    }

    private string? GetApiKey()
    {
        var key = Environment.GetEnvironmentVariable("GROQ_API_KEY");
        if (string.IsNullOrWhiteSpace(key))
            key = _configuration["Groq:ApiKey"];
        if (string.IsNullOrWhiteSpace(key)) return null;
        if (key.Contains("your_groq_api_key", StringComparison.OrdinalIgnoreCase)) return null;
        return key.Trim();
    }

    private string GetModel()
    {
        var model = Environment.GetEnvironmentVariable("GROQ_MODEL");
        if (string.IsNullOrWhiteSpace(model))
            model = _configuration["Groq:Model"];
        return string.IsNullOrWhiteSpace(model) ? "openai/gpt-oss-120b" : model.Trim();
    }

    public async Task<ChatResponse> HandleChatAsync(ChatRequest request, CancellationToken ct = default)
    {
        var draft = request.Draft ?? new BookingDraftDto(null, null, null, null, null, null, null, null, null, null);
        var today = DateOnly.FromDateTime(DateTime.Now);
        var tomorrow = today.AddDays(1);
        var departments = await _tokenService.GetDepartmentsAsync(today);

        var apiKey = GetApiKey();
        if (apiKey is null)
        {
            return new ChatResponse(
                "The Groq AI chatbot is not configured yet. Please add your `GROQ_API_KEY` to the `.env` file (or `appsettings.Development.json`) and restart the backend. You can still book a token instantly using the **Quick Book** tab!",
                draft,
                false,
                false,
                null,
                departments.Select(d => new QuickChipDto($"{d.Name}", d.Name, "department")).ToList(),
                null
            );
        }

        // Load real available slots if a department is already selected in the draft.
        var activeDate = TokenService.ParseDateOrToday(draft.AppointmentDate);
        DepartmentSlotsResponse? activeSlots = null;
        if (draft.DepartmentId.HasValue)
        {
            activeSlots = await _tokenService.GetAvailableSlotsAsync(draft.DepartmentId.Value, activeDate);
        }

        var systemPrompt = BuildSystemPrompt(departments, today, tomorrow, draft, activeSlots);

        var groqMessages = new List<object>
        {
            new { role = "system", content = systemPrompt }
        };

        var recentHistory = (request.Messages ?? new List<ChatMessageDto>())
            .Where(m => !string.IsNullOrWhiteSpace(m.Content))
            .TakeLast(16);

        foreach (var msg in recentHistory)
        {
            var isAssistant = msg.Role.Equals("assistant", StringComparison.OrdinalIgnoreCase);
            var role = isAssistant ? "assistant" : "user";
            // Format prior assistant turns as JSON so the model consistently keeps JSON output format.
            var content = isAssistant
                ? JsonSerializer.Serialize(new { reply = msg.Content, extracted = new { }, confirmed = false })
                : msg.Content;
            groqMessages.Add(new { role, content });
        }

        var model = GetModel();
        string assistantContent;
        try
        {
            var (ok, statusCode, rawBody) = await CallGroqAsync(apiKey, model, groqMessages, useJsonMode: true, ct);

            // If Groq occasionally fails strict JSON validation, retry once cleanly without json_object enforcement.
            if (!ok && statusCode == 400 && rawBody.Contains("json_validate_failed", StringComparison.OrdinalIgnoreCase))
            {
                _logger.LogWarning("Groq json_validate_failed; retrying without strict json_object mode.");
                (ok, statusCode, rawBody) = await CallGroqAsync(apiKey, model, groqMessages, useJsonMode: false, ct);
            }

            if (!ok)
            {
                _logger.LogError("Groq API error {StatusCode}: {Body}", statusCode, rawBody);
                return new ChatResponse(
                    $"I couldn't reach the Groq AI service right now (HTTP {statusCode}). Please verify your `GROQ_API_KEY` and model `{model}`, or use the **Quick Book** tab.",
                    draft,
                    IsComplete(draft),
                    true,
                    model,
                    await BuildSuggestionsAsync(draft, departments, today, tomorrow),
                    null
                );
            }

            using var doc = JsonDocument.Parse(rawBody);
            assistantContent = doc.RootElement
                .GetProperty("choices")[0]
                .GetProperty("message")
                .GetProperty("content")
                .GetString() ?? "{}";
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed calling Groq API.");
            return new ChatResponse(
                "Sorry, I ran into a network error while contacting Groq AI. Please try again in a moment or use the **Quick Book** tab.",
                draft,
                IsComplete(draft),
                true,
                model,
                await BuildSuggestionsAsync(draft, departments, today, tomorrow),
                null
            );
        }

        var parsed = ParseStructuredReply(assistantContent);
        var updatedDraft = MergeDraft(draft, parsed.Extracted, departments, today, tomorrow);

        // Refresh slots if department/date changed during this turn.
        var targetDate = TokenService.ParseDateOrToday(updatedDraft.AppointmentDate);
        if (updatedDraft.DepartmentId.HasValue)
        {
            var slotRes = await _tokenService.GetAvailableSlotsAsync(updatedDraft.DepartmentId.Value, targetDate);
            if (!string.IsNullOrWhiteSpace(updatedDraft.TimeSlot) && slotRes is not null)
            {
                var exactMatch = slotRes.Slots.FirstOrDefault(s =>
                    s.IsAvailable &&
                    (string.Equals(s.Label, updatedDraft.TimeSlot, StringComparison.OrdinalIgnoreCase)
                     || string.Equals(s.StartTime, updatedDraft.TimeSlot, StringComparison.OrdinalIgnoreCase)
                     || s.Label.StartsWith(updatedDraft.TimeSlot, StringComparison.OrdinalIgnoreCase)));
                if (exactMatch is not null)
                {
                    updatedDraft = updatedDraft with { TimeSlot = exactMatch.Label };
                }
            }
        }

        var ready = IsComplete(updatedDraft);
        TokenDto? generatedToken = null;
        var reply = string.IsNullOrWhiteSpace(parsed.Reply)
            ? "Could you please share your details so I can help book your hospital token?"
            : parsed.Reply.Trim();

        // Check explicit confirmation (either LLM flagged confirmed=true or user clicked the confirm chip).
        var lastUserMsg = request.Messages?.LastOrDefault(m => m.Role.Equals("user", StringComparison.OrdinalIgnoreCase))?.Content ?? "";
        var explicitConfirm = parsed.Confirmed
            || lastUserMsg.Contains("confirm & generate", StringComparison.OrdinalIgnoreCase)
            || lastUserMsg.Equals("confirm", StringComparison.OrdinalIgnoreCase)
            || lastUserMsg.Equals("yes confirm", StringComparison.OrdinalIgnoreCase);

        if (explicitConfirm && ready)
        {
            var createReq = new CreateTokenRequest(
                updatedDraft.FullName!,
                updatedDraft.FatherName!,
                updatedDraft.Age!.Value,
                updatedDraft.Cnic!,
                updatedDraft.PhoneNumber!,
                updatedDraft.DepartmentId!.Value,
                updatedDraft.AppointmentDate ?? today.ToString("yyyy-MM-dd"),
                updatedDraft.TimeSlot!,
                updatedDraft.Notes,
                "Chatbot"
            );

            var (created, error) = await _tokenService.CreateTokenAsync(createReq);
            if (created is not null)
            {
                generatedToken = created;
                reply = $"Your token **{created.TokenNumber}** has been generated successfully!\n\n" +
                        $"Please arrive at **{created.RoomNumber}** ({created.DepartmentName}, {created.DoctorName}) " +
                        $"around **{created.TimeSlot}** on **{created.AppointmentDate}**. You can print your slip below.";
                // Reset draft after successful booking so the user can easily book another if needed.
                updatedDraft = new BookingDraftDto(null, null, null, null, null, null, null, null, null, null);
                ready = false;
            }
            else
            {
                reply = $"I couldn't generate the token yet: {error} Please update that detail and confirm again.";
            }
        }

        var suggestions = generatedToken is not null
            ? new List<QuickChipDto> { new("Book Another Token", "I want to book another token", "action") }
            : await BuildSuggestionsAsync(updatedDraft, departments, today, tomorrow);

        return new ChatResponse(reply, updatedDraft, ready, true, model, suggestions, generatedToken);
    }

    private static string BuildSystemPrompt(
        List<DepartmentDto> departments,
        DateOnly today,
        DateOnly tomorrow,
        BookingDraftDto draft,
        DepartmentSlotsResponse? activeSlots)
    {
        var deptList = string.Join("\n", departments.Select(d =>
            $"- ID {d.Id}: {d.Name} (Code: {d.Code}) | {d.DoctorName} | {d.RoomNumber} | Timings: {d.Timings} | {d.Description}"));

        var slotInfo = activeSlots is null
            ? "No department selected yet."
            : $"Available slots for {activeSlots.DepartmentName} on {activeSlots.Date}:\n" +
              string.Join(", ", activeSlots.Slots.Where(s => s.IsAvailable).Take(16).Select(s => $"{s.Label} ({s.Remaining} left)"));

        return $$"""
        You are the friendly AI Hospital Reception Assistant for HMC (Hospital Token Management System).
        Your job is to help patients book a hospital OPD token quickly, politely, and accurately.

        You must reply ONLY with a valid JSON object matching this exact schema:
        {
          "reply": "Short friendly conversational message for the patient (max 3-4 sentences).",
          "extracted": {
            "fullName": string or null,
            "fatherName": string or null,
            "age": number or null,
            "cnic": string or null,
            "phoneNumber": string or null,
            "departmentId": number or null,
            "departmentName": string or null,
            "appointmentDate": "YYYY-MM-DD" or null,
            "timeSlot": string or null,
            "notes": string or null
          },
          "confirmed": boolean
        }

        Rules:
        1. Today's date is {{today:yyyy-MM-dd}}. Tomorrow is {{tomorrow:yyyy-MM-dd}}.
        2. Required fields to generate a token:
           - Full Name
           - Father's Name
           - Age (1-120)
           - CNIC (13 digits, e.g., 17301-1234567-1)
           - Phone Number (e.g., 0300-1234567)
           - Department
           - Appointment Date (default to today if patient says "today")
           - Available Time Slot (must match one of the available slots listed below)
        3. Ask for only 1 to 2 missing details at a time so the conversation feels easy and human.
        4. If the patient describes symptoms (e.g. fever, chest pain, skin rash, child cough, knee pain, ear pain), recommend the matching department politely.
        5. Never invent doctors, room numbers, or time slots outside the data below.
        6. Once ALL required fields are collected, show a concise summary of all details and ask the patient to confirm.
        7. Set "confirmed": true ONLY when ALL required fields are already collected AND the user explicitly confirms (e.g. "yes", "confirm", "generate token", "go ahead").
        8. Do NOT give medical diagnoses or prescriptions. Keep answers focused on token booking.
        9. Return null in "extracted" for any field the user did not provide or update in this conversation.

        Available Departments:
        {{deptList}}

        Current Draft Already Collected:
        {{JsonSerializer.Serialize(draft)}}

        {{slotInfo}}
        """;
    }

    private async Task<List<QuickChipDto>> BuildSuggestionsAsync(
        BookingDraftDto draft,
        List<DepartmentDto> departments,
        DateOnly today,
        DateOnly tomorrow)
    {
        if (!draft.DepartmentId.HasValue)
        {
            return departments
                .Select(d => new QuickChipDto(d.Name, $"I need a token for {d.Name}", "department"))
                .ToList();
        }

        if (string.IsNullOrWhiteSpace(draft.AppointmentDate))
        {
            return new List<QuickChipDto>
            {
                new($"Today ({today:MMM dd})", today.ToString("yyyy-MM-dd"), "date"),
                new($"Tomorrow ({tomorrow:MMM dd})", tomorrow.ToString("yyyy-MM-dd"), "date")
            };
        }

        if (string.IsNullOrWhiteSpace(draft.TimeSlot))
        {
            var date = TokenService.ParseDateOrToday(draft.AppointmentDate);
            var slotRes = await _tokenService.GetAvailableSlotsAsync(draft.DepartmentId.Value, date);
            if (slotRes is not null)
            {
                return slotRes.Slots
                    .Where(s => s.IsAvailable)
                    .Take(8)
                    .Select(s => new QuickChipDto(s.Label, s.Label, "slot"))
                    .ToList();
            }
        }

        if (IsComplete(draft))
        {
            return new List<QuickChipDto>
            {
                new("Confirm & Generate Token", "Confirm & Generate Token", "action")
            };
        }

        return new List<QuickChipDto>();
    }

    private static bool IsComplete(BookingDraftDto d) =>
        !string.IsNullOrWhiteSpace(d.FullName)
        && !string.IsNullOrWhiteSpace(d.FatherName)
        && d.Age.HasValue && d.Age.Value >= 1 && d.Age.Value <= 120
        && !string.IsNullOrWhiteSpace(d.Cnic) && TokenService.IsValidCnic(d.Cnic)
        && !string.IsNullOrWhiteSpace(d.PhoneNumber) && TokenService.IsValidPhone(d.PhoneNumber)
        && d.DepartmentId.HasValue
        && !string.IsNullOrWhiteSpace(d.AppointmentDate)
        && !string.IsNullOrWhiteSpace(d.TimeSlot);

    private static BookingDraftDto MergeDraft(
        BookingDraftDto current,
        ExtractedDraft? extracted,
        List<DepartmentDto> departments,
        DateOnly today,
        DateOnly tomorrow)
    {
        if (extracted is null) return current;

        var fullName = Clean(extracted.FullName) ?? current.FullName;
        var fatherName = Clean(extracted.FatherName) ?? current.FatherName;
        var age = extracted.Age is >= 1 and <= 120 ? extracted.Age : current.Age;
        var cnicRaw = Clean(extracted.Cnic) ?? current.Cnic;
        var cnic = cnicRaw is not null && TokenService.IsValidCnic(cnicRaw)
            ? TokenService.NormalizeCnic(cnicRaw)
            : cnicRaw;
        var phoneRaw = Clean(extracted.PhoneNumber) ?? current.PhoneNumber;
        var phone = phoneRaw is not null && TokenService.IsValidPhone(phoneRaw)
            ? TokenService.NormalizePhone(phoneRaw)
            : phoneRaw;

        var deptId = extracted.DepartmentId ?? current.DepartmentId;
        var deptName = Clean(extracted.DepartmentName) ?? current.DepartmentName;

        DepartmentDto? matchedDept = null;
        if (deptId.HasValue)
        {
            matchedDept = departments.FirstOrDefault(d => d.Id == deptId.Value);
        }
        if (matchedDept is null && !string.IsNullOrWhiteSpace(deptName))
        {
            matchedDept = departments.FirstOrDefault(d =>
                d.Name.Contains(deptName, StringComparison.OrdinalIgnoreCase)
                || deptName.Contains(d.Name, StringComparison.OrdinalIgnoreCase)
                || string.Equals(d.Code, deptName, StringComparison.OrdinalIgnoreCase));
        }

        if (matchedDept is not null)
        {
            deptId = matchedDept.Id;
            deptName = matchedDept.Name;
        }

        string? apptDate = current.AppointmentDate;
        var rawDate = Clean(extracted.AppointmentDate);
        if (rawDate is not null)
        {
            if (rawDate.Equals("today", StringComparison.OrdinalIgnoreCase))
                apptDate = today.ToString("yyyy-MM-dd");
            else if (rawDate.Equals("tomorrow", StringComparison.OrdinalIgnoreCase))
                apptDate = tomorrow.ToString("yyyy-MM-dd");
            else if (DateOnly.TryParse(rawDate, out var parsedDate))
                apptDate = parsedDate.ToString("yyyy-MM-dd");
        }

        var timeSlot = Clean(extracted.TimeSlot) ?? current.TimeSlot;
        var notes = Clean(extracted.Notes) ?? current.Notes;

        return new BookingDraftDto(fullName, fatherName, age, cnic, phone, deptId, deptName, apptDate, timeSlot, notes);
    }

    private static string? Clean(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        return trimmed.Equals("null", StringComparison.OrdinalIgnoreCase) ? null : trimmed;
    }

    private async Task<(bool Ok, int StatusCode, string Body)> CallGroqAsync(
        string apiKey,
        string model,
        List<object> messages,
        bool useJsonMode,
        CancellationToken ct)
    {
        object payload = useJsonMode
            ? new
            {
                model,
                messages,
                temperature = 0.2,
                max_tokens = 1200,
                response_format = new { type = "json_object" }
            }
            : new
            {
                model,
                messages,
                temperature = 0.2,
                max_tokens = 1200
            };

        using var httpReq = new HttpRequestMessage(HttpMethod.Post, "https://api.groq.com/openai/v1/chat/completions");
        httpReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", apiKey);
        httpReq.Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");

        using var httpRes = await _httpClient.SendAsync(httpReq, ct);
        var rawBody = await httpRes.Content.ReadAsStringAsync(ct);
        return (httpRes.IsSuccessStatusCode, (int)httpRes.StatusCode, rawBody);
    }

    private static GroqParsedReply ParseStructuredReply(string content)
    {
        if (string.IsNullOrWhiteSpace(content))
            return new GroqParsedReply(null, null, false);

        // Try direct JSON parse first, then extract embedded {...} block (e.g. if wrapped in markdown fences).
        var trimmed = content.Trim();
        try
        {
            return JsonSerializer.Deserialize<GroqParsedReply>(trimmed, JsonOptions)
                   ?? new GroqParsedReply(trimmed, null, false);
        }
        catch
        {
            var start = trimmed.IndexOf('{');
            var end = trimmed.LastIndexOf('}');
            if (start >= 0 && end > start)
            {
                try
                {
                    var candidate = trimmed.Substring(start, end - start + 1);
                    return JsonSerializer.Deserialize<GroqParsedReply>(candidate, JsonOptions)
                           ?? new GroqParsedReply(trimmed, null, false);
                }
                catch { }
            }
            return new GroqParsedReply(trimmed, null, false);
        }
    }

    private record ExtractedDraft(
        string? FullName,
        string? FatherName,
        int? Age,
        string? Cnic,
        string? PhoneNumber,
        int? DepartmentId,
        string? DepartmentName,
        string? AppointmentDate,
        string? TimeSlot,
        string? Notes
    );

    private record GroqParsedReply(
        string? Reply,
        ExtractedDraft? Extracted,
        bool Confirmed
    );
}
