import { Printer } from 'lucide-react';
import { statusBadgeMeta } from './statusMeta';

export default function TokenSlip({ token, onPrint, extraAction }) {
  if (!token) return null;
  const meta = statusBadgeMeta(token.status);
  const StatusIcon = meta.Icon;

  const handlePrint = () => {
    if (onPrint) {
      onPrint(token);
    } else {
      window.print();
    }
  };

  return (
    <div className="token-slip">
      <div className="token-slip-head">
        <div>
          <div className="token-slip-brand">HMC Hospital OPD Token</div>
          <div className="token-number-big">{token.tokenNumber}</div>
        </div>
        <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          <span className={`badge ${meta.className}`}>
            <StatusIcon size={13} />
            {meta.label}
          </span>
          <span className="badge badge-source">Via {token.source}</span>
        </div>
      </div>

      <div className="token-slip-grid">
        <div className="token-slip-field">
          <span>Patient Name</span>
          <strong>{token.fullName}</strong>
        </div>
        <div className="token-slip-field">
          <span>Father&apos;s Name</span>
          <strong>{token.fatherName}</strong>
        </div>
        <div className="token-slip-field">
          <span>Age</span>
          <strong>{token.age} Years</strong>
        </div>
        <div className="token-slip-field">
          <span>CNIC</span>
          <strong>{token.cnic}</strong>
        </div>
        <div className="token-slip-field">
          <span>Phone Number</span>
          <strong>{token.phoneNumber}</strong>
        </div>
        <div className="token-slip-field">
          <span>Department</span>
          <strong>{token.departmentName}</strong>
        </div>
        <div className="token-slip-field">
          <span>Doctor &amp; Room</span>
          <strong>
            {token.doctorName} ({token.roomNumber})
          </strong>
        </div>
        <div className="token-slip-field">
          <span>Appointment Date</span>
          <strong>{token.appointmentDate}</strong>
        </div>
        <div className="token-slip-field" style={{ gridColumn: '1 / -1' }}>
          <span>Scheduled Timing</span>
          <strong style={{ color: 'var(--primary)', fontSize: '0.96rem' }}>{token.timeSlot}</strong>
        </div>
        {token.notes && (
          <div className="token-slip-field" style={{ gridColumn: '1 / -1' }}>
            <span>Notes</span>
            <strong>{token.notes}</strong>
          </div>
        )}
      </div>

      <div className="token-slip-actions no-print">
        <span style={{ fontSize: '0.75rem', color: 'var(--text-soft)' }}>
          Please arrive 10 minutes before your slot.
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          {extraAction}
          <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint}>
            <Printer size={14} />
            Print Slip
          </button>
        </div>
      </div>
    </div>
  );
}
