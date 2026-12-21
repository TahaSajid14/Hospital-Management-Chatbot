import { CheckCircle2, Clock, Stethoscope, XCircle } from 'lucide-react';

export function statusBadgeMeta(status) {
  switch ((status || '').toLowerCase()) {
    case 'inprogress':
      return { label: 'In Progress', className: 'badge-inprogress', Icon: Stethoscope };
    case 'completed':
      return { label: 'Completed', className: 'badge-completed', Icon: CheckCircle2 };
    case 'cancelled':
      return { label: 'Cancelled', className: 'badge-cancelled', Icon: XCircle };
    default:
      return { label: 'Waiting', className: 'badge-waiting', Icon: Clock };
  }
}
