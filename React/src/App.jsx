import { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  ClipboardList,
  Search,
  TicketPlus,
} from 'lucide-react';
import { api, getTodayISO } from './api';
import ChatAssistant from './components/ChatAssistant';
import QuickBookForm from './components/QuickBookForm';
import QueueBoard from './components/QueueBoard';
import FindToken from './components/FindToken';

export default function App() {
  const [activeTab, setActiveTab] = useState('chat');
  const [departments, setDepartments] = useState([]);
  const [health, setHealth] = useState({ status: 'checking', groqConfigured: true });
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([api.health(), api.getDepartments(getTodayISO())])
      .then(([h, depts]) => {
        if (!active) return;
        setHealth(h);
        setDepartments(depts || []);
      })
      .catch(() => {
        if (!active) return;
        setHealth({ status: 'offline', database: 'disconnected', groqConfigured: false });
      });
    return () => {
      active = false;
    };
  }, []);

  const handleTokenCreated = () => {
    setRefreshTrigger((n) => n + 1);
    api.getDepartments(getTodayISO()).then(setDepartments).catch(() => {});
  };

  const tabs = [
    { id: 'chat', label: 'AI Assistant', Icon: Bot },
    { id: 'book', label: 'Quick Book', Icon: TicketPlus },
    { id: 'queue', label: 'Queue Board', Icon: ClipboardList },
    { id: 'find', label: 'Find Token', Icon: Search },
  ];

  const isHealthy = health.status === 'healthy';

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">
              <Activity size={23} strokeWidth={2.4} />
            </div>
            <div>
              <h1>HMC Token System</h1>
              <span>Hospital OPD Queue &amp; AI Assistant</span>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="Main navigation">
            {tabs.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-tab ${activeTab === id ? 'active' : ''}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </nav>

          <div className="status-pills">
            <span className="status-pill" title="Backend & Database status">
              <span className={`status-dot ${isHealthy ? 'ok' : 'warn'}`} />
              {isHealthy ? 'DB Connected' : 'API Offline'}
            </span>
            <span className="status-pill" title="Groq AI Chatbot status">
              <span className={`status-dot ${health.groqConfigured ? 'ok' : 'warn'}`} />
              {health.groqConfigured ? 'Groq Ready' : 'Key Needed'}
            </span>
          </div>
        </div>
      </header>

      <main className="main-container">
        {activeTab === 'chat' && (
          <ChatAssistant
            departments={departments}
            groqConfigured={Boolean(health.groqConfigured)}
            onSwitchToForm={() => setActiveTab('book')}
            onTokenCreated={handleTokenCreated}
          />
        )}
        {activeTab === 'book' && (
          <QuickBookForm
            departments={departments}
            onTokenCreated={handleTokenCreated}
          />
        )}
        {activeTab === 'queue' && (
          <QueueBoard
            departments={departments}
            refreshTrigger={refreshTrigger}
          />
        )}
        {activeTab === 'find' && <FindToken />}
      </main>

      <footer className="footer no-print">
        HMC Hospital Token Management System &bull; .NET 10 Web API &bull; React &bull; Groq AI &bull; PostgreSQL &bull; Docker
      </footer>
    </div>
  );
}
