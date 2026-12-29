import { useState } from 'react';
import { LayoutDashboard, Smartphone } from 'lucide-react';
import ParticipantApp from './components/ParticipantApp.jsx';
import AdminApp from './components/AdminApp.jsx';

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const initialMode = params.get('mode') === 'admin' ? 'admin' : 'participant';
  const defaultCode = params.get('event') || 'ROT2601';

  const [mode, setMode] = useState(initialMode);

  return (
    <div className={`app-shell ${mode === 'participant' ? 'aurora-canvas' : 'meadow-canvas'}`}>
      <div className="top-switcher-wrap">
        <div className="top-switcher" role="tablist" aria-label="화면 모드 전환">
          <button
            id="mode-participant-btn"
            type="button"
            role="tab"
            aria-selected={mode === 'participant'}
            className={`switcher-btn ${mode === 'participant' ? 'active' : ''}`}
            onClick={() => setMode('participant')}
          >
            <Smartphone size={15} /> 참가자 모바일 웹
          </button>
          <button
            id="mode-admin-btn"
            type="button"
            role="tab"
            aria-selected={mode === 'admin'}
            className={`switcher-btn ${mode === 'admin' ? 'active' : ''}`}
            onClick={() => setMode('admin')}
          >
            <LayoutDashboard size={15} /> 관리자 대시보드
          </button>
        </div>
      </div>

      {mode === 'participant' ? <ParticipantApp defaultCode={defaultCode} /> : <AdminApp />}
    </div>
  );
}
