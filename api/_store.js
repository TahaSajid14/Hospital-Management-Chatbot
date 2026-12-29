// Shared in-memory store & helpers for Vercel serverless demo deployment.
// Note: Full persistent PostgreSQL + .NET 10 backend lives in /HMC .net for Docker/local use.

function getTodayISO() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysISO(iso, days) {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatHour12(hour, minute = 0) {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${String(h12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${suffix}`;
}

function formatTimings(dept) {
  return `${formatHour12(dept.startHour)} - ${formatHour12(dept.endHour)}`;
}

function normalizeCnic(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 13) {
    return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
  }
  return String(raw || '').trim();
}

function isValidCnic(raw) {
  return String(raw || '').replace(/\D/g, '').length === 13;
}

function normalizePhone(raw) {
  const cleaned = String(raw || '').replace(/[^\d+]/g, '');
  if (cleaned.startsWith('03') && cleaned.length === 11) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
  }
  return cleaned;
}

function isValidPhone(raw) {
  const len = String(raw || '').replace(/\D/g, '').length;
  return len >= 10 && len <= 13;
}

function parseDateOrToday(raw) {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(String(raw).trim())) {
    return String(raw).trim();
  }
  return getTodayISO();
}

function initStore() {
  if (!globalThis.__hmcStore) {
    const today = getTodayISO();
    const departments = [
      {
        id: 1,
        code: 'GM',
        name: 'General Medicine',
        doctorName: 'Dr. Ahmed Khan',
        roomNumber: 'Room 101',
        description: 'Fever, flu, routine checkups, blood pressure & general consultations.',
        startHour: 9,
        endHour: 21,
        slotMinutes: 30,
        maxTokensPerSlot: 4,
      },
      {
        id: 2,
        code: 'CD',
        name: 'Cardiology',
        doctorName: 'Dr. Sana Tariq',
        roomNumber: 'Room 204',
        description: 'Heart health, ECG, chest pain, and hypertension care.',
        startHour: 9,
        endHour: 20,
        slotMinutes: 30,
        maxTokensPerSlot: 3,
      },
      {
        id: 3,
        code: 'OR',
        name: 'Orthopedics',
        doctorName: 'Dr. Bilal Qureshi',
        roomNumber: 'Room 112',
        description: 'Bone, joint, back pain, fractures, and sports injuries.',
        startHour: 10,
        endHour: 21,
        slotMinutes: 30,
        maxTokensPerSlot: 3,
      },
      {
        id: 4,
        code: 'PD',
        name: 'Pediatrics',
        doctorName: 'Dr. Ayesha Malik',
        roomNumber: 'Room 105',
        description: 'Child healthcare, vaccinations, and infant consultations.',
        startHour: 9,
        endHour: 21,
        slotMinutes: 30,
        maxTokensPerSlot: 4,
      },
      {
        id: 5,
        code: 'DR',
        name: 'Dermatology',
        doctorName: 'Dr. Usman Raza',
        roomNumber: 'Room 208',
        description: 'Skin allergies, rashes, acne, hair, and nail care.',
        startHour: 10,
        endHour: 20,
        slotMinutes: 30,
        maxTokensPerSlot: 3,
      },
      {
        id: 6,
        code: 'EN',
        name: 'ENT',
        doctorName: 'Dr. Hina Shah',
        roomNumber: 'Room 115',
        description: 'Ear, nose, throat infections, sinus, and hearing checkups.',
        startHour: 9,
        endHour: 20,
        slotMinutes: 30,
        maxTokensPerSlot: 3,
      },
    ];

    const patients = [
      { id: 1, fullName: 'Ali Hassan', fatherName: 'Muhammad Hassan', age: 29, cnic: '17301-4589231-3', phoneNumber: '0300-5123456' },
      { id: 2, fullName: 'Fatima Bibi', fatherName: 'Abdul Rehman', age: 46, cnic: '17301-8891204-2', phoneNumber: '0312-9988776' },
      { id: 3, fullName: 'Hamza Afridi', fatherName: 'Tariq Afridi', age: 8, cnic: '17301-3344556-7', phoneNumber: '0333-4455667' },
    ];

    const tokens = [
      {
        id: 1,
        tokenNumber: 'GM-001',
        sequenceNumber: 1,
        appointmentDate: today,
        timeSlot: '10:00 AM - 10:30 AM',
        status: 'Completed',
        source: 'Form',
        notes: 'Routine fever checkup',
        createdAt: new Date().toISOString(),
        departmentId: 1,
        patientId: 1,
      },
      {
        id: 2,
        tokenNumber: 'CD-001',
        sequenceNumber: 1,
        appointmentDate: today,
        timeSlot: '11:00 AM - 11:30 AM',
        status: 'Waiting',
        source: 'Chatbot',
        notes: 'Blood pressure follow-up',
        createdAt: new Date().toISOString(),
        departmentId: 2,
        patientId: 2,
      },
      {
        id: 3,
        tokenNumber: 'PD-001',
        sequenceNumber: 1,
        appointmentDate: today,
        timeSlot: '06:00 PM - 06:30 PM',
        status: 'Waiting',
        source: 'Chatbot',
        notes: 'Seasonal flu',
        createdAt: new Date().toISOString(),
        departmentId: 4,
        patientId: 3,
      },
    ];

    globalThis.__hmcStore = {
      departments,
      patients,
      tokens,
      nextPatientId: 4,
      nextTokenId: 4,
    };
  }
  return globalThis.__hmcStore;
}

function mapTokenDto(store, t) {
  const d = store.departments.find((x) => x.id === t.departmentId);
  const p = store.patients.find((x) => x.id === t.patientId);
  return {
    id: t.id,
    tokenNumber: t.tokenNumber,
    sequenceNumber: t.sequenceNumber,
    appointmentDate: t.appointmentDate,
    timeSlot: t.timeSlot,
    status: t.status,
    source: t.source,
    notes: t.notes,
    createdAt: t.createdAt,
    departmentId: d.id,
    departmentCode: d.code,
    departmentName: d.name,
    doctorName: d.doctorName,
    roomNumber: d.roomNumber,
    patientId: p.id,
    fullName: p.fullName,
    fatherName: p.fatherName,
    age: p.age,
    cnic: p.cnic,
    phoneNumber: p.phoneNumber,
  };
}

function getDepartmentsDto(date) {
  const store = initStore();
  const target = parseDateOrToday(date);
  return store.departments.map((d) => {
    const dt = store.tokens.filter(
      (t) => t.departmentId === d.id && t.appointmentDate === target && t.status !== 'Cancelled'
    );
    return {
      id: d.id,
      code: d.code,
      name: d.name,
      doctorName: d.doctorName,
      roomNumber: d.roomNumber,
      description: d.description,
      timings: formatTimings(d),
      slotMinutes: d.slotMinutes,
      maxTokensPerSlot: d.maxTokensPerSlot,
      todayTokens: dt.length,
      todayWaiting: dt.filter((t) => t.status === 'Waiting' || t.status === 'InProgress').length,
    };
  });
}

function getSlotsForDepartment(departmentId, date) {
  const store = initStore();
  const d = store.departments.find((x) => x.id === Number(departmentId));
  if (!d) return null;

  const target = parseDateOrToday(date);
  const booked = {};
  for (const t of store.tokens) {
    if (t.departmentId === d.id && t.appointmentDate === target && t.status !== 'Cancelled') {
      booked[t.timeSlot] = (booked[t.timeSlot] || 0) + 1;
    }
  }

  const slots = [];
  let mins = d.startHour * 60;
  const endMins = d.endHour * 60;
  while (mins + d.slotMinutes <= endMins) {
    const nextMins = mins + d.slotMinutes;
    const startTime = formatHour12(Math.floor(mins / 60), mins % 60);
    const endTime = formatHour12(Math.floor(nextMins / 60), nextMins % 60);
    const label = `${startTime} - ${endTime}`;
    const count = booked[label] || 0;
    const remaining = Math.max(0, d.maxTokensPerSlot - count);
    slots.push({
      label,
      startTime,
      endTime,
      booked: count,
      capacity: d.maxTokensPerSlot,
      remaining,
      isAvailable: remaining > 0,
    });
    mins = nextMins;
  }

  return {
    departmentId: d.id,
    departmentName: d.name,
    doctorName: d.doctorName,
    roomNumber: d.roomNumber,
    date: target,
    slots,
  };
}

function createToken(body) {
  const store = initStore();
  const fullName = String(body.fullName || '').trim();
  const fatherName = String(body.fatherName || '').trim();
  const age = Number(body.age);
  const cnicRaw = String(body.cnic || '').trim();
  const phoneRaw = String(body.phoneNumber || '').trim();
  const departmentId = Number(body.departmentId);
  const date = parseDateOrToday(body.appointmentDate);
  const timeSlotRaw = String(body.timeSlot || '').trim();

  if (fullName.length < 2) return { error: 'Please provide a valid full name.' };
  if (fatherName.length < 2) return { error: "Please provide a valid father's name." };
  if (!Number.isFinite(age) || age < 1 || age > 120) return { error: 'Age must be between 1 and 120.' };
  if (!isValidCnic(cnicRaw)) return { error: 'CNIC must contain 13 digits (e.g., 17301-1234567-1).' };
  if (!isValidPhone(phoneRaw)) return { error: 'Phone number must contain 10 to 13 digits (e.g., 0300-1234567).' };

  const dept = store.departments.find((d) => d.id === departmentId);
  if (!dept) return { error: 'Selected department was not found.' };

  const slotsRes = getSlotsForDepartment(dept.id, date);
  const matched = slotsRes.slots.find(
    (s) =>
      s.label.toLowerCase() === timeSlotRaw.toLowerCase() ||
      s.startTime.toLowerCase() === timeSlotRaw.toLowerCase() ||
      s.label.toLowerCase().startsWith(timeSlotRaw.toLowerCase())
  );
  if (!matched) return { error: `Invalid time slot '${timeSlotRaw}' for ${dept.name}.` };
  if (!matched.isAvailable) return { error: `Time slot '${matched.label}' is already full.` };

  const cnic = normalizeCnic(cnicRaw);
  const phoneNumber = normalizePhone(phoneRaw);

  let patient = store.patients.find((p) => p.cnic === cnic);
  if (!patient) {
    patient = { id: store.nextPatientId++, fullName, fatherName, age, cnic, phoneNumber };
    store.patients.push(patient);
  } else {
    patient.fullName = fullName;
    patient.fatherName = fatherName;
    patient.age = age;
    patient.phoneNumber = phoneNumber;
  }

  const maxSeq = store.tokens
    .filter((t) => t.departmentId === dept.id && t.appointmentDate === date)
    .reduce((acc, t) => Math.max(acc, t.sequenceNumber), 0);

  const sequenceNumber = maxSeq + 1;
  const tokenNumber = `${dept.code}-${String(sequenceNumber).padStart(3, '0')}`;

  const token = {
    id: store.nextTokenId++,
    tokenNumber,
    sequenceNumber,
    appointmentDate: date,
    timeSlot: matched.label,
    status: 'Waiting',
    source: body.source ? String(body.source).trim() : 'Form',
    notes: body.notes ? String(body.notes).trim() : null,
    createdAt: new Date().toISOString(),
    departmentId: dept.id,
    patientId: patient.id,
  };
  store.tokens.push(token);

  return { token: mapTokenDto(store, token) };
}

function getGroqKey() {
  const key = process.env.GROQ_API_KEY || '';
  if (!key.trim() || key.toLowerCase().includes('your_groq_api_key')) return null;
  return key.trim();
}

function getGroqModel() {
  const model = process.env.GROQ_MODEL || '';
  return model.trim() || 'openai/gpt-oss-120b';
}

module.exports = {
  getTodayISO,
  addDaysISO,
  normalizeCnic,
  isValidCnic,
  normalizePhone,
  isValidPhone,
  parseDateOrToday,
  initStore,
  mapTokenDto,
  getDepartmentsDto,
  getSlotsForDepartment,
  createToken,
  getGroqKey,
  getGroqModel,
};
