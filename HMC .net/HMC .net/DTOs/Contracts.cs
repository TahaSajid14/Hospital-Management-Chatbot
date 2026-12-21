using System.ComponentModel.DataAnnotations;

namespace HMC_.net.DTOs;

public record DepartmentDto(
    int Id,
    string Code,
    string Name,
    string DoctorName,
    string RoomNumber,
    string Description,
    string Timings,
    int SlotMinutes,
    int MaxTokensPerSlot,
    int TodayTokens,
    int TodayWaiting
);

public record TimeSlotDto(
    string Label,
    string StartTime,
    string EndTime,
    int Booked,
    int Capacity,
    int Remaining,
    bool IsAvailable
);

public record DepartmentSlotsResponse(
    int DepartmentId,
    string DepartmentName,
    string DoctorName,
    string RoomNumber,
    string Date,
    List<TimeSlotDto> Slots
);

public record CreateTokenRequest(
    [Required, MinLength(2), MaxLength(120)] string FullName,
    [Required, MinLength(2), MaxLength(120)] string FatherName,
    [Range(1, 120)] int Age,
    [Required, MinLength(13), MaxLength(20)] string Cnic,
    [Required, MinLength(10), MaxLength(25)] string PhoneNumber,
    [Range(1, int.MaxValue)] int DepartmentId,
    string? AppointmentDate,
    [Required] string TimeSlot,
    string? Notes,
    string? Source
);

public record UpdateTokenStatusRequest(
    [Required] string Status
);

public record TokenDto(
    int Id,
    string TokenNumber,
    int SequenceNumber,
    string AppointmentDate,
    string TimeSlot,
    string Status,
    string Source,
    string? Notes,
    DateTime CreatedAt,
    int DepartmentId,
    string DepartmentCode,
    string DepartmentName,
    string DoctorName,
    string RoomNumber,
    int PatientId,
    string FullName,
    string FatherName,
    int Age,
    string Cnic,
    string PhoneNumber
);

public record DepartmentStatDto(
    int DepartmentId,
    string Code,
    string Name,
    int Total,
    int Waiting,
    int InProgress,
    int Completed,
    int Cancelled
);

public record DashboardStatsDto(
    string Date,
    int TotalTokens,
    int Waiting,
    int InProgress,
    int Completed,
    int Cancelled,
    List<DepartmentStatDto> ByDepartment
);

public record ChatMessageDto(
    string Role,
    string Content
);

public record BookingDraftDto(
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

public record ChatRequest(
    List<ChatMessageDto> Messages,
    BookingDraftDto? Draft
);

public record QuickChipDto(
    string Label,
    string Value,
    string Kind // "department" | "date" | "slot" | "action"
);

public record ChatResponse(
    string Reply,
    BookingDraftDto Draft,
    bool ReadyToConfirm,
    bool IsConfigured,
    string? Model,
    List<QuickChipDto> Suggestions,
    TokenDto? GeneratedToken
);
