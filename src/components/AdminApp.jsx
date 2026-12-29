import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Download,
  Heart,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Users,
  X,
} from 'lucide-react';
import { api, formatRemaining, subscribeEventStream } from '../api.js';

const STATUS_LABELS = {
  READY: '대기 중',
  ROUND_ACTIVE: '라운드 진행 중',
  ROUND_WAIT: '자리 이동 · 대기',
  VOTING: '최종 선택 진행',
  RESULT: '결과 공개 완료',
  EXPIRED: '24시간 만료됨',
};

const INTEREST_LABELS = {
  TOP: '💖 가장 관심',
  GOOD: '💚 관심',
  NORMAL: '🫧 보통',
  PASS: '➖ 패스',
};

export default function AdminApp() {
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [dash, setDash] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [timerText, setTimerText] = useState('20:00');
  const [tab, setTab] = useState('live'); // live | setup | topics | results
  const [noticeText, setNoticeText] = useState('');
  const [newTopicCat, setNewTopicCat] = useState('LIGHT');
  const [newTopicText, setNewTopicText] = useState('');
  const [qrModal, setQrModal] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? '' : c)), 2500);
  }, []);

  const loadEvents = useCallback(async () => {
    const res = await api.listEvents();
    setEvents(res.events || []);
    if (!selectedEventId && res.events?.length > 0) {
      setSelectedEventId(res.events[0].id);
    }
  }, [selectedEventId]);

  const loadDashboard = useCallback(async (eventId) => {
    if (!eventId) return;
    const data = await api.getAdminDashboard(eventId);
    setServerOffsetMs(Date.parse(data.server_time) - Date.now());
    setDash(data);
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    if (!selectedEventId) return;
    loadDashboard(selectedEventId);
  }, [selectedEventId, loadDashboard]);

  useEffect(() => {
    if (!dash?.event?.code) return;
    const unsubscribe = subscribeEventStream(dash.event.code, () => {
      loadDashboard(dash.event.id);
    });
    const poll = setInterval(() => loadDashboard(dash.event.id), 12000);
    return () => {
      unsubscribe();
      clearInterval(poll);
    };
  }, [dash?.event?.code, dash?.event?.id, loadDashboard]);

  useEffect(() => {
    if (!dash?.event) return;
    const tick = () => setTimerText(formatRemaining(dash.event, serverOffsetMs));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [dash?.event, serverOffsetMs]);

  const runControl = async (payload, message) => {
    if (!dash?.event) return;
    await api.controlEvent(dash.event.id, payload);
    await loadDashboard(dash.event.id);
    if (message) showToast(message);
  };

  const handleAttendance = async (participant, status) => {
    await api.updateParticipant(dash.event.id, participant.id, { attendance_status: status });
    await loadDashboard(dash.event.id);
    showToast(`${participant.gender === 'M' ? '남' : '여'} ${participant.number}번 ${participant.name} 상태 변경 완료`);
  };

  const handleGroupChange = async (participant, groupNo) => {
    await api.updateParticipant(dash.event.id, participant.id, { group_no: Number(groupNo) });
    await loadDashboard(dash.event.id);
    showToast('조 배정 및 전체 라운드 배정표가 업데이트되었습니다');
  };

  const handleOpenQr = async () => {
    if (!dash?.event) return;
    const res = await api.getQr(dash.event.code, window.location.origin);
    setQrModal(res);
  };

  const handleAddTopic = async (e) => {
    e.preventDefault();
    if (!newTopicText.trim()) return;
    await api.addTopic(dash.event.id, { category: newTopicCat, question: newTopicText });
    setNewTopicText('');
    await loadDashboard(dash.event.id);
    showToast('아이스브레이킹 주제가 추가되었습니다');
  };

  const handleResetDemo = async () => {
    await api.resetDemo();
    await loadEvents();
    if (selectedEventId) await loadDashboard(selectedEventId);
    showToast('데모 행사 데이터가 초기 상태로 복원되었습니다');
  };

  const participantMap = useMemo(() => {
    const m = new Map();
    for (const p of dash?.participants || []) m.set(p.id, p);
    return m;
  }, [dash?.participants]);

  if (!dash) {
    return (
      <div className="admin-stage" style={{ paddingTop: 48, textAlign: 'center' }}>
        <div className="glass-card-pure" style={{ padding: 36 }}>관리자 보드를 불러오는 중입니다...</div>
      </div>
    );
  }

  const { event, participants, assignments, topics, draws, memos, choices, matches } = dash;
  const activeParticipants = participants.filter((p) => p.attendance_status === 'ACTIVE');
  const checkedInCount = participants.filter((p) => p.checked_in_at).length;

  // Voting status
  const votersSet = new Set(choices.map((c) => c.voter_id));
  const pendingVoters = activeParticipants.filter((p) => !votersSet.has(p.id));

  // Current round table breakdown
  const displayRound = event.current_round || 1;
  const tables = Array.from({ length: event.table_count }, (_, i) => i + 1).map((tNo) => {
    const members = assignments
      .filter((a) => a.round_no === displayRound && a.table_no === tNo)
      .map((a) => participantMap.get(a.participant_id))
      .filter(Boolean);
    const tableDraws = draws
      .filter((d) => d.round_no === displayRound && d.table_no === tNo)
      .sort((a, b) => Date.parse(b.drawn_at) - Date.parse(a.drawn_at));
    const latestTopic = tableDraws[0] ? topics.find((t) => t.id === tableDraws[0].topic_id) : null;
    return { tableNo: tNo, members, latestTopic, drawCount: tableDraws.length };
  });

  // Interest stats per target participant
  const receivedStats = participants.map((p) => {
    const received = memos.filter((m) => m.target_id === p.id);
    const counts = { TOP: 0, GOOD: 0, NORMAL: 0, PASS: 0 };
    for (const m of received) {
      if (m.interest_level && counts[m.interest_level] !== undefined) counts[m.interest_level]++;
    }
    return { participant: p, counts, totalMemos: received.length };
  });

  return (
    <div className="meadow-canvas" style={{ minHeight: 'calc(100vh - 68px)' }}>
      <div className="admin-stage">
        {toast && (
          <div style={{ position: 'fixed', bottom: 24, right: 24, zIndex: 120, background: '#1e2522', color: '#fff', padding: '11px 20px', borderRadius: 999, fontSize: 13, fontWeight: 600, boxShadow: '0 14px 32px rgba(0,0,0,0.24)' }}>
            {toast}
          </div>
        )}

        {/* Header Bar */}
        <header className="glass-card-pure" style={{ padding: '18px 22px', marginBottom: 18 }}>
          <div className="row-between wrap gap-12">
            <div>
              <div className="row gap-8 wrap">
                <span className="tag-pill" style={{ background: 'var(--mint-soft)', color: 'var(--mint-deep)', fontWeight: 700 }}>
                  {STATUS_LABELS[event.status]}
                </span>
                <span className="text-xs font-semi text-muted">코드: {event.code}</span>
                <span className="text-xs text-muted">
                  체크인 {checkedInCount}/{participants.length}명 · 정상 {activeParticipants.length}명
                </span>
              </div>
              <h1 className="serif-title" style={{ margin: '6px 0 0', fontSize: 23 }}>{event.title}</h1>
            </div>

            <div className="row wrap gap-8">
              <button type="button" className="btn-glass" onClick={handleOpenQr}>
                <QrCode size={15} /> 현장 QR 띄우기
              </button>
              <a href={api.getExportCsvUrl(event.id)} className="btn-glass" style={{ textDecoration: 'none' }}>
                <Download size={15} /> CSV 내보내기
              </a>
              <button type="button" className="btn-glass" onClick={handleResetDemo}>
                <RotateCcw size={14} /> 데모 초기화
              </button>
            </div>
          </div>

          <div className="row wrap gap-8 mt-16">
            <div className="glass-segmented">
              <button type="button" className={tab === 'live' ? 'active' : ''} onClick={() => setTab('live')}>라이브 진행</button>
              <button type="button" className={tab === 'setup' ? 'active' : ''} onClick={() => setTab('setup')}>참가자 · 조 배정</button>
              <button type="button" className={tab === 'topics' ? 'active' : ''} onClick={() => setTab('topics')}>아이스브레이킹</button>
              <button type="button" className={tab === 'results' ? 'active' : ''} onClick={() => setTab('results')}>매칭 · 메모 열람</button>
            </div>
          </div>
        </header>

        {/* ==========================================
            TAB 1: 라이브 진행 컨트롤 보드 (Image 6 Squircle Cards)
            ========================================== */}
        {tab === 'live' && (
          <div className="col gap-18">
            <div className="admin-grid-2">
              {/* 진행 & 타이머 컨트롤 카드 */}
              <section className="glass-card-pure" style={{ padding: 24 }}>
                <div className="row-between">
                  <div>
                    <span className="text-xs font-bold text-subtle">LIVE ROUND CONTROLLER</span>
                    <h2 style={{ margin: '4px 0 0', fontSize: 19 }}>
                      {event.current_round > 0 ? `${event.current_round} / ${event.total_rounds} 라운드` : '시작 전 대기'}
                    </h2>
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 38, fontWeight: 700, letterSpacing: '-0.03em', color: event.paused_remaining_sec != null ? '#b86814' : '#1b2c25' }}>
                    {timerText}
                  </div>
                </div>

                {/* 단계 전환 버튼 */}
                <div className="row wrap gap-8 mt-16">
                  {event.status === 'READY' && (
                    <button id="admin-start-r1" type="button" className="btn-dark" onClick={() => runControl({ action: 'START_ROUND', round_no: 1 }, '1라운드가 시작되었습니다')}>
                      <Play size={15} /> 1라운드 시작 (20분)
                    </button>
                  )}

                  {event.status === 'ROUND_ACTIVE' && (
                    <>
                      {event.paused_remaining_sec == null ? (
                        <button type="button" className="btn-glass" onClick={() => runControl({ action: 'PAUSE_TIMER' }, '타이머가 일시정지되었습니다')}>
                          <Pause size={15} /> 일시정지
                        </button>
                      ) : (
                        <button type="button" className="btn-mint" onClick={() => runControl({ action: 'RESUME_TIMER' }, '타이머가 재개되었습니다')}>
                          <Play size={15} /> 재개
                        </button>
                      )}
                      <button type="button" className="btn-glass" onClick={() => runControl({ action: 'EXTEND_TIMER', add_seconds: 60 }, '1분 연장되었습니다')}>+1분</button>
                      <button type="button" className="btn-glass" onClick={() => runControl({ action: 'EXTEND_TIMER', add_seconds: 300 }, '5분 연장되었습니다')}>+5분</button>
                      <button id="admin-end-round" type="button" className="btn-rose" onClick={() => runControl({ action: 'END_ROUND' }, `${event.current_round}라운드가 종료되었습니다 (이동 대기)`)}>
                        <Square size={14} /> 라운드 종료 (대기 전환)
                      </button>
                    </>
                  )}

                  {event.status === 'ROUND_WAIT' && event.current_round < event.total_rounds && (
                    <button id="admin-next-round" type="button" className="btn-dark" onClick={() => runControl({ action: 'START_ROUND', round_no: event.current_round + 1 }, `${event.current_round + 1}라운드가 시작되었습니다`)}>
                      <Play size={15} /> {event.current_round + 1}라운드 시작
                    </button>
                  )}

                  {(event.status === 'ROUND_WAIT' || event.status === 'ROUND_ACTIVE') && (
                    <button id="admin-open-voting" type="button" className="btn-mint" onClick={() => runControl({ action: 'OPEN_VOTING' }, '최종 1~3지망 선택이 열렸습니다')}>
                      <Heart size={15} /> 최종 선택 오픈
                    </button>
                  )}

                  {event.status === 'VOTING' && (
                    <button id="admin-publish-results" type="button" className="btn-dark" onClick={() => runControl({ action: 'PUBLISH_RESULTS' }, '상호 매칭이 집계되어 결과가 공개되었습니다 (24시간 유효)')}>
                      <Sparkles size={15} /> 매칭 집계 & 결과 공개
                    </button>
                  )}

                  {event.status === 'RESULT' && (
                    <span className="tag-pill" style={{ background: 'var(--mint-soft)', color: 'var(--mint-deep)', fontWeight: 700, padding: '8px 14px' }}>
                      매칭 {matches.length}쌍 공개 완료 · 만료: {event.expires_at ? new Date(event.expires_at).toLocaleString('ko-KR') : '-'}
                    </span>
                  )}
                </div>

                {/* 라운드 직접 점프 (유연한 현장 대응) */}
                <div className="row wrap gap-6 mt-16" style={{ paddingTop: 14, borderTop: '1px solid rgba(210,224,218,0.6)' }}>
                  <span className="text-xs text-subtle" style={{ marginRight: 4 }}>빠른 라운드 이동:</span>
                  {Array.from({ length: event.total_rounds }, (_, i) => i + 1).map((r) => (
                    <button
                      key={r}
                      type="button"
                      className="btn-glass"
                      style={{ padding: '5px 11px', fontSize: 12 }}
                      onClick={() => runControl({ action: 'START_ROUND', round_no: r }, `${r}라운드로 전환되었습니다`)}
                    >
                      {r}R 시작
                    </button>
                  ))}
                </div>
              </section>

              {/* 전체 공지 발송 카드 (Frosted Sage Glass Card like Image 6) */}
              <section className="glass-card-sage" style={{ padding: 24 }}>
                <div className="row-between">
                  <div className="row gap-8">
                    <Bell size={18} color="#244030" />
                    <h2 style={{ margin: 0, fontSize: 17 }}>전체 공지 배너</h2>
                  </div>
                  {event.announcement && (
                    <button type="button" className="btn-glass" style={{ padding: '5px 11px', fontSize: 12 }} onClick={() => runControl({ action: 'SET_ANNOUNCEMENT', announcement: '' }, '공지가 해제되었습니다')}>
                      공지 내리기
                    </button>
                  )}
                </div>

                <div className="row gap-8 mt-12">
                  <input
                    id="admin-announcement-input"
                    className="glass-input"
                    value={noticeText}
                    onChange={(e) => setNoticeText(e.target.value)}
                    placeholder="모든 참가자 상단에 띄울 공지 입력"
                  />
                  <button
                    type="button"
                    className="btn-dark"
                    style={{ padding: '11px 16px', flexShrink: 0 }}
                    onClick={() => {
                      if (!noticeText.trim()) return;
                      runControl({ action: 'SET_ANNOUNCEMENT', announcement: noticeText }, '전체 공지가 발송되었습니다');
                      setNoticeText('');
                    }}
                  >
                    <Send size={15} />
                  </button>
                </div>

                <div className="row wrap gap-6 mt-10">
                  {['5분 후 라운드가 종료됩니다', '음료 리필 가능합니다', '잠시 후 테이블 이동합니다', '최종 선택 마감 2분 전입니다'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className="btn-glass"
                      style={{ padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => runControl({ action: 'SET_ANNOUNCEMENT', announcement: preset }, '전체 공지가 발송되었습니다')}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {event.announcement && (
                  <div className="announcement-banner mt-12">
                    <span>현재 노출 중: {event.announcement}</span>
                  </div>
                )}
              </section>
            </div>

            {/* 실시간 테이블 1~4 카드 (Image 6 Squircle Grid) */}
            <section>
              <div className="row-between" style={{ marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 16, color: '#182b22' }}>{displayRound}라운드 테이블 실시간 현황</h2>
                <span className="text-xs font-semi" style={{ color: '#2b4537' }}>중도 이탈 체크 시 참가자 화면에서 즉시 흐려집니다</span>
              </div>
              <div className="admin-grid-4">
                {tables.map((t, idx) => (
                  <div key={t.tableNo} className={idx % 2 === 0 ? 'glass-card-pure' : 'glass-card-sage'} style={{ padding: 20 }}>
                    <div className="row-between">
                      <span style={{ fontSize: 17, fontWeight: 700 }}>테이블 {t.tableNo}</span>
                      <span className="tag-pill" style={{ fontSize: 11 }}>{t.members.length}명</span>
                    </div>

                    <div className="col gap-6 mt-12">
                      {t.members.map((m) => (
                        <div key={m.id} className="row-between" style={{ padding: '6px 10px', borderRadius: 12, background: 'rgba(255,255,255,0.72)', opacity: m.attendance_status !== 'ACTIVE' ? 0.5 : 1 }}>
                          <span className="text-xs font-semi">
                            {m.gender === 'M' ? '남' : '여'} {m.number}번 · {m.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAttendance(m, m.attendance_status === 'ACTIVE' ? 'LEFT_EARLY' : 'ACTIVE')}
                            style={{
                              border: 'none',
                              borderRadius: 999,
                              padding: '3px 8px',
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: 'pointer',
                              background: m.attendance_status === 'ACTIVE' ? 'rgba(75,168,134,0.16)' : 'rgba(217,122,130,0.22)',
                              color: m.attendance_status === 'ACTIVE' ? '#1f6e52' : '#962834',
                            }}
                          >
                            {m.attendance_status === 'ACTIVE' ? '정상' : m.attendance_status === 'NO_SHOW' ? '노쇼' : '이탈'}
                          </button>
                        </div>
                      ))}
                    </div>

                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.65)', fontSize: 12, color: 'var(--ink-secondary)' }}>
                      <div className="font-semi" style={{ marginBottom: 3 }}>🎲 뽑은 주제 ({t.drawCount}회)</div>
                      <div style={{ lineHeight: 1.4 }}>
                        {t.latestTopic ? `“${t.latestTopic.question}”` : '아직 뽑지 않음'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 최종 선택 실시간 제출 현황 */}
            {event.status === 'VOTING' && (
              <section className="glass-card-pure" style={{ padding: 22 }}>
                <div className="row-between">
                  <h3 style={{ margin: 0, fontSize: 16 }}>
                    최종 선택 제출 현황 ({activeParticipants.length - pendingVoters.length} / {activeParticipants.length}명 완료)
                  </h3>
                  <span className="tag-pill" style={{ background: pendingVoters.length === 0 ? 'var(--mint-soft)' : 'var(--blush-soft)', color: pendingVoters.length === 0 ? 'var(--mint-deep)' : '#962834', fontWeight: 700 }}>
                    미제출 {pendingVoters.length}명
                  </span>
                </div>
                {pendingVoters.length > 0 && (
                  <div className="row wrap gap-6 mt-12">
                    {pendingVoters.map((p) => (
                      <span key={p.id} className="tag-pill" style={{ background: 'rgba(249, 226, 228, 0.85)', color: '#8f2f39' }}>
                        {p.gender === 'M' ? '남' : '여'} {p.number}번 · {p.name}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ==========================================
            TAB 2: 참가자 · 노쇼 · 조 배정 관리
            ========================================== */}
        {tab === 'setup' && (
          <div className="col gap-18">
            <section className="glass-card-pure" style={{ padding: 22 }}>
              <div className="row-between wrap gap-10">
                <div>
                  <h2 style={{ margin: 0, fontSize: 18 }}>참가자 명단 & 노쇼/조 조정</h2>
                  <p className="text-xs text-muted mt-6" style={{ margin: '4px 0 0' }}>
                    조 번호(1~{event.table_count})를 바꾸면 A방식 4라운드 전체 배정표가 즉시 재계산됩니다. 노쇼/중도 이탈 체크 시 참가자 프로필 카드가 흐리게 표시됩니다.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-glass"
                  onClick={async () => {
                    await api.rebuildAssignments(event.id);
                    await loadDashboard(event.id);
                    showToast('A방식 로테이션 배정표가 재계산되었습니다');
                  }}
                >
                  <RefreshCw size={14} /> 배정표 재생성
                </button>
              </div>

              <div style={{ overflowX: 'auto', marginTop: 16 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid #e2ece8', color: 'var(--ink-muted)' }}>
                      <th style={{ padding: '10px 8px' }}>참가자</th>
                      <th style={{ padding: '10px 8px' }}>나이·직군</th>
                      <th style={{ padding: '10px 8px' }}>MBTI·취미</th>
                      <th style={{ padding: '10px 8px' }}>입장 뒷자리</th>
                      <th style={{ padding: '10px 8px' }}>공개 연락처</th>
                      <th style={{ padding: '10px 8px' }}>소속 조</th>
                      <th style={{ padding: '10px 8px' }}>출석/이탈 상태</th>
                    </tr>
                  </thead>
                  <tbody>
                    {participants.map((p) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #edf3f1', opacity: p.attendance_status !== 'ACTIVE' ? 0.52 : 1 }}>
                        <td style={{ padding: '10px 8px', fontWeight: 700 }}>
                          {p.gender === 'M' ? '남' : '여'} {p.number}번 · {p.name}
                          {p.checked_in_at && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--mint-deep)' }}>●접속</span>}
                        </td>
                        <td style={{ padding: '10px 8px' }}>{p.age}세 · {p.job_category}</td>
                        <td style={{ padding: '10px 8px', color: 'var(--ink-secondary)' }}>{p.mbti} · {p.hobby}</td>
                        <td style={{ padding: '10px 8px', fontFamily: 'monospace' }}>{p.phone_last4}</td>
                        <td style={{ padding: '10px 8px', fontSize: 12 }}>{p.contact_type}: {p.contact_value}</td>
                        <td style={{ padding: '10px 8px' }}>
                          <select
                            className="glass-select"
                            style={{ padding: '6px 10px', width: 92, fontSize: 12 }}
                            value={p.group_no}
                            onChange={(e) => handleGroupChange(p, e.target.value)}
                          >
                            {Array.from({ length: event.table_count }, (_, i) => i + 1).map((g) => (
                              <option key={g} value={g}>{p.gender === event.fixed_gender ? `고정 T${g}` : `이동 ${g}조`}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          <div className="row gap-4">
                            {[
                              { k: 'ACTIVE', l: '정상' },
                              { k: 'NO_SHOW', l: '노쇼' },
                              { k: 'LEFT_EARLY', l: '중도이탈' },
                            ].map((st) => (
                              <button
                                key={st.k}
                                type="button"
                                onClick={() => handleAttendance(p, st.k)}
                                style={{
                                  border: 'none',
                                  borderRadius: 999,
                                  padding: '4px 9px',
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  background: p.attendance_status === st.k ? (st.k === 'ACTIVE' ? '#1e2522' : '#b83244') : '#edf2f0',
                                  color: p.attendance_status === st.k ? '#fff' : '#52635e',
                                }}
                              >
                                {st.l}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 4라운드 배정표 매트릭스 미리보기 */}
            <section className="glass-card-sage" style={{ padding: 22 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>A방식 4라운드 전체 테이블 배정표</h3>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.6)' }}>
                      <th style={{ padding: 8 }}>라운드</th>
                      {Array.from({ length: event.table_count }, (_, i) => i + 1).map((t) => (
                        <th key={t} style={{ padding: 8 }}>테이블 {t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: event.total_rounds }, (_, i) => i + 1).map((r) => (
                      <tr key={r} style={{ borderBottom: '1px solid rgba(255,255,255,0.45)' }}>
                        <td style={{ padding: 8, fontWeight: 700 }}>{r}라운드</td>
                        {Array.from({ length: event.table_count }, (_, i) => i + 1).map((t) => {
                          const cell = assignments
                            .filter((a) => a.round_no === r && a.table_no === t)
                            .map((a) => participantMap.get(a.participant_id))
                            .filter(Boolean);
                          const males = cell.filter((p) => p.gender === 'M').map((p) => p.number).join(',');
                          const females = cell.filter((p) => p.gender === 'F').map((p) => p.number).join(',');
                          return (
                            <td key={t} style={{ padding: 8 }}>
                              <div>여 {females}번</div>
                              <div className="text-muted">남 {males}번</div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ==========================================
            TAB 3: 아이스브레이킹 주제 관리
            ========================================== */}
        {tab === 'topics' && (
          <section className="glass-card-pure" style={{ padding: 22 }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 18 }}>아이스브레이킹 질문 관리 ({topics.length}개)</h2>
            <form onSubmit={handleAddTopic} className="row wrap gap-8" style={{ marginBottom: 18 }}>
              <select className="glass-select" style={{ width: 130 }} value={newTopicCat} onChange={(e) => setNewTopicCat(e.target.value)}>
                <option value="LIGHT">가볍게</option>
                <option value="LIFE">라이프</option>
                <option value="LOVE">연애관</option>
              </select>
              <input
                className="glass-input"
                style={{ flex: 1, minWidth: 220 }}
                value={newTopicText}
                onChange={(e) => setNewTopicText(e.target.value)}
                placeholder="새 아이스브레이킹 질문을 입력하세요"
              />
              <button type="submit" className="btn-dark">
                <Plus size={15} /> 질문 추가
              </button>
            </form>

            <div className="col gap-8">
              {topics.map((t) => (
                <div key={t.id} className={`topic-row ${!t.is_active ? 'used' : ''}`}>
                  <div>
                    <span className="tag-pill" style={{ fontSize: 11, marginRight: 8 }}>{t.category}</span>
                    <span className="text-sm font-semi">{t.question}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-glass"
                    style={{ padding: '5px 11px', fontSize: 12, flexShrink: 0 }}
                    onClick={async () => {
                      await api.toggleTopic(t.id, !t.is_active);
                      await loadDashboard(event.id);
                    }}
                  >
                    {t.is_active ? '사용 중' : '비활성'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ==========================================
            TAB 4: 매칭 결과 & 호감도/메모 열람 (관리자 전용)
            ========================================== */}
        {tab === 'results' && (
          <div className="col gap-18">
            <section className="glass-card-pure" style={{ padding: 22 }}>
              <div className="row-between">
                <h2 style={{ margin: 0, fontSize: 18 }}>상호 매칭 결과표 ({matches.length}쌍 · 복수 매칭)</h2>
                <a href={api.getExportCsvUrl(event.id)} className="btn-dark" style={{ textDecoration: 'none', padding: '9px 16px', fontSize: 13 }}>
                  <Download size={14} /> 전체 결과·메모 CSV 다운로드
                </a>
              </div>

              {matches.length === 0 ? (
                <p className="text-sm text-muted mt-12">아직 집계된 매칭이 없습니다. 최종 선택 후 [매칭 집계 & 결과 공개]를 눌러주세요.</p>
              ) : (
                <div className="col gap-8 mt-12">
                  {matches.map((m) => {
                    const male = participantMap.get(m.male_id);
                    const female = participantMap.get(m.female_id);
                    if (!male || !female) return null;
                    return (
                      <div key={m.id} className="row-between wrap gap-10" style={{ padding: '12px 16px', borderRadius: 16, background: '#f4faf7', border: '1px solid #d9ece4' }}>
                        <div>
                          <strong>남 {male.number}번 · {male.name}</strong> ({m.male_rank}지망)
                          <span className="text-xs text-muted" style={{ marginLeft: 8 }}>{male.contact_type}: {male.contact_value}</span>
                        </div>
                        <span className="interest-badge interest-TOP">💖 상호 매칭</span>
                        <div>
                          <strong>여 {female.number}번 · {female.name}</strong> ({m.female_rank}지망)
                          <span className="text-xs text-muted" style={{ marginLeft: 8 }}>{female.contact_type}: {female.contact_value}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 참가자별 받은 호감도 집계 */}
            <section className="glass-card-pure" style={{ padding: 22 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>참가자별 받은 호감도 요약</h3>
              <div className="admin-grid-4">
                {receivedStats.filter((s) => s.totalMemos > 0).length === 0 ? (
                  <p className="text-sm text-muted">아직 참가자들이 작성한 메모/호감도가 없습니다.</p>
                ) : (
                  receivedStats
                    .filter((s) => s.totalMemos > 0)
                    .sort((a, b) => (b.counts.TOP * 3 + b.counts.GOOD) - (a.counts.TOP * 3 + a.counts.GOOD))
                    .map(({ participant: p, counts }) => (
                      <div key={p.id} style={{ padding: 14, borderRadius: 18, background: '#f7fbf9', border: '1px solid #e1ece7' }}>
                        <div className="font-bold text-sm">{p.gender === 'M' ? '남' : '여'} {p.number}번 · {p.name}</div>
                        <div className="text-xs text-muted" style={{ marginTop: 2 }}>{p.job_category}</div>
                        <div className="row wrap gap-6 mt-10 text-xs">
                          <span>💖 {counts.TOP}</span>
                          <span>💚 {counts.GOOD}</span>
                          <span>🫧 {counts.NORMAL}</span>
                          <span>➖ {counts.PASS}</span>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </section>

            {/* 전체 메모 원문 열람 (관리자 전용) */}
            <section className="glass-card-pure" style={{ padding: 22 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>전체 참가자 메모 & 호감도 상세 ({memos.length}건)</h3>
              {memos.length === 0 ? (
                <p className="text-sm text-muted">작성된 메모가 아직 없습니다.</p>
              ) : (
                <div className="col gap-8">
                  {memos.map((m) => {
                    const author = participantMap.get(m.author_id);
                    const target = participantMap.get(m.target_id);
                    if (!author || !target) return null;
                    return (
                      <div key={m.id} style={{ padding: '12px 14px', borderRadius: 16, background: '#f8fbfa', border: '1px solid #e4eeea' }}>
                        <div className="row-between wrap gap-6">
                          <span className="text-sm font-bold">
                            {author.gender === 'M' ? '남' : '여'} {author.number}번 {author.name} → {target.gender === 'M' ? '남' : '여'} {target.number}번 {target.name}
                          </span>
                          {m.interest_level && <span className={`interest-badge interest-${m.interest_level}`}>{INTEREST_LABELS[m.interest_level]}</span>}
                        </div>
                        {m.tags?.length > 0 && (
                          <div className="row wrap gap-4 mt-6">
                            {m.tags.map((tag) => <span key={tag} className="tag-pill" style={{ fontSize: 11 }}>#{tag}</span>)}
                          </div>
                        )}
                        {m.note && <p className="text-sm text-muted" style={{ margin: '6px 0 0' }}>“{m.note}”</p>}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* QR Modal */}
        {qrModal && (
          <div className="sheet-backdrop" onClick={() => setQrModal(null)}>
            <div className="sheet-panel" style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
              <div className="row-between" style={{ marginBottom: 12 }}>
                <h3 className="serif-title" style={{ margin: 0, fontSize: 20 }}>현장 참가자 입장 QR</h3>
                <button type="button" className="btn-icon-circle" onClick={() => setQrModal(null)}><X size={18} /></button>
              </div>
              <p className="text-xs text-muted">참가자들이 카메라로 스캔하면 행사 코드가 자동으로 입력됩니다.</p>
              <div
                style={{ width: 220, height: 220, margin: '16px auto', padding: 14, borderRadius: 24, background: '#fff', boxShadow: '0 10px 28px rgba(0,0,0,0.08)' }}
                dangerouslySetInnerHTML={{ __html: qrModal.svg }}
              />
              <div className="tag-pill" style={{ fontSize: 12, wordBreak: 'break-all' }}>{qrModal.joinUrl}</div>
              <div className="mt-12 text-xs text-muted">행사 코드: <strong>{event.code}</strong></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
