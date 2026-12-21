using HMC_.net.Models;
using Microsoft.EntityFrameworkCore;

namespace HMC_.net.Data;

public static class DbInitializer
{
    public static async Task InitializeAsync(IServiceProvider serviceProvider, ILogger logger)
    {
        const int maxRetries = 10;
        for (var attempt = 1; attempt <= maxRetries; attempt++)
        {
            try
            {
                using var scope = serviceProvider.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<HospitalDbContext>();

                await db.Database.EnsureCreatedAsync();

                if (!await db.Departments.AnyAsync())
                {
                    var departments = new List<Department>
                    {
                        new()
                        {
                            Code = "GM",
                            Name = "General Medicine",
                            DoctorName = "Dr. Ahmed Khan",
                            RoomNumber = "Room 101",
                            Description = "Fever, flu, routine checkups, blood pressure & general consultations.",
                            StartHour = 9,
                            EndHour = 21,
                            SlotMinutes = 30,
                            MaxTokensPerSlot = 4
                        },
                        new()
                        {
                            Code = "CD",
                            Name = "Cardiology",
                            DoctorName = "Dr. Sana Tariq",
                            RoomNumber = "Room 204",
                            Description = "Heart health, ECG, chest pain, and hypertension care.",
                            StartHour = 9,
                            EndHour = 20,
                            SlotMinutes = 30,
                            MaxTokensPerSlot = 3
                        },
                        new()
                        {
                            Code = "OR",
                            Name = "Orthopedics",
                            DoctorName = "Dr. Bilal Qureshi",
                            RoomNumber = "Room 112",
                            Description = "Bone, joint, back pain, fractures, and sports injuries.",
                            StartHour = 10,
                            EndHour = 21,
                            SlotMinutes = 30,
                            MaxTokensPerSlot = 3
                        },
                        new()
                        {
                            Code = "PD",
                            Name = "Pediatrics",
                            DoctorName = "Dr. Ayesha Malik",
                            RoomNumber = "Room 105",
                            Description = "Child healthcare, vaccinations, and infant consultations.",
                            StartHour = 9,
                            EndHour = 21,
                            SlotMinutes = 30,
                            MaxTokensPerSlot = 4
                        },
                        new()
                        {
                            Code = "DR",
                            Name = "Dermatology",
                            DoctorName = "Dr. Usman Raza",
                            RoomNumber = "Room 208",
                            Description = "Skin allergies, rashes, acne, hair, and nail care.",
                            StartHour = 10,
                            EndHour = 20,
                            SlotMinutes = 30,
                            MaxTokensPerSlot = 3
                        },
                        new()
                        {
                            Code = "EN",
                            Name = "ENT",
                            DoctorName = "Dr. Hina Shah",
                            RoomNumber = "Room 115",
                            Description = "Ear, nose, throat infections, sinus, and hearing checkups.",
                            StartHour = 9,
                            EndHour = 20,
                            SlotMinutes = 30,
                            MaxTokensPerSlot = 3
                        }
                    };

                    db.Departments.AddRange(departments);
                    await db.SaveChangesAsync();

                    // Seed a couple of sample tokens for today so the queue board looks populated on first run.
                    var today = DateOnly.FromDateTime(DateTime.Now);
                    var gm = departments[0];
                    var cd = departments[1];
                    var pd = departments[3];

                    var p1 = new Patient
                    {
                        FullName = "Ali Hassan",
                        FatherName = "Muhammad Hassan",
                        Age = 29,
                        Cnic = "17301-4589231-3",
                        PhoneNumber = "0300-5123456"
                    };
                    var p2 = new Patient
                    {
                        FullName = "Fatima Bibi",
                        FatherName = "Abdul Rehman",
                        Age = 46,
                        Cnic = "17301-8891204-2",
                        PhoneNumber = "0312-9988776"
                    };
                    var p3 = new Patient
                    {
                        FullName = "Hamza Afridi",
                        FatherName = "Tariq Afridi",
                        Age = 8,
                        Cnic = "17301-3344556-7",
                        PhoneNumber = "0333-4455667"
                    };

                    db.Patients.AddRange(p1, p2, p3);
                    await db.SaveChangesAsync();

                    db.Tokens.AddRange(
                        new HospitalToken
                        {
                            TokenNumber = "GM-001",
                            SequenceNumber = 1,
                            AppointmentDate = today,
                            TimeSlot = "10:00 AM - 10:30 AM",
                            Status = TokenStatus.Completed,
                            Source = "Form",
                            DepartmentId = gm.Id,
                            PatientId = p1.Id,
                            Notes = "Routine fever checkup"
                        },
                        new HospitalToken
                        {
                            TokenNumber = "CD-001",
                            SequenceNumber = 1,
                            AppointmentDate = today,
                            TimeSlot = "11:00 AM - 11:30 AM",
                            Status = TokenStatus.Waiting,
                            Source = "Chatbot",
                            DepartmentId = cd.Id,
                            PatientId = p2.Id,
                            Notes = "Blood pressure follow-up"
                        },
                        new HospitalToken
                        {
                            TokenNumber = "PD-001",
                            SequenceNumber = 1,
                            AppointmentDate = today,
                            TimeSlot = "06:00 PM - 06:30 PM",
                            Status = TokenStatus.Waiting,
                            Source = "Chatbot",
                            DepartmentId = pd.Id,
                            PatientId = p3.Id,
                            Notes = "Seasonal flu"
                        }
                    );

                    await db.SaveChangesAsync();
                    logger.LogInformation("Database initialized and seeded successfully.");
                }
                else
                {
                    logger.LogInformation("Database ready (existing data found).");
                }

                return;
            }
            catch (Exception ex) when (attempt < maxRetries)
            {
                logger.LogWarning(ex, "Database not ready yet (attempt {Attempt}/{Max}). Retrying in 2s...", attempt, maxRetries);
                await Task.Delay(2000);
            }
        }
    }
}
