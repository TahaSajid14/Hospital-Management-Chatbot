const {
  getTodayISO,
  addDaysISO,
  normalizeCnic,
  isValidCnic,
  normalizePhone,
  isValidPhone,
  parseDateOrToday,
  getDepartmentsDto,
  getSlotsForDepartment,
  createToken,
  getGroqKey,
  getGroqModel,
} = require('./_store');

function clean(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || s.toLowerCase() === 'null') return null;
  return s;
}

function isComplete(d) {
  return Boolean(
    d.fullName &&
      d.fatherName &&
      d.age >= 1 &&
      d.age <= 120 &&
      d.cnic &&
      isValidCnic(d.cnic) &&
      d.phoneNumber &&
      isValidPhone(d.phoneNumber) &&
      d.departmentId &&
      d.appointmentDate &&
      d.timeSlot
  );
}

function buildSuggestions(draft, departments, today, tomorrow) {
  if (!draft.departmentId) {
    return departments.map((d) => ({
      label: d.name,
      value: `I need a token for ${d.name}`,
      kind: 'department',
    }));
  }
  if (!draft.appointmentDate) {
    return [
      { label: `Today (${today})`, value: today, kind: 'date' },
      { label: `Tomorrow (${tomorrow})`, value: tomorrow, kind: 'date' },
    ];
  }
  if (!draft.timeSlot) {
    const slotRes = getSlotsForDepartment(draft.departmentId, parseDateOrToday(draft.appointmentDate));
    if (slotRes) {
      return slotRes.slots
        .filter((s) => s.isAvailable)
        .slice(0, 8)
        .map((s) => ({ label: s.label, value: s.label, kind: 'slot' }));
    }
  }
  if (isComplete(draft)) {
    return [{ label: 'Confirm & Generate Token', value: 'Confirm & Generate Token', kind: 'action' }];
  }
  return [];
}

function parseStructuredReply(content) {
  if (!content || !content.trim()) return { reply: null, extracted: null, confirmed: false };
  const trimmed = content.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {}
    }
    return { reply: trimmed, extracted: null, confirmed: false };
  }
}

