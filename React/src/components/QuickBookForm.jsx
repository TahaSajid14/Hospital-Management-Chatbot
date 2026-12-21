import { useEffect, useState } from 'react';
import { AlertTriangle, Calendar, Clock, TicketPlus } from 'lucide-react';
import { api, getTodayISO } from '../api';
import TokenSlip from './TokenSlip';

export default function QuickBookForm({ departments, onTokenCreated }) {
  const [form, setForm] = useState({
    fullName: '',
    fatherName: '',
    age: '',
    cnic: '',
    phoneNumber: '',
    departmentId: departments[0]?.id || '',
    appointmentDate: getTodayISO(),
    timeSlot: '',
    notes: '',
  });
  const [slotsState, setSlotsState] = useState({ key: '', slots: [], loading: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdToken, setCreatedToken] = useState(null);

  const selectedDeptId = form.departmentId || departments[0]?.id || '';
  const slotKey = selectedDeptId && form.appointmentDate ? `${selectedDeptId}:${form.appointmentDate}` : '';
  const slots = slotsState.key === slotKey ? slotsState.slots : [];
  const loadingSlots = Boolean(slotKey) && slotsState.key !== slotKey;

  useEffect(() => {
    if (!slotKey) return;
    let active = true;
    api
      .getSlots(selectedDeptId, form.appointmentDate)
      .then((res) => {
        if (!active) return;
        const list = res?.slots || [];
        setSlotsState({ key: slotKey, slots: list, loading: false });
        setForm((f) => {
          const stillOpen = list.find((s) => s.label === f.timeSlot && s.isAvailable);
          if (stillOpen) return f;
          const firstOpen = list.find((s) => s.isAvailable);
          return { ...f, timeSlot: firstOpen?.label || '' };
        });
      })
      .catch((err) => {
        if (!active) return;
        setSlotsState({ key: slotKey, slots: [], loading: false });
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [slotKey, selectedDeptId, form.appointmentDate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const token = await api.createToken({
        fullName: form.fullName,
        fatherName: form.fatherName,
        age: Number(form.age),
        cnic: form.cnic,
        phoneNumber: form.phoneNumber,
        departmentId: Number(selectedDeptId),
        appointmentDate: form.appointmentDate,
        timeSlot: form.timeSlot,
        notes: form.notes,
        source: 'Form',
      });
      setCreatedToken(token);
      if (onTokenCreated) onTokenCreated(token);
      // Reload slots so remaining seat count updates immediately.
      const updated = await api.getSlots(selectedDeptId, form.appointmentDate);
      setSlotsState({ key: slotKey, slots: updated?.slots || [], loading: false });
    } catch (err) {
      setError(err.message || 'Could not generate token.');
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setCreatedToken(null);
    setForm((f) => ({
      ...f,
      fullName: '',
      fatherName: '',
      age: '',
      cnic: '',
      phoneNumber: '',
      notes: '',
    }));
  }

  const selectedDept = departments.find((d) => Number(d.id) === Number(selectedDeptId));

  return (
    <div>
      <div className="section-header no-print">
        <h2>Quick Token Booking</h2>
        <p>Fill in patient details, pick a department, and reserve an available time slot.</p>
      </div>

      <div className="book-grid">
        <form className="card form-card no-print" onSubmit={handleSubmit}>
          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 16 }}>
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <div className="form-grid">
            <div className="field">
              <label htmlFor="qb-name">Full Name *</label>
              <input
                id="qb-name"
                required
                placeholder="e.g., Ali Hassan"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="qb-father">Father&apos;s Name *</label>
              <input
                id="qb-father"
                required
                placeholder="e.g., Muhammad Hassan"
                value={form.fatherName}
                onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="qb-age">Age (Years) *</label>
              <input
                id="qb-age"
                type="number"
                min={1}
                max={120}
                required
                placeholder="e.g., 28"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
              />
            </div>

            <div className="field">
              <label htmlFor="qb-phone">Phone Number *</label>
              <input
                id="qb-phone"
                required
                placeholder="0300-1234567"
                value={form.phoneNumber}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
              />
            </div>

            <div className="field full">
              <label htmlFor="qb-cnic">CNIC Number *</label>
              <input
                id="qb-cnic"
                required
                placeholder="17301-1234567-1"
                value={form.cnic}
                onChange={(e) => setForm({ ...form, cnic: e.target.value })}
              />
              <span className="field-hint">13 digits (with or without dashes).</span>
            </div>

            <div className="field full">
              <label>Select Department *</label>
              <div className="dept-grid">
                {departments.map((d) => {
                  const selected = Number(d.id) === Number(selectedDeptId);
                  return (
                    <button
                      type="button"
                      key={d.id}
                      className={`dept-card ${selected ? 'selected' : ''}`}
                      onClick={() => setForm({ ...form, departmentId: d.id })}
                    >
                      <div className="dept-card-top">
                        <strong>{d.name}</strong>
                        <span className="dept-code">{d.code}</span>
                      </div>
                      <div className="dept-meta">
                        {d.doctorName} &bull; {d.roomNumber}
                      </div>
                      <div className="dept-meta">{d.timings}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="field full">
              <label htmlFor="qb-notes">Reason / Symptoms (Optional)</label>
              <input
                id="qb-notes"
                placeholder="e.g., Fever, routine checkup, follow-up"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: 18, padding: '12px 16px' }}
            disabled={submitting || !form.timeSlot}
          >
            <TicketPlus size={18} />
            {submitting ? 'Generating Token...' : 'Generate Hospital Token'}
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {createdToken && (
            <TokenSlip
              token={createdToken}
              extraAction={
                <button type="button" className="btn btn-secondary btn-sm" onClick={resetForm}>
                  Book Another
                </button>
              }
            />
          )}

          <div className="card form-card no-print">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Clock size={17} color="var(--primary)" />
                  Available Time Slots
                </h3>
                {selectedDept && (
                  <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {selectedDept.name} &bull; {selectedDept.doctorName}
                  </p>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={15} color="var(--text-muted)" />
                <input
                  type="date"
                  min={getTodayISO()}
                  value={form.appointmentDate}
                  onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
                  style={{
                    border: '1px solid var(--border-strong)',
                    borderRadius: 8,
                    padding: '6px 9px',
                    fontSize: '0.82rem',
                  }}
                />
              </div>
            </div>

            {loadingSlots ? (
              <div className="empty-state" style={{ padding: '26px 10px' }}>Loading live timings...</div>
            ) : slots.length === 0 ? (
              <div className="empty-state" style={{ padding: '26px 10px' }}>No slots available.</div>
            ) : (
              <div className="slots-grid">
                {slots.map((slot) => {
                  const selected = form.timeSlot === slot.label;
                  return (
                    <button
                      type="button"
                      key={slot.label}
                      disabled={!slot.isAvailable}
                      className={`slot-btn ${selected ? 'selected' : ''}`}
                      onClick={() => setForm({ ...form, timeSlot: slot.label })}
                    >
                      <span className="slot-label">{slot.label}</span>
                      <span className="slot-count">
                        {slot.isAvailable ? `${slot.remaining} of ${slot.capacity} left` : 'Full'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
