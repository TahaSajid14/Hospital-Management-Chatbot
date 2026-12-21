using HMC_.net.Models;
using Microsoft.EntityFrameworkCore;

namespace HMC_.net.Data;

public class HospitalDbContext : DbContext
{
    public HospitalDbContext(DbContextOptions<HospitalDbContext> options) : base(options)
    {
    }

    public DbSet<Department> Departments => Set<Department>();
    public DbSet<Patient> Patients => Set<Patient>();
    public DbSet<HospitalToken> Tokens => Set<HospitalToken>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Department>(entity =>
        {
            entity.HasKey(d => d.Id);
            entity.Property(d => d.Code).HasMaxLength(10).IsRequired();
            entity.Property(d => d.Name).HasMaxLength(100).IsRequired();
            entity.Property(d => d.DoctorName).HasMaxLength(120).IsRequired();
            entity.Property(d => d.RoomNumber).HasMaxLength(30).IsRequired();
            entity.Property(d => d.Description).HasMaxLength(300);
            entity.HasIndex(d => d.Code).IsUnique();
        });

        modelBuilder.Entity<Patient>(entity =>
        {
            entity.HasKey(p => p.Id);
            entity.Property(p => p.FullName).HasMaxLength(120).IsRequired();
            entity.Property(p => p.FatherName).HasMaxLength(120).IsRequired();
            entity.Property(p => p.Cnic).HasMaxLength(20).IsRequired();
            entity.Property(p => p.PhoneNumber).HasMaxLength(25).IsRequired();
            entity.HasIndex(p => p.Cnic);
        });

        modelBuilder.Entity<HospitalToken>(entity =>
        {
            entity.HasKey(t => t.Id);
            entity.Property(t => t.TokenNumber).HasMaxLength(30).IsRequired();
            entity.Property(t => t.TimeSlot).HasMaxLength(40).IsRequired();
            entity.Property(t => t.Source).HasMaxLength(20).IsRequired();
            entity.Property(t => t.Notes).HasMaxLength(300);
            entity.Property(t => t.Status).HasConversion<string>().HasMaxLength(20);

            entity.HasIndex(t => new { t.TokenNumber, t.AppointmentDate }).IsUnique();
            entity.HasIndex(t => new { t.DepartmentId, t.AppointmentDate, t.TimeSlot });

            entity.HasOne(t => t.Department)
                .WithMany(d => d.Tokens)
                .HasForeignKey(t => t.DepartmentId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(t => t.Patient)
                .WithMany(p => p.Tokens)
                .HasForeignKey(t => t.PatientId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }
}
