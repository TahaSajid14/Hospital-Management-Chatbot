using System.Globalization;
using System.Text.RegularExpressions;
using HMC_.net.Data;
using HMC_.net.DTOs;
using HMC_.net.Models;
using Microsoft.EntityFrameworkCore;

namespace HMC_.net.Services;

public class TokenService
{
    private readonly HospitalDbContext _db;

    public TokenService(HospitalDbContext db)
    {
        _db = db;
    }

    public static string NormalizeCnic(string raw)
    {
        var digits = Regex.Replace(raw ?? string.Empty, @"\D", "");
        if (digits.Length == 13)
        {
            return $"{digits[..5]}-{digits.Substring(5, 7)}-{digits[12]}";
        }
        return (raw ?? string.Empty).Trim();
    }

    public static bool IsValidCnic(string raw)
    {
        var digits = Regex.Replace(raw ?? string.Empty, @"\D", "");
        return digits.Length == 13;
    }

    public static string NormalizePhone(string raw)
    {
        var cleaned = Regex.Replace(raw ?? string.Empty, @"[^\d+]", "");
        if (cleaned.StartsWith("03") && cleaned.Length == 11)
        {
            return $"{cleaned[..4]}-{cleaned[4..]}";
        }
        return cleaned;
    }

    public static bool IsValidPhone(string raw)
    {
        var digits = Regex.Replace(raw ?? string.Empty, @"\D", "");
        return digits.Length >= 10 && digits.Length <= 13;
    }

    public static DateOnly ParseDateOrToday(string? raw)
    {
        if (!string.IsNullOrWhiteSpace(raw) && DateOnly.TryParse(raw, out var parsed))
        {
            return parsed;
        }
        return DateOnly.FromDateTime(DateTime.Now);
    }

    public static string FormatTimings(Department d)
    {
        var start = new TimeOnly(d.StartHour, 0).ToString("hh:mm tt", CultureInfo.InvariantCulture);
        var end = new TimeOnly(d.EndHour, 0).ToString("hh:mm tt", CultureInfo.InvariantCulture);
        return $"{start} - {end}";
    }

    public async Task<List<DepartmentDto>> GetDepartmentsAsync(DateOnly date)
    {
        var departments = await _db.Departments
            .Where(d => d.IsActive)
            .OrderBy(d => d.Id)
            .ToListAsync();

        var tokenCounts = await _db.Tokens
            .Where(t => t.AppointmentDate == date && t.Status != TokenStatus.Cancelled)
            .GroupBy(t => t.DepartmentId)
            .Select(g => new
            {
                DepartmentId = g.Key,
                Total = g.Count(),
                Waiting = g.Count(t => t.Status == TokenStatus.Waiting || t.Status == TokenStatus.InProgress)
            })
            .ToDictionaryAsync(x => x.DepartmentId);

        return departments.Select(d =>
        {
            tokenCounts.TryGetValue(d.Id, out var counts);
            return new DepartmentDto(
                d.Id,
                d.Code,
                d.Name,
                d.DoctorName,
                d.RoomNumber,
                d.Description,
                FormatTimings(d),
                d.SlotMinutes,
                d.MaxTokensPerSlot,
                counts?.Total ?? 0,
                counts?.Waiting ?? 0
            );
        }).ToList();
    }

    public async Task<DepartmentSlotsResponse?> GetAvailableSlotsAsync(int departmentId, DateOnly date)
    {
        var department = await _db.Departments.FirstOrDefaultAsync(d => d.Id == departmentId && d.IsActive);
        if (department is null) return null;

        var bookedBySlot = await _db.Tokens
            .Where(t => t.DepartmentId == departmentId
                        && t.AppointmentDate == date
                        && t.Status != TokenStatus.Cancelled)
            .GroupBy(t => t.TimeSlot)
            .Select(g => new { Slot = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Slot, x => x.Count);

        var slots = new List<TimeSlotDto>();
        var current = new TimeOnly(department.StartHour, 0);
        var end = new TimeOnly(department.EndHour, 0);

        while (current < end)
        {
            var next = current.AddMinutes(department.SlotMinutes);
            if (next > end) break;

            var startStr = current.ToString("hh:mm tt", CultureInfo.InvariantCulture);
            var endStr = next.ToString("hh:mm tt", CultureInfo.InvariantCulture);
            var label = $"{startStr} - {endStr}";
            bookedBySlot.TryGetValue(label, out var booked);
            var remaining = Math.Max(0, department.MaxTokensPerSlot - booked);

            slots.Add(new TimeSlotDto(
                label,
                startStr,
                endStr,
                booked,
                department.MaxTokensPerSlot,
                remaining,
                remaining > 0
            ));

            current = next;
        }

        return new DepartmentSlotsResponse(
            department.Id,
            department.Name,
            department.DoctorName,
            department.RoomNumber,
            date.ToString("yyyy-MM-dd"),
            slots
        );
    }

    public async Task<(TokenDto? Token, string? Error)> CreateTokenAsync(CreateTokenRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.FullName) || request.FullName.Trim().Length < 2)
            return (null, "Please provide a valid full name.");

