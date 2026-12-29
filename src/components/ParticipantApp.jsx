import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Copy,
  Dice5,
  Edit3,
  Heart,
  List,
  LogOut,
  MessageSquare,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { api, formatRemaining, subscribeEventStream } from '../api.js';

const INTEREST_OPTIONS = [
  { key: 'TOP', label: '가장 관심', emoji: '💖' },
  { key: 'GOOD', label: '관심', emoji: '💚' },
  { key: 'NORMAL', label: '보통', emoji: '🫧' },
  { key: 'PASS', label: '패스', emoji: '➖' },
];

const CATEGORY_OPTIONS = [
  { key: 'RANDOM', label: '랜덤' },
  { key: 'LIGHT', label: '가볍게' },
  { key: 'LIFE', label: '라이프' },
  { key: 'LOVE', label: '연애관' },
];

const CONTACT_LABELS = {
  PHONE: '전화번호',
  KAKAO: '카카오톡 ID',
  INSTA: '인스타그램 ID',
};

const STORAGE_KEY = 'mingle_participant_session_v1';

export default function ParticipantApp({ defaultCode = 'ROT2601' }) {
  const [session, setSession] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  // Login form state
  const [code, setCode] = useState(defaultCode);
  const [gender, setGender] = useState('M');
  const [number, setNumber] = useState('1');
  const [phoneLast4, setPhoneLast4] = useState('1001');
  const [consent, setConsent] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [loading, setLoading] = useState(false);

  // Live state
  const [state, setState] = useState(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [timerText, setTimerText] = useState('20:00');
  const [activeTab, setActiveTab] = useState('table'); // table | memos
  const [selectedCategory, setSelectedCategory] = useState('RANDOM');
  const [topicDrawing, setTopicDrawing] = useState(false);
  const [toast, setToast] = useState('');

  // Modals
  const [memoTarget, setMemoTarget] = useState(null);
  const [showTopicList, setShowTopicList] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [copiedId, setCopiedId] = useState('');

  // Voting local state
  const [voteSlots, setVoteSlots] = useState([null, null, null]);
  const [voteFilter, setVoteFilter] = useState('ALL');
  const [voteSubmitted, setVoteSubmitted] = useState(false);
  const voteInitializedRef = useRef(false);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2600);
  }, []);

  const fetchState = useCallback(async () => {
    if (!session) return;
    try {
      const data = await api.getParticipantState(session.code, session.participantId);
      setServerOffsetMs(Date.parse(data.server_time) - Date.now());
      setState(data);
      if (!voteInitializedRef.current && data.final_choices) {
        const slots = [null, null, null];
        for (const c of data.final_choices) {
          if (c.rank >= 1 && c.rank <= 3) slots[c.rank - 1] = c.target_id;
        }
        setVoteSlots(slots);
        setVoteSubmitted(data.final_choices.length > 0);
        voteInitializedRef.current = true;
      }
    } catch (err) {
      if (err.message.includes('찾을 수 없습니다')) {
        localStorage.removeItem(STORAGE_KEY);
        setSession(null);
      }
    }
  }, [session]);

  useEffect(() => {
    if (!session) return;
    voteInitializedRef.current = false;
    fetchState();
    const unsubscribe = subscribeEventStream(session.code, () => {
      fetchState();
    });
    const poll = setInterval(fetchState, 15000);
    return () => {
      unsubscribe();
      clearInterval(poll);
    };
  }, [session, fetchState]);

  useEffect(() => {
    if (!state?.event) return;
    const tick = () => setTimerText(formatRemaining(state.event, serverOffsetMs));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [state?.event, serverOffsetMs]);

  const memoMap = useMemo(() => {
    const map = new Map();
    for (const m of state?.memos || []) map.set(m.target_id, m);
    return map;
  }, [state?.memos]);

  const handleJoin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setLoading(true);
    try {
      const res = await api.joinEvent(code, {
        gender,
        number: Number(number),
        phone_last4: phoneLast4,
        consent_agreed: consent,
      });
      const nextSession = { code: code.trim().toUpperCase(), participantId: res.participant.id };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
      setSession(nextSession);
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickLoginPreset = (g, num, last4) => {
    setGender(g);
    setNumber(String(num));
    setPhoneLast4(last4);
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setState(null);
  };

  const handleDrawTopic = async () => {
    if (!session || topicDrawing) return;
    setTopicDrawing(true);
    try {
      await api.drawTopic(session.code, session.participantId, selectedCategory);
      await fetchState();
      showToast('테이블 전체에 새 주제가 뽑혔습니다');
    } catch (err) {
      showToast(err.message);
    } finally {
      setTopicDrawing(false);
    }
  };

  const handleSaveChoices = async () => {
    if (!session) return;
    const choices = voteSlots
      .map((targetId, idx) => (targetId ? { rank: idx + 1, target_id: targetId } : null))
      .filter(Boolean);
    try {
      await api.saveChoices(session.code, session.participantId, choices);
      setVoteSubmitted(true);
      await fetchState();
      showToast('최종 선택이 저장되었습니다 (마감 전 수정 가능)');
    } catch (err) {
      showToast(err.message);
    }
  };

  const toggleVoteTarget = (targetId) => {
    const existingIdx = voteSlots.indexOf(targetId);
    if (existingIdx !== -1) {
      const next = [...voteSlots];
      next[existingIdx] = null;
      setVoteSlots(next);
      return;
    }
    const emptyIdx = voteSlots.indexOf(null);
    if (emptyIdx === -1) {
      showToast('최대 3지망까지 선택할 수 있습니다. 기존 선택을 해제해 주세요.');
      return;
    }
    const next = [...voteSlots];
    next[emptyIdx] = targetId;
    setVoteSlots(next);
  };

  const copyContact = async (text, id) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard fallback
    }
    setCopiedId(id);
    showToast('연락처가 복사되었습니다');
    setTimeout(() => setCopiedId(''), 1800);
  };

  // ==========================================
  // U-01: QR 입장 화면 (Image 4 Glass Login Style)
  // ==========================================
  if (!session) {
    return (
      <div className="meadow-canvas" style={{ minHeight: 'calc(100vh - 60px)', padding: '12px 16px 28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="glass-card-login" style={{ width: '100%', maxWidth: 400, padding: '24px 24px' }}>
          <div className="row-between">
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', color: '#274231', background: 'rgba(255,255,255,0.68)', padding: '5px 12px', borderRadius: 999 }}>
              MINGLE GLASS · 3:3 SALON
            </span>
            <Sparkles size={18} color="#2d4c39" />
          </div>

          <h1 className="serif-title" style={{ fontSize: 26, margin: '12px 0 4px', color: '#14241a' }}>
            현장 입장하기
          </h1>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: 'rgba(20, 36, 26, 0.8)', lineHeight: 1.5 }}>
            사전 등록된 번호와 휴대폰 뒷자리 4자리로 바로 입장하세요.
          </p>

          <form onSubmit={handleJoin} className="col gap-12">
            <div>
              <label className="text-xs font-semi" style={{ display: 'block', marginBottom: 6, color: '#1e3326' }}>행사 코드</label>
              <input
                id="join-event-code"
                className="login-input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ROT2601"
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label className="text-xs font-semi" style={{ display: 'block', marginBottom: 6, color: '#1e3326' }}>성별</label>
                <div className="glass-segmented" style={{ width: '100%' }}>
                  <button type="button" style={{ flex: 1 }} className={gender === 'M' ? 'active' : ''} onClick={() => setGender('M')}>남성</button>
                  <button type="button" style={{ flex: 1 }} className={gender === 'F' ? 'active' : ''} onClick={() => setGender('F')}>여성</button>
                </div>
              </div>
              <div>
                <label className="text-xs font-semi" style={{ display: 'block', marginBottom: 6, color: '#1e3326' }}>참가 번호</label>
                <input
                  id="join-number"
                  className="login-input"
                  type="number"
                  min={1}
                  max={50}
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  placeholder="1"
                  required
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semi" style={{ display: 'block', marginBottom: 6, color: '#1e3326' }}>휴대폰 뒷자리 4자리</label>
              <input
                id="join-phone-last4"
                className="login-input"
                maxLength={4}
                value={phoneLast4}
                onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="1001"
                required
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: '#1d3124', lineHeight: 1.5, marginTop: 4, cursor: 'pointer' }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ marginTop: 3, accentColor: '#2d6a4f' }} />
              <span>
                상호 매칭 시 선택한 연락처가 상대에게 자동 공개되며, 메모·호감도는 상대방에게 비공개되고 행사 운영을 위해 호스트만 열람할 수 있음에 동의합니다.
              </span>
            </label>

            {loginError && (
              <div style={{ padding: '10px 14px', borderRadius: 14, background: 'rgba(220, 62, 78, 0.14)', color: '#7e1a26', fontSize: 12.5, fontWeight: 600 }}>
                {loginError}
              </div>
            )}

            <button id="join-submit-btn" type="submit" className="btn-dark" style={{ width: '100%', marginTop: 6 }} disabled={loading}>
              {loading ? '확인 중...' : '살롱 입장하기'}
            </button>
          </form>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.45)' }}>
            <div className="text-xs font-semi" style={{ color: 'rgba(20,36,26,0.75)', marginBottom: 8 }}>빠른 체험 계정 선택</div>
            <div className="row wrap gap-6">
              <button type="button" className="btn-glass" style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => quickLoginPreset('M', 1, '1001')}>남 1번 민수 (1001)</button>
              <button type="button" className="btn-glass" style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => quickLoginPreset('F', 1, '2001')}>여 1번 지수 (2001)</button>
              <button type="button" className="btn-glass" style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => quickLoginPreset('M', 4, '1004')}>남 4번 지훈 (1004)</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="mobile-stage" style={{ paddingTop: 60, textAlign: 'center' }}>
        <div className="glass-card" style={{ padding: 32 }}>
          <p className="text-muted">현장 정보를 불러오는 중입니다...</p>
        </div>
      </div>
    );
  }

  const { event, me } = state;

  // ==========================================
  // U-06b: 만료 화면 (24시간 경과)
  // ==========================================
  if (state.expired || event.status === 'EXPIRED') {
    return (
      <div className="mobile-stage" style={{ paddingTop: 32 }}>
        <div className="glass-card" style={{ padding: '36px 24px', textAlign: 'center' }}>
          <div style={{ width: 58, height: 58, borderRadius: '50%', background: 'var(--mint-soft)', margin: '0 auto 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Clock size={26} color="#2c7a5f" />
          </div>
          <h1 className="serif-title" style={{ fontSize: 22, margin: '0 0 10px' }}>행사가 만료되었습니다</h1>
          <p className="text-sm text-muted" style={{ lineHeight: 1.6 }}>
            개인정보 보호를 위해 행사 종료 후 24시간이 지나 프로필과 매칭 결과 열람이 자동 종료되었습니다.
          </p>
          <button type="button" className="btn-glass mt-20" onClick={handleLogout}>처음으로 돌아가기</button>
        </div>
      </div>
    );
  }

  const partnerTags = event.custom_tags?.[me.gender === 'M' ? 'F' : 'M'] || [];
  const usedTopicSet = new Set(state.icebreaking?.used_topic_ids || []);

  // Filtered partners for voting
  const filteredVotePartners = (state.all_opposite_participants || []).filter((p) => {
    if (voteFilter === 'TOP') return memoMap.get(p.id)?.interest_level === 'TOP';
    if (voteFilter === 'GOOD') {
      const lv = memoMap.get(p.id)?.interest_level;
      return lv === 'TOP' || lv === 'GOOD';
    }
    return true;
  });

  const sortedVotePartners = [...filteredVotePartners].sort((a, b) => {
    // Active first, no-show/left-early last
    const aOff = a.attendance_status !== 'ACTIVE' ? 1 : 0;
    const bOff = b.attendance_status !== 'ACTIVE' ? 1 : 0;
    if (aOff !== bOff) return aOff - bOff;
    if (voteFilter === 'NUMBER') return a.number - b.number;
    const rank = { TOP: 0, GOOD: 1, NORMAL: 2, PASS: 3 };
    const ar = rank[memoMap.get(a.id)?.interest_level] ?? 4;
    const br = rank[memoMap.get(b.id)?.interest_level] ?? 4;
    return ar !== br ? ar - br : a.number - b.number;
  });

  return (
    <div className="mobile-stage">
      {/* Bottom Toast (above floating nav, no header overlap) */}
      {toast && (
        <div style={{ position: 'fixed', bottom: 84, left: '50%', transform: 'translateX(-50%)', zIndex: 120, background: '#1e2522', color: '#fff', padding: '10px 18px', borderRadius: 999, fontSize: 13, fontWeight: 600, boxShadow: '0 12px 28px rgba(0,0,0,0.24)', whiteSpace: 'nowrap' }}>
          {toast}
        </div>
      )}

      {/* Participant Status Header */}
      <header className="glass-card" style={{ padding: '14px 16px', marginBottom: 14 }}>
        <div className="row-between">
          <div>
            <div className="row gap-6">
              <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: 'var(--mint-soft)', color: 'var(--mint-deep)' }}>
                {me.gender === 'M' ? '남' : '여'} {me.number}번 · {me.name}
              </span>
              <span className="text-xs text-muted font-semi">
                {event.status === 'ROUND_ACTIVE'
                  ? `${event.current_round}/${event.total_rounds} 라운드`
                  : event.status === 'ROUND_WAIT'
                    ? `${event.current_round}R 종료 · 이동 대기`
                    : event.status === 'VOTING'
                      ? '최종 선택 중'
                      : event.status === 'RESULT'
                        ? '매칭 결과 공개'
                        : '시작 대기 중'}
              </span>
            </div>
            <div className="row gap-10 mt-6">
              <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                테이블 {event.status === 'ROUND_WAIT' ? state.next_table_no : state.current_table_no}
              </span>
              {event.status === 'ROUND_ACTIVE' && (
                <span className="tabular-nums" style={{ fontSize: 16, fontWeight: 700, color: event.paused_remaining_sec != null ? '#b86814' : 'var(--mint-deep)', background: 'rgba(255,255,255,0.8)', padding: '3px 10px', borderRadius: 999 }}>
                  ⏱ {timerText} {event.paused_remaining_sec != null ? '(일시정지)' : ''}
                </span>
              )}
            </div>
          </div>

          <div className="row gap-6">
            <button type="button" className="btn-icon-circle" title="내 프로필 및 연락처" onClick={() => setShowProfileModal(true)}>
              <User size={18} />
            </button>
            <button type="button" className="btn-icon-circle" title="로그아웃" onClick={handleLogout}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {/* Global Announcement Banner */}
      {event.announcement && (
        <div className="announcement-banner" style={{ marginBottom: 14 }}>
          <Bell size={16} style={{ flexShrink: 0 }} />
          <span>{event.announcement}</span>
        </div>
      )}

      {/* ==========================================
          STATUS: READY / ROUND_WAIT (대기 & 자리 이동)
          ========================================== */}
      {(event.status === 'READY' || event.status === 'ROUND_WAIT') && activeTab === 'table' && (
        <section className="glass-card-mint-glow" style={{ padding: '28px 22px', textAlign: 'center', marginBottom: 16 }}>
          <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(255,255,255,0.88)', margin: '0 auto 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 24px rgba(52,118,95,0.14)' }}>
            <Sparkles size={28} color="#3a9877" />
          </div>
          <span className="tag-pill" style={{ marginBottom: 10 }}>
            {event.status === 'READY' ? '행사 시작 대기' : `${event.current_round}라운드 종료`}
          </span>
          <h2 className="serif-title" style={{ fontSize: 24, margin: '6px 0 8px' }}>
            {event.status === 'READY'
              ? `테이블 ${state.current_table_no}에 착석해 주세요`
              : event.current_round >= event.total_rounds
                ? '모든 라운드가 마무리되었습니다'
                : `테이블 ${state.next_table_no}으로 이동해 주세요`}
          </h2>
          <p className="text-sm text-muted" style={{ lineHeight: 1.6, margin: '0 0 18px' }}>
            {event.status === 'READY'
              ? '진행자가 1라운드를 시작하면 현재 테이블 프로필 카드와 아이스브레이킹 주제가 열립니다.'
              : event.current_round >= event.total_rounds
                ? '잠시 후 최종 1~3지망 선택이 열립니다. 그동안 만난 분들의 메모를 미리 정리해 두세요.'
                : '진행자가 다음 라운드를 시작할 때까지 대기하며 방금 만난 분들의 메모를 정리해 보세요.'}
          </p>
          <div className="row gap-8" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn-dark" onClick={() => setActiveTab('memos')}>
              <Edit3 size={15} /> 메모 정리하기
            </button>
            <button type="button" className="btn-glass" onClick={() => setShowProfileModal(true)}>
              내 프로필 확인
            </button>
          </div>
        </section>
      )}

      {/* ==========================================
          STATUS: ROUND_ACTIVE (라운드 메인 화면)
          ========================================== */}
      {event.status === 'ROUND_ACTIVE' && activeTab === 'table' && (
        <div className="col gap-16">
          {/* 맨 위 칸: 아이스브레이킹 배너 */}
          <section className="icebreaking-banner">
            <div className="row-between">
              <div className="row gap-6">
                <Dice5 size={18} />
                <span style={{ fontSize: 13.5, fontWeight: 700 }}>테이블 {state.current_table_no} 아이스브레이킹</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTopicList(true)}
                style={{ border: '1px solid rgba(255,255,255,0.45)', background: 'rgba(255,255,255,0.16)', color: '#fff', borderRadius: 999, padding: '4px 10px', fontSize: 11.5, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}
              >
                <List size={13} /> 주제 목록 ({usedTopicSet.size}개 사용)
              </button>
            </div>

            <div className="row wrap gap-6 mt-10">
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`cat-chip ${selectedCategory === c.key ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(c.key)}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="icebreaking-question-card">
              {state.icebreaking?.current_topic ? (
                <>
                  <div className="row-between" style={{ marginBottom: 6 }}>
                    <span className="tag-pill" style={{ background: 'var(--mint-soft)', color: 'var(--mint-deep)', fontWeight: 700 }}>
                      {CATEGORY_OPTIONS.find((c) => c.key === state.icebreaking.current_topic.category)?.label || '주제'}
                    </span>
                    <span className="text-xs text-subtle">테이블 6명 실시간 동기화</span>
                  </div>
                  <p className="serif-title" style={{ margin: 0, fontSize: 17, fontWeight: 700, lineHeight: 1.5 }}>
                    “{state.icebreaking.current_topic.question}”
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted" style={{ margin: 0, textAlign: 'center', padding: '6px 0' }}>
                  어색함을 풀어줄 대화 주제를 뽑아보세요. 같은 테이블 모두에게 동시에 표시됩니다.
                </p>
              )}
            </div>

            <div className="row-between mt-12">
              <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.88)' }}>
                이전 라운드에 나온 주제는 자동으로 제외됩니다
              </span>
              <button
                id="draw-topic-btn"
                type="button"
                className="btn-dark"
                style={{ padding: '9px 16px', fontSize: 13 }}
                disabled={topicDrawing}
                onClick={handleDrawTopic}
              >
                <Dice5 size={15} /> {topicDrawing ? '뽑는 중...' : '주제 뽑기'}
              </button>
            </div>
          </section>

          {/* 현재 테이블 상대 프로필 카드 */}
          <section className="col gap-12">
            <div className="row-between" style={{ padding: '0 4px' }}>
              <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>
                현재 테이블 상대 ({state.current_table_partners.length}명)
              </h2>
              <span className="text-xs text-subtle">카드 클릭 시 간단 메모</span>
            </div>

            {state.current_table_partners.map((p) => (
              <PartnerCard
                key={p.id}
                partner={p}
                memo={memoMap.get(p.id)}
                onClick={() => {
                  if (p.attendance_status !== 'ACTIVE') return;
                  setMemoTarget(p);
                }}
              />
            ))}
          </section>
        </div>
      )}

      {/* ==========================================
          TAB: 전체 / 이전 라운드 메모 정리
          ========================================== */}
      {activeTab === 'memos' && event.status !== 'VOTING' && event.status !== 'RESULT' && (
        <section className="col gap-12">
          <div className="row-between" style={{ padding: '0 4px' }}>
            <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>전체 참가자 메모</h2>
            <span className="text-xs text-subtle">최종 선택 화면에 자동 연동</span>
          </div>
          {(state.all_opposite_participants || []).map((p) => (
            <PartnerCard
              key={p.id}
              partner={p}
              memo={memoMap.get(p.id)}
              metRound={state.met_round_by_partner?.[p.id]}
              onClick={() => {
                if (p.attendance_status !== 'ACTIVE') return;
                setMemoTarget(p);
              }}
            />
          ))}
        </section>
      )}

      {/* ==========================================
          STATUS: VOTING (최종 1~3지망 선택)
          ========================================== */}
      {event.status === 'VOTING' && (
        <section className="col gap-14">
          <div className="glass-card-mint-glow" style={{ padding: '18px 18px' }}>
            <div className="row-between">
              <h2 className="serif-title" style={{ margin: 0, fontSize: 20 }}>최종 1~3지망 선택</h2>
              {voteSubmitted && (
                <span className="tag-pill" style={{ background: 'var(--mint-soft)', color: 'var(--mint-deep)', fontWeight: 700 }}>
                  <Check size={13} /> 제출됨 (수정 가능)
                </span>
              )}
            </div>
            <p className="text-xs text-muted mt-6" style={{ margin: '6px 0 12px', lineHeight: 1.5 }}>
              복수 매칭이 가능하며, 지망 순위는 상대방에게 공개되지 않습니다. 마감 전까지 자유롭게 수정할 수 있습니다.
            </p>

            {/* 1~3지망 슬롯 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {[0, 1, 2].map((idx) => {
                const targetId = voteSlots[idx];
                const target = (state.all_opposite_participants || []).find((p) => p.id === targetId);
                return (
                  <div
                    key={idx}
                    onClick={() => targetId && toggleVoteTarget(targetId)}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 16,
                      background: target ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.45)',
                      border: target ? '1.5px solid var(--mint-strong)' : '1px dashed rgba(110,136,128,0.4)',
                      textAlign: 'center',
                      cursor: target ? 'pointer' : 'default',
                    }}
                  >
                    <div className="text-xs font-bold" style={{ color: 'var(--mint-deep)' }}>{idx + 1}지망</div>
                    <div className="text-sm font-bold mt-6" style={{ color: target ? 'var(--ink-primary)' : 'var(--ink-muted)' }}>
                      {target ? `${target.number}번 ${target.name}` : '미선택'}
                    </div>
                  </div>
                );
              })}
            </div>

            <button id="submit-votes-btn" type="button" className="btn-dark mt-12" style={{ width: '100%' }} onClick={handleSaveChoices}>
              <Heart size={15} /> {voteSubmitted ? '선택 수정 저장하기' : '최종 선택 제출하기'}
            </button>
          </div>

          {/* 필터 칩 */}
          <div className="row wrap gap-6">
            {[
              { key: 'ALL', label: '호감순 전체' },
              { key: 'TOP', label: '💖 가장 관심만' },
              { key: 'GOOD', label: '💚 관심 이상' },
              { key: 'NUMBER', label: '번호순' },
            ].map((f) => (
              <button
                key={f.key}
                type="button"
                className={voteFilter === f.key ? 'btn-mint' : 'btn-glass'}
                style={{ padding: '7px 13px', fontSize: 12 }}
                onClick={() => setVoteFilter(f.key)}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* 선택 카드 리스트 */}
          <div className="col gap-10">
            {sortedVotePartners.map((p) => {
              const rankIdx = voteSlots.indexOf(p.id);
              const isOff = p.attendance_status !== 'ACTIVE';
              const memo = memoMap.get(p.id);
              return (
                <div
                  key={p.id}
                  className={`profile-card ${isOff ? 'dimmed' : ''}`}
                  style={{
                    padding: 16,
                    border: rankIdx !== -1 ? '2px solid var(--mint-strong)' : undefined,
                  }}
                  onClick={() => !isOff && toggleVoteTarget(p.id)}
                >
                  <div className="row-between">
                    <div className="row gap-10">
                      <div className={`avatar-circle ${p.gender === 'F' ? 'avatar-f' : 'avatar-m'}`} style={{ width: 42, height: 42, fontSize: 14 }}>
                        {p.number}
                      </div>
                      <div>
                        <div className="row gap-6">
                          <span className="font-bold">{p.gender === 'M' ? '남' : '여'} {p.number}번 · {p.name}</span>
                          <span className="text-xs text-muted">{p.age}세</span>
                        </div>
                        <div className="text-xs text-muted mt-6" style={{ marginTop: 2 }}>
                          {p.job_category} · {p.mbti} · {p.hobby}
                        </div>
                      </div>
                    </div>
                    {isOff ? (
                      <span className="tag-pill">{p.attendance_status === 'NO_SHOW' ? '불참' : '중도 이탈'}</span>
                    ) : rankIdx !== -1 ? (
                      <span className="btn-mint" style={{ padding: '6px 12px', fontSize: 12 }}>
                        {rankIdx + 1}지망 ✓
                      </span>
                    ) : (
                      <span className="btn-glass" style={{ padding: '6px 12px', fontSize: 12 }}>선택</span>
                    )}
                  </div>

                  {memo && (memo.interest_level || memo.tags?.length > 0 || memo.note) && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.75)' }}>
                      <div className="row wrap gap-6">
                        {memo.interest_level && (
                          <span className={`interest-badge interest-${memo.interest_level}`}>
                            {INTEREST_OPTIONS.find((o) => o.key === memo.interest_level)?.emoji}{' '}
                            {INTEREST_OPTIONS.find((o) => o.key === memo.interest_level)?.label}
                          </span>
                        )}
                        {(memo.tags || []).map((t) => (
                          <span key={t} className="tag-pill" style={{ fontSize: 11 }}>{t}</span>
                        ))}
                      </div>
                      {memo.note && (
                        <p className="text-xs text-muted" style={{ margin: '6px 0 0' }}>📝 {memo.note}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ==========================================
          STATUS: RESULT (매칭 결과 & 연락처 공개)
          ========================================== */}
      {event.status === 'RESULT' && (
        <section className="col gap-14">
          <div className="glass-card-mint-glow" style={{ padding: '24px 20px', textAlign: 'center' }}>
            <span className="tag-pill" style={{ background: 'var(--blush-soft)', color: '#9e273d', fontWeight: 700 }}>
              매칭 결과 발표
            </span>
            <h2 className="serif-title" style={{ fontSize: 24, margin: '10px 0 6px' }}>
              {state.matches?.length > 0
                ? `${state.matches.length}명의 인연과 매칭되었습니다`
                : '이번 행사에서는 매칭이 성사되지 않았습니다'}
            </h2>
            <p className="text-xs text-muted" style={{ margin: 0, lineHeight: 1.6 }}>
              {state.matches?.length > 0
                ? '서로의 마음을 확인한 상대방이 선택한 연락처가 공개되었습니다. 24시간 뒤 자동 만료되니 미리 저장해 두세요.'
                : '함께해 주셔서 감사합니다. 즐거운 만남과 대화가 좋은 추억으로 남으셨길 바랍니다.'}
            </p>
          </div>

          {(state.matches || []).map(({ match_id, partner }) => (
            <div key={match_id} className="profile-card" style={{ cursor: 'default' }}>
              <div className="row-between">
                <div className="row gap-12">
                  <div className={`avatar-circle ${partner.gender === 'F' ? 'avatar-f' : 'avatar-m'}`}>
                    {partner.number}
                  </div>
                  <div>
                    <div className="row gap-6">
                      <span style={{ fontSize: 17, fontWeight: 700 }}>
                        {partner.gender === 'M' ? '남' : '여'} {partner.number}번 · {partner.name}
                      </span>
                      <span className="text-xs text-muted">{partner.age}세</span>
                    </div>
                    <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                      {partner.job_category} · {partner.mbti}
                    </div>
                  </div>
                </div>
                <span className="interest-badge interest-TOP">💖 매칭 성공</span>
              </div>

              <div style={{ marginTop: 14, padding: '14px 16px', borderRadius: 18, background: 'rgba(255,255,255,0.88)', border: '1px solid rgba(255,255,255,0.95)' }} className="row-between">
                <div>
                  <div className="text-xs text-subtle">{CONTACT_LABELS[partner.contact_type] || '연락처'}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{partner.contact_value}</div>
                </div>
                <button
                  type="button"
                  className="btn-dark"
                  style={{ padding: '9px 14px', fontSize: 12.5 }}
                  onClick={() => copyContact(partner.contact_value, match_id)}
                >
                  {copiedId === match_id ? <><Check size={14} /> 복사됨</> : <><Copy size={14} /> 복사</>}
                </button>
              </div>
            </div>
          ))}

          {event.expires_at && (
            <p className="text-xs text-subtle" style={{ textAlign: 'center', margin: '4px 0 0' }}>
              만료 예정 시각: {new Date(event.expires_at).toLocaleString('ko-KR')} (종료 후 24시간)
            </p>
          )}
        </section>
      )}

      {/* Floating Bottom Nav (during READY, ROUND_ACTIVE, ROUND_WAIT) */}
      {event.status !== 'VOTING' && event.status !== 'RESULT' && (
        <nav className="floating-bottom-nav" aria-label="참가자 하단 메뉴">
          <button type="button" className={`bottom-nav-btn ${activeTab === 'table' ? 'active' : ''}`} onClick={() => setActiveTab('table')}>
            <Users size={15} /> 현재 테이블
          </button>
          <button type="button" className={`bottom-nav-btn ${activeTab === 'memos' ? 'active' : ''}`} onClick={() => setActiveTab('memos')}>
            <MessageSquare size={15} /> 전체 메모 ({state.memos?.length || 0})
          </button>
        </nav>
      )}

      {/* ==========================================
          MODAL: 간단 메모 바텀시트
          ========================================== */}
      {memoTarget && (
        <MemoSheet
          target={memoTarget}
          initialMemo={memoMap.get(memoTarget.id)}
          availableTags={partnerTags}
          onClose={() => setMemoTarget(null)}
          onSave={async (payload) => {
            await api.saveMemo(session.code, session.participantId, memoTarget.id, payload);
            await fetchState();
          }}
        />
      )}

      {/* ==========================================
          MODAL: 아이스브레이킹 전체 주제 목록 (사용된 주제 흐리게 표시)
          ========================================== */}
      {showTopicList && (
        <div className="sheet-backdrop" onClick={() => setShowTopicList(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="row-between" style={{ marginBottom: 14 }}>
              <div>
                <h3 className="serif-title" style={{ margin: 0, fontSize: 20 }}>아이스브레이킹 주제 목록</h3>
                <p className="text-xs text-muted" style={{ margin: '4px 0 0' }}>
                  이전·현재 라운드에 이미 나온 주제는 흐리게 표시되며 중복 뽑히지 않습니다.
                </p>
              </div>
              <button type="button" className="btn-icon-circle" onClick={() => setShowTopicList(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="col gap-8">
              {(state.icebreaking?.topics || []).map((t) => {
                const isUsed = usedTopicSet.has(t.id);
                return (
                  <div key={t.id} className={`topic-row ${isUsed ? 'used' : ''}`}>
                    <div>
                      <span className="tag-pill" style={{ fontSize: 11, marginBottom: 5 }}>
                        {CATEGORY_OPTIONS.find((c) => c.key === t.category)?.label || t.category}
                      </span>
                      <div className="text-sm font-semi" style={{ lineHeight: 1.45 }}>{t.question}</div>
                    </div>
                    {isUsed && (
                      <span className="tag-pill" style={{ flexShrink: 0, fontSize: 11, background: 'rgba(124,141,136,0.18)' }}>
                        사용됨
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          MODAL: 내 프로필 & 공개 연락처 수정
          ========================================== */}
      {showProfileModal && (
        <ProfileModal
          me={me}
          onClose={() => setShowProfileModal(false)}
          onSave={async (payload) => {
            await api.updateProfile(session.code, session.participantId, payload);
            await fetchState();
            setShowProfileModal(false);
            showToast('프로필 및 공개 연락처가 업데이트되었습니다');
          }}
        />
      )}
    </div>
  );
}

function PartnerCard({ partner, memo, metRound, onClick }) {
  const isOff = partner.attendance_status !== 'ACTIVE';
  const interestMeta = INTEREST_OPTIONS.find((o) => o.key === memo?.interest_level);

  return (
    <article className={`profile-card ${isOff ? 'dimmed' : ''}`} onClick={onClick}>
      <div className="row-between" style={{ alignItems: 'flex-start' }}>
        <div className="row gap-12">
          <div className={`avatar-circle ${partner.gender === 'F' ? 'avatar-f' : 'avatar-m'}`}>
            {partner.number}
          </div>
          <div>
            <div className="row gap-6 wrap">
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                {partner.gender === 'M' ? '남' : '여'} {partner.number}번 · {partner.name}
              </h3>
              <span className="text-xs text-muted">{partner.age}세</span>
              {metRound && <span className="tag-pill" style={{ fontSize: 11, padding: '2px 8px' }}>{metRound}R</span>}
            </div>
            <div className="text-sm text-muted" style={{ marginTop: 3 }}>{partner.job_category}</div>
          </div>
        </div>

        {isOff ? (
          <span className="tag-pill" style={{ background: 'rgba(110,120,116,0.18)', color: '#4c5753', fontWeight: 700 }}>
            {partner.attendance_status === 'NO_SHOW' ? '불참' : '중도 이탈'}
          </span>
        ) : interestMeta ? (
          <span className={`interest-badge interest-${interestMeta.key}`}>
            {interestMeta.emoji} {interestMeta.label}
          </span>
        ) : null}
      </div>

      <div className="row wrap gap-6 mt-12">
        <span className="tag-pill">{partner.mbti}</span>
        <span className="tag-pill">{partner.hobby}</span>
      </div>

      <p className="text-sm" style={{ margin: '12px 0 0', lineHeight: 1.5, color: 'var(--ink-primary)' }}>
        “{partner.bio}”
      </p>

      {memo && (memo.tags?.length > 0 || memo.note) && !isOff && (
        <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 14, background: 'rgba(255,255,255,0.75)', border: '1px solid rgba(255,255,255,0.92)' }}>
          {memo.tags?.length > 0 && (
            <div className="row wrap gap-4" style={{ marginBottom: memo.note ? 6 : 0 }}>
              {memo.tags.map((t) => (
                <span key={t} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'var(--mint-soft)', color: 'var(--mint-deep)', fontWeight: 600 }}>
                  #{t}
                </span>
              ))}
            </div>
          )}
          {memo.note && <div className="text-xs text-muted">📝 {memo.note}</div>}
        </div>
      )}

      {!isOff && (
        <div className="row gap-8 mt-16">
          <div className="btn-glass" style={{ flex: 1, padding: '10px 14px', fontSize: 13 }}>
            <Edit3 size={14} /> {memo ? '메모·호감도 수정' : '간단 메모 남기기'}
          </div>
          <div className="btn-icon-circle" style={{ width: 40, height: 40 }}>
            <Heart size={16} color={interestMeta?.key === 'TOP' ? '#c9344b' : '#4ba886'} fill={interestMeta?.key === 'TOP' ? '#c9344b' : 'none'} />
          </div>
        </div>
      )}
    </article>
  );
}

function MemoSheet({ target, initialMemo, availableTags, onClose, onSave }) {
  const [interest, setInterest] = useState(initialMemo?.interest_level || null);
  const [tags, setTags] = useState(initialMemo?.tags || []);
  const [note, setNote] = useState(initialMemo?.note || '');
  const [status, setStatus] = useState('');
  const saveTimerRef = useRef(null);

  const persist = useCallback(
    async (nextInterest, nextTags, nextNote) => {
      setStatus('저장 중...');
      try {
        await onSave({ interest_level: nextInterest, tags: nextTags, note: nextNote });
        setStatus('자동 저장됨 ✓');
      } catch {
        setStatus('저장 실패');
      }
    },
    [onSave],
  );

  const handleInterest = (key) => {
    const next = interest === key ? null : key;
    setInterest(next);
    persist(next, tags, note);
  };

  const handleToggleTag = (tag) => {
    const next = tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
    setTags(next);
    persist(interest, next, note);
  };

  const handleNoteChange = (val) => {
    setNote(val);
    clearTimeout(saveTimerRef.current);
    setStatus('입력 중...');
    saveTimerRef.current = setTimeout(() => {
      persist(interest, tags, val);
    }, 450);
  };

  useEffect(() => () => clearTimeout(saveTimerRef.current), []);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div>
            <span className="text-xs text-subtle">상대 비공개 · 호스트만 열람 가능</span>
            <h3 className="serif-title" style={{ margin: '2px 0 0', fontSize: 21 }}>
              {target.gender === 'M' ? '남' : '여'} {target.number}번 · {target.name} 메모
            </h3>
          </div>
          <button type="button" className="btn-icon-circle" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="mt-16">
          <div className="text-xs font-bold text-muted" style={{ marginBottom: 8 }}>호감도 표시</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {INTEREST_OPTIONS.map((opt) => {
              const active = interest === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => handleInterest(opt.key)}
                  className={active ? 'btn-dark' : 'btn-glass'}
                  style={{ padding: '11px 12px', fontSize: 13 }}
                >
                  <span>{opt.emoji}</span> {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-16">
          <div className="text-xs font-bold text-muted" style={{ marginBottom: 8 }}>빠른 인상 태그</div>
          <div className="row wrap gap-6">
            {availableTags.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleToggleTag(tag)}
                  className={active ? 'btn-mint' : 'btn-glass'}
                  style={{ padding: '7px 13px', fontSize: 12.5 }}
                >
                  {active ? '✓ ' : '+ '}{tag}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-16">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <span className="text-xs font-bold text-muted">한줄 메모</span>
            <span className="text-xs" style={{ color: 'var(--mint-deep)', fontWeight: 600 }}>{status}</span>
          </div>
          <textarea
            className="glass-textarea"
            rows={3}
            maxLength={300}
            value={note}
            onChange={(e) => handleNoteChange(e.target.value)}
            placeholder="옷차림, 인상 깊었던 대화, 취미 등 기억할 포인트를 적어두세요"
          />
        </div>

        <button type="button" className="btn-dark mt-16" style={{ width: '100%' }} onClick={onClose}>
          완료
        </button>
      </div>
    </div>
  );
}

function ProfileModal({ me, onClose, onSave }) {
  const [form, setForm] = useState({
    name: me.name,
    age: me.age,
    job_category: me.job_category,
    mbti: me.mbti,
    hobby: me.hobby,
    bio: me.bio,
    contact_type: me.contact_type || 'KAKAO',
    contact_value: me.contact_value || '',
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="row-between" style={{ marginBottom: 14 }}>
          <h3 className="serif-title" style={{ margin: 0, fontSize: 20 }}>내 프로필 & 공개 연락처</h3>
          <button type="button" className="btn-icon-circle" onClick={onClose}><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="col gap-10">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px', gap: 8 }}>
            <div>
              <label className="text-xs font-semi text-muted">이름</label>
              <input className="glass-input mt-6" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-semi text-muted">나이</label>
              <input className="glass-input mt-6" type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} required />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
            <div>
              <label className="text-xs font-semi text-muted">직군 / 기업 규모</label>
              <input className="glass-input mt-6" value={form.job_category} onChange={(e) => setForm({ ...form, job_category: e.target.value })} required />
            </div>
            <div>
              <label className="text-xs font-semi text-muted">MBTI</label>
              <input className="glass-input mt-6" maxLength={4} value={form.mbti} onChange={(e) => setForm({ ...form, mbti: e.target.value.toUpperCase() })} required />
            </div>
          </div>

          <div>
            <label className="text-xs font-semi text-muted">취미</label>
            <input className="glass-input mt-6" value={form.hobby} onChange={(e) => setForm({ ...form, hobby: e.target.value })} required />
          </div>

          <div>
            <label className="text-xs font-semi text-muted">본인이 쓰는 한줄소개</label>
            <input className="glass-input mt-6" maxLength={120} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} required />
          </div>

          <div style={{ padding: 14, borderRadius: 18, background: 'rgba(213, 240, 229, 0.45)', border: '1px solid rgba(255,255,255,0.85)', marginTop: 4 }}>
            <label className="text-xs font-bold" style={{ color: 'var(--mint-deep)' }}>상호 매칭 시 공개할 연락처 선택</label>
            <div className="glass-segmented mt-6" style={{ width: '100%' }}>
              {[
                { key: 'PHONE', label: '전화번호' },
                { key: 'KAKAO', label: '카톡 ID' },
                { key: 'INSTA', label: '인스타 ID' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  style={{ flex: 1, fontSize: 12 }}
                  className={form.contact_type === opt.key ? 'active' : ''}
                  onClick={() => setForm({ ...form, contact_type: opt.key })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <input
              className="glass-input mt-10"
              value={form.contact_value}
              onChange={(e) => setForm({ ...form, contact_value: e.target.value })}
              placeholder={form.contact_type === 'PHONE' ? '010-1234-5678' : form.contact_type === 'KAKAO' ? 'kakao_id' : '@instagram_id'}
              required
            />
          </div>

          <button type="submit" className="btn-dark mt-10" disabled={saving}>
            {saving ? '저장 중...' : '저장하기'}
          </button>
        </form>
      </div>
    </div>
  );
}
