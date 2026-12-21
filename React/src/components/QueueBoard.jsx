import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Play,
  RefreshCw,
  Search,
  Stethoscope,
  Ticket,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api, getTodayISO } from '../api';
import { statusBadgeMeta } from './statusMeta';
import TokenSlip from './TokenSlip';

export default function QueueBoard({ departments, refreshTrigger }) {
  const [date, setDate] = useState(getTodayISO());
  const [departmentId, setDepartmentId] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [tokens, setTokens] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedToken, setSelectedToken] = useState(null);

  const fetchBoard = useCallback(async (params) => {
    const [tokenList, statsRes] = await Promise.all([
      api.getTokens(params),
      api.getStats(params.date),
    ]);
    return { tokenList: tokenList || [], statsRes };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { tokenList, statsRes } = await fetchBoard({ date, departmentId, status, search });
      setTokens(tokenList);
      setStats(statsRes);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [fetchBoard, date, departmentId, status, search]);

  useEffect(() => {
    let active = true;
    fetchBoard({ date, departmentId, status, search })
      .then(({ tokenList, statsRes }) => {
        if (!active) return;
        setTokens(tokenList);
        setStats(statsRes);
      })
      .catch((err) => console.error(err));
    return () => {
      active = false;
    };
  }, [fetchBoard, date, departmentId, status, search, refreshTrigger]);

  async function changeStatus(id, newStatus) {
    try {
      await api.updateTokenStatus(id, newStatus);
      await loadData();
    } catch (err) {
      alert(err.message);
    }
  }

  async function removeToken(id, tokenNumber) {
    if (!window.confirm(`Delete token ${tokenNumber}?`)) return;
    try {
      await api.deleteToken(id);
      await loadData();
    } catch (err) {
      alert(err.message);
    }
  }

  return (
    <div>
      <div className="section-header no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2>Token Queue Board</h2>
          <p>Live overview of issued hospital tokens and patient queue status.</p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadData} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          Refresh Board
        </button>
      </div>

      <div className="stats-grid no-print">
        <div className="card stat-card">
          <div>
            <div className="stat-label">Total Tokens</div>
            <div className="stat-value">{stats?.totalTokens ?? 0}</div>
          </div>
          <div className="stat-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}>
            <Ticket size={22} />
          </div>
        </div>
        <div className="card stat-card">
          <div>
            <div className="stat-label">Waiting</div>
            <div className="stat-value" style={{ color: 'var(--warning)' }}>{stats?.waiting ?? 0}</div>
          </div>
          <div className="stat-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
            <Clock size={22} />
          </div>
        </div>
        <div className="card stat-card">
          <div>
            <div className="stat-label">In Progress</div>
            <div className="stat-value" style={{ color: 'var(--info)' }}>{stats?.inProgress ?? 0}</div>
          </div>
          <div className="stat-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            <Stethoscope size={22} />
          </div>
        </div>
        <div className="card stat-card">
          <div>
            <div className="stat-label">Completed</div>
            <div className="stat-value" style={{ color: 'var(--success)' }}>{stats?.completed ?? 0}</div>
          </div>
          <div className="stat-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
            <CheckCircle2 size={22} />
          </div>
        </div>
      </div>

      <div className="card no-print">
        <div className="toolbar">
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search
              size={15}
              color="var(--text-soft)"
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              placeholder="Search token, name, CNIC, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: '100%', paddingLeft: 32 }}
            />
          </div>

          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />

          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="Waiting">Waiting</option>
            <option value="InProgress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div className="table-wrap">
          {tokens.length === 0 ? (
            <div className="empty-state">
              {loading ? 'Loading tokens...' : 'No tokens match your filter for this date.'}
            </div>
          ) : (
            <table className="token-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Patient</th>
                  <th>CNIC / Phone</th>
                  <th>Department</th>
                  <th>Time Slot</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => {
                  const meta = statusBadgeMeta(t.status);
                  const StatusIcon = meta.Icon;
                  return (
                    <tr key={t.id}>
                      <td>
                        <strong style={{ color: 'var(--primary)', fontSize: '0.94rem' }}>{t.tokenNumber}</strong>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-soft)' }}>{t.source}</div>
                      </td>
                      <td>
                        <strong>{t.fullName}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          S/O {t.fatherName} &bull; {t.age}y
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.82rem' }}>{t.cnic}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{t.phoneNumber}</div>
                      </td>
                      <td>
                        <strong>{t.departmentName}</strong>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {t.roomNumber}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{t.timeSlot}</td>
                      <td>
                        <span className={`badge ${meta.className}`}>
                          <StatusIcon size={12} />
                          {meta.label}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          {t.status === 'Waiting' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-info"
                              title="Call patient in"
                              onClick={() => changeStatus(t.id, 'InProgress')}
                            >
                              <Play size={12} />
                              Call
                            </button>
                          )}
                          {(t.status === 'Waiting' || t.status === 'InProgress') && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              title="Mark completed"
                              onClick={() => changeStatus(t.id, 'Completed')}
                            >
                              <CheckCircle2 size={12} />
                              Done
                            </button>
                          )}
                          {t.status === 'Waiting' && (
                            <button
                              type="button"
                              className="btn btn-sm btn-danger"
                              title="Cancel token"
                              onClick={() => changeStatus(t.id, 'Cancelled')}
                            >
                              <XCircle size={12} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            title="View & print slip"
                            onClick={() => setSelectedToken(t)}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-ghost"
                            title="Delete token"
                            onClick={() => removeToken(t.id, t.tokenNumber)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {selectedToken && (
        <div className="modal-backdrop" onClick={() => setSelectedToken(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }} className="no-print">
              <strong style={{ fontSize: '0.96rem' }}>Token Slip Preview</strong>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSelectedToken(null)}>
                <X size={16} />
              </button>
            </div>
            <TokenSlip token={selectedToken} />
          </div>
        </div>
      )}
    </div>
  );
}