        if (string.IsNullOrWhiteSpace(request.FatherName) || request.FatherName.Trim().Length < 2)
            return (null, "Please provide a valid father's name.");

        if (request.Age < 1 || request.Age > 120)
            return (null, "Age must be between 1 and 120.");

        if (!IsValidCnic(request.Cnic))
            return (null, "CNIC must contain 13 digits (e.g., 17301-1234567-1).");

        if (!IsValidPhone(request.PhoneNumber))
            return (null, "Phone number must contain 10 to 13 digits (e.g., 0300-1234567).");

        var date = ParseDateOrToday(request.AppointmentDate);
        if (date < DateOnly.FromDateTime(DateTime.Now).AddDays(-1))
            return (null, "Appointment date cannot be in the past.");

        var department = await _db.Departments.FirstOrDefaultAsync(d => d.Id == request.DepartmentId && d.IsActive);
        if (department is null)
            return (null, "Selected department was not found.");

        var slotsResponse = await GetAvailableSlotsAsync(department.Id, date);
        var matchedSlot = slotsResponse?.Slots.FirstOrDefault(s =>
            string.Equals(s.Label, request.TimeSlot.Trim(), StringComparison.OrdinalIgnoreCase)
            || string.Equals(s.StartTime, request.TimeSlot.Trim(), StringComparison.OrdinalIgnoreCase)
            || s.Label.StartsWith(request.TimeSlot.Trim(), StringComparison.OrdinalIgnoreCase));

        if (matchedSlot is null)
            return (null, $"Invalid time slot '{request.TimeSlot}' for {department.Name}.");

        if (!matchedSlot.IsAvailable)
            return (null, $"Time slot '{matchedSlot.Label}' is already full. Please select another slot.");

        var normalizedCnic = NormalizeCnic(request.Cnic);
        var normalizedPhone = NormalizePhone(request.PhoneNumber);

        await using var transaction = await _db.Database.BeginTransactionAsync();

        var patient = await _db.Patients.FirstOrDefaultAsync(p => p.Cnic == normalizedCnic);
        if (patient is null)
        {
            patient = new Patient
            {
                FullName = request.FullName.Trim(),
                FatherName = request.FatherName.Trim(),
                Age = request.Age,
                Cnic = normalizedCnic,
                PhoneNumber = normalizedPhone,
                CreatedAt = DateTime.UtcNow
            };
            _db.Patients.Add(patient);
        }
        else
        {
            patient.FullName = request.FullName.Trim();
            patient.FatherName = request.FatherName.Trim();
            patient.Age = request.Age;
            patient.PhoneNumber = normalizedPhone;
        }
        await _db.SaveChangesAsync();

        var maxSeq = await _db.Tokens
            .Where(t => t.DepartmentId == department.Id && t.AppointmentDate == date)
            .Select(t => (int?)t.SequenceNumber)
            .MaxAsync() ?? 0;

        var nextSeq = maxSeq + 1;
        var tokenNumber = $"{department.Code}-{nextSeq:D3}";

        var token = new HospitalToken
        {
            TokenNumber = tokenNumber,
            SequenceNumber = nextSeq,
            AppointmentDate = date,
            TimeSlot = matchedSlot.Label,
            Status = TokenStatus.Waiting,
            Source = string.IsNullOrWhiteSpace(request.Source) ? "Form" : request.Source.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            DepartmentId = department.Id,
            PatientId = patient.Id,
            CreatedAt = DateTime.UtcNow
        };

        _db.Tokens.Add(token);
        await _db.SaveChangesAsync();
        await transaction.CommitAsync();

        token.Department = department;
        token.Patient = patient;

        return (MapToDto(token), null);
    }

    public static TokenDto MapToDto(HospitalToken t) => new(
        t.Id,
        t.TokenNumber,
        t.SequenceNumber,
        t.AppointmentDate.ToString("yyyy-MM-dd"),
        t.TimeSlot,
        t.Status.ToString(),
        t.Source,
        t.Notes,
        t.CreatedAt,
        t.DepartmentId,
        t.Department.Code,
        t.Department.Name,
        t.Department.DoctorName,
        t.Department.RoomNumber,
        t.PatientId,
        t.Patient.FullName,
        t.Patient.FatherName,
        t.Patient.Age,
        t.Patient.Cnic,
        t.Patient.PhoneNumber
    );
}