async function callGroq(apiKey, model, messages, useJsonMode) {
  const payload = {
    model,
    messages,
    temperature: 0.2,
    max_tokens: 1200,
    ...(useJsonMode ? { response_format: { type: 'json_object' } } : {}),
  };

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  return { ok: res.ok, status: res.status, body: text };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed.' });
  }

  const reqBody = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  const draft = reqBody.draft || {
    fullName: null,
    fatherName: null,
    age: null,
    cnic: null,
    phoneNumber: null,
    departmentId: null,
    departmentName: null,
    appointmentDate: null,
    timeSlot: null,
    notes: null,
  };

  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const departments = getDepartmentsDto(today);
  const apiKey = getGroqKey();

  if (!apiKey) {
    return res.status(200).json({
      reply:
        'The Groq AI chatbot is not configured yet. Please add `GROQ_API_KEY` in your Vercel Project Environment Variables and redeploy. You can still book a token using the **Quick Book** tab!',
      draft,
      readyToConfirm: false,
      isConfigured: false,
      model: null,
      suggestions: departments.map((d) => ({ label: d.name, value: d.name, kind: 'department' })),
      generatedToken: null,
    });
  }

  const activeSlots = draft.departmentId
    ? getSlotsForDepartment(draft.departmentId, parseDateOrToday(draft.appointmentDate))
    : null;

  const deptList = departments
    .map(
      (d) =>
        `- ID ${d.id}: ${d.name} (Code: ${d.code}) | ${d.doctorName} | ${d.roomNumber} | Timings: ${d.timings} | ${d.description}`
    )
    .join('\n');

  const slotInfo = activeSlots
    ? `Available slots for ${activeSlots.departmentName} on ${activeSlots.date}:\n` +
      activeSlots.slots
        .filter((s) => s.isAvailable)
        .slice(0, 16)
        .map((s) => `${s.label} (${s.remaining} left)`)
        .join(', ')
    : 'No department selected yet.';

  const systemPrompt = `You are the friendly AI Hospital Reception Assistant for HMC (Hospital Token Management System).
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
1. Today's date is ${today}. Tomorrow is ${tomorrow}.
2. Required fields: Full Name, Father's Name, Age (1-120), CNIC (13 digits, e.g., 17301-1234567-1), Phone Number (e.g., 0300-1234567), Department, Appointment Date, Available Time Slot.
3. Ask for only 1 to 2 missing details at a time.
4. Recommend matching departments for symptoms. Do not diagnose or prescribe.
5. Never invent doctors, rooms, or time slots.
6. Once ALL required fields are collected, summarize them and ask for confirmation.
7. Set "confirmed": true ONLY when all required fields are collected AND the user explicitly confirms.

Available Departments:
${deptList}

Current Draft Already Collected:
${JSON.stringify(draft)}

${slotInfo}`;

  const groqMessages = [{ role: 'system', content: systemPrompt }];
  const history = (reqBody.messages || []).filter((m) => m?.content).slice(-16);

  for (const m of history) {
    const isAssistant = String(m.role).toLowerCase() === 'assistant';
    groqMessages.push({
      role: isAssistant ? 'assistant' : 'user',
      content: isAssistant
        ? JSON.stringify({ reply: m.content, extracted: {}, confirmed: false })
        : m.content,
    });
  }

  const model = getGroqModel();
  let assistantContent = '{}';
  try {
    let result = await callGroq(apiKey, model, groqMessages, true);
    if (!result.ok && result.status === 400 && result.body.toLowerCase().includes('json_validate_failed')) {
      result = await callGroq(apiKey, model, groqMessages, false);
    }
    if (!result.ok) {
      return res.status(200).json({
        reply: `I couldn't reach the Groq AI service right now (HTTP ${result.status}). Please verify your \`GROQ_API_KEY\` and model \`${model}\`, or use the **Quick Book** tab.`,
        draft,
        readyToConfirm: isComplete(draft),
        isConfigured: true,
        model,
        suggestions: buildSuggestions(draft, departments, today, tomorrow),
        generatedToken: null,
      });
    }
    const parsedBody = JSON.parse(result.body);
    assistantContent = parsedBody.choices?.[0]?.message?.content || '{}';
  } catch {
    return res.status(200).json({
      reply: 'Sorry, I ran into a network error while contacting Groq AI. Please try again in a moment.',
      draft,
      readyToConfirm: isComplete(draft),
      isConfigured: true,
      model,
      suggestions: buildSuggestions(draft, departments, today, tomorrow),
      generatedToken: null,
    });
  }

  const parsed = parseStructuredReply(assistantContent);
  const ext = parsed.extracted || {};

  let deptId = ext.departmentId ?? draft.departmentId;
  let deptName = clean(ext.departmentName) ?? draft.departmentName;
  let matchedDept = deptId ? departments.find((d) => d.id === Number(deptId)) : null;
  if (!matchedDept && deptName) {
    matchedDept = departments.find(
      (d) =>
        d.name.toLowerCase().includes(deptName.toLowerCase()) ||
        deptName.toLowerCase().includes(d.name.toLowerCase()) ||
        d.code.toLowerCase() === deptName.toLowerCase()
    );
  }
  if (matchedDept) {
    deptId = matchedDept.id;
    deptName = matchedDept.name;
  }

  let apptDate = draft.appointmentDate;
  const rawDate = clean(ext.appointmentDate);
  if (rawDate) {
    if (rawDate.toLowerCase() === 'today') apptDate = today;
    else if (rawDate.toLowerCase() === 'tomorrow') apptDate = tomorrow;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) apptDate = rawDate;
  }

  const cnicRaw = clean(ext.cnic) ?? draft.cnic;
  const phoneRaw = clean(ext.phoneNumber) ?? draft.phoneNumber;
  const ageVal = ext.age >= 1 && ext.age <= 120 ? Number(ext.age) : draft.age;

  let updatedDraft = {
    fullName: clean(ext.fullName) ?? draft.fullName,
    fatherName: clean(ext.fatherName) ?? draft.fatherName,
    age: ageVal,
    cnic: cnicRaw && isValidCnic(cnicRaw) ? normalizeCnic(cnicRaw) : cnicRaw,
    phoneNumber: phoneRaw && isValidPhone(phoneRaw) ? normalizePhone(phoneRaw) : phoneRaw,
    departmentId: deptId,
    departmentName: deptName,
    appointmentDate: apptDate,
    timeSlot: clean(ext.timeSlot) ?? draft.timeSlot,
    notes: clean(ext.notes) ?? draft.notes,
  };

  if (updatedDraft.departmentId && updatedDraft.timeSlot) {
    const slotRes = getSlotsForDepartment(updatedDraft.departmentId, parseDateOrToday(updatedDraft.appointmentDate));
    const exact = slotRes?.slots.find(
      (s) =>
        s.isAvailable &&
        (s.label.toLowerCase() === updatedDraft.timeSlot.toLowerCase() ||
          s.startTime.toLowerCase() === updatedDraft.timeSlot.toLowerCase() ||
          s.label.toLowerCase().startsWith(updatedDraft.timeSlot.toLowerCase()))
    );
    if (exact) updatedDraft.timeSlot = exact.label;
  }

  let ready = isComplete(updatedDraft);
  let reply = clean(parsed.reply) || 'Could you please share your details so I can help book your hospital token?';
  let generatedToken = null;

  const lastUser = [...(reqBody.messages || [])]
    .reverse()
    .find((m) => String(m.role).toLowerCase() === 'user')?.content || '';
  const explicitConfirm =
    Boolean(parsed.confirmed) ||
    /confirm\s*&\s*generate/i.test(lastUser) ||
    /^(confirm|yes confirm)$/i.test(lastUser.trim());

  if (explicitConfirm && ready) {
    const { token, error } = createToken({
      ...updatedDraft,
      appointmentDate: updatedDraft.appointmentDate || today,
      source: 'Chatbot',
    });
    if (token) {
      generatedToken = token;
      reply =
        `Your token **${token.tokenNumber}** has been generated successfully!\n\n` +
        `Please arrive at **${token.roomNumber}** (${token.departmentName}, ${token.doctorName}) ` +
        `around **${token.timeSlot}** on **${token.appointmentDate}**. You can print your slip below.`;
      updatedDraft = {
        fullName: null,
        fatherName: null,
        age: null,
        cnic: null,
        phoneNumber: null,
        departmentId: null,
        departmentName: null,
        appointmentDate: null,
        timeSlot: null,
        notes: null,
      };
      ready = false;
    } else {
      reply = `I couldn't generate the token yet: ${error} Please update that detail and confirm again.`;
    }
  }

  res.status(200).json({
    reply,
    draft: updatedDraft,
    readyToConfirm: ready,
    isConfigured: true,
    model,
    suggestions: generatedToken
      ? [{ label: 'Book Another Token', value: 'I want to book another token', kind: 'action' }]
      : buildSuggestions(updatedDraft, departments, today, tomorrow),
    generatedToken,
  });
};
