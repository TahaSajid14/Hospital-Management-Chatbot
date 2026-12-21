namespace HMC_.net.Models;

public enum TokenStatus
{
    Waiting = 0,
    InProgress = 1,
    Completed = 2,
    Cancelled = 3
}

public class Department
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;        // e.g., "GM", "CD"
    public string Name { get; set; } = string.Empty;        // e.g., "General Medicine"
    public string DoctorName { get; set; } = string.Empty;  // e.g., "Dr. Ahmed Khan"
    public string RoomNumber { get; set; } = string.Empty;  // e.g., "Room 101"
    public string Description { get; set; } = string.Empty;
    public int StartHour { get; set; } = 9;                 // 09:00
    public int EndHour { get; set; } = 21;                  // 21:00 (Morning + Evening OPD)
    public int SlotMinutes { get; set; } = 30;
    public int MaxTokensPerSlot { get; set; } = 4;
    public bool IsActive { get; set; } = true;

    public ICollection<HospitalToken> Tokens { get; set; } = new List<HospitalToken>();
}

public class Patient
{
    public int Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string FatherName { get; set; } = string.Empty;
    public int Age { get; set; }
    public string Cnic { get; set; } = string.Empty;        // Stored normalized: XXXXX-XXXXXXX-X
    public string PhoneNumber { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<HospitalToken> Tokens { get; set; } = new List<HospitalToken>();
}

public class HospitalToken
{
    public int Id { get; set; }
    public string TokenNumber { get; set; } = string.Empty; // e.g., "GM-001"
    public int SequenceNumber { get; set; }                 // 1, 2, 3... per dept per day
    public DateOnly AppointmentDate { get; set; }
    public string TimeSlot { get; set; } = string.Empty;    // e.g., "10:00 AM - 10:30 AM"
    public TokenStatus Status { get; set; } = TokenStatus.Waiting;
    public string? Notes { get; set; }
    public string Source { get; set; } = "Form";            // "Chatbot" or "Form"
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAt { get; set; }

    public int DepartmentId { get; set; }
    public Department Department { get; set; } = null!;

    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
}
