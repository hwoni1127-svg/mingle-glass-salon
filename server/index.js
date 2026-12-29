import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { Store, rebuildAssignmentsInMemory } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, '..', 'dist');

const app = express();
const store = new Store();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// SSE subscribers grouped by eventId
const sseClients = new Map();

function broadcastEvent(eventId, type = 'update') {
  const clients = sseClients.get(eventId);
  if (!clients) return;
  const payload = JSON.stringify({ type, timestamp: Date.now() });
  for (const res of clients) {
    res.write(`data: ${payload}\n\n`);
  }
}

function sanitizeParticipantForOthers(p) {
  return {
    id: p.id,
    gender: p.gender,
    number: p.number,
    name: p.name,
    age: p.age,
    job_category: p.job_category,
    mbti: p.mbti,
    hobby: p.hobby,
    bio: p.bio,
    group_no: p.group_no,
    attendance_status: p.attendance_status,
  };
}

function sanitizeParticipantForSelf(p) {
  return {
    ...sanitizeParticipantForOthers(p),
    phone_last4: p.phone_last4,
    contact_type: p.contact_type,
    contact_value: p.contact_value,
    checked_in_at: p.checked_in_at,
    consent_agreed_at: p.consent_agreed_at,
  };
}

// ==========================================
// SSE Real-time Sync Endpoint
// ==========================================
app.get('/api/events/:code/stream', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) {
    return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  if (!sseClients.has(event.id)) {
    sseClients.set(event.id, new Set());
  }
  sseClients.get(event.id).add(res);

  res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: Date.now() })}\n\n`);

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.get(event.id)?.delete(res);
  });
});

// ==========================================
// QR Code Generation
// ==========================================
app.get('/api/events/:code/qr', async (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  const baseUrl = req.query.baseUrl || `${req.protocol}://${req.get('host')}`;
  const joinUrl = `${baseUrl}/?event=${encodeURIComponent(event.code)}`;
  try {
    const svg = await QRCode.toString(joinUrl, { type: 'svg', margin: 1, color: { dark: '#1B2925', light: '#FFFFFF' } });
    res.json({ joinUrl, svg });
  } catch (err) {
    res.status(500).json({ error: 'QR 생성 실패', detail: err.message });
  }
});

// ==========================================
// Participant APIs
// ==========================================
app.get('/api/events/:code/public', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사 코드를 확인해 주세요.' });
  res.json({
    id: event.id,
    code: event.code,
    title: event.title,
    event_date: event.event_date,
    table_count: event.table_count,
    total_rounds: event.total_rounds,
    round_duration_sec: event.round_duration_sec,
    status: event.status,
    expires_at: event.expires_at,
  });
});

app.post('/api/events/:code/join', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  if (event.status === 'EXPIRED') {
    return res.status(410).json({ error: '종료 후 24시간이 지나 만료된 행사입니다.', code: 'EXPIRED' });
  }

  const { gender, number, phone_last4, consent_agreed } = req.body;
  if (!consent_agreed) {
    return res.status(400).json({ error: '입장 전 안내 사항에 동의해 주세요.' });
  }

  const participant = store.db.participants.find(
    (p) =>
      p.event_id === event.id &&
      p.gender === gender &&
      Number(p.number) === Number(number) &&
      String(p.phone_last4) === String(phone_last4 || '').trim(),
  );

  if (!participant) {
    return res.status(401).json({ error: '성별·번호 또는 휴대폰 뒷자리 4자리가 일치하지 않습니다.' });
  }

  if (participant.attendance_status !== 'ACTIVE') {
    return res.status(403).json({ error: '현재 불참 또는 중도 이탈 처리된 상태입니다. 진행자에게 문의해 주세요.' });
  }

  const nowIso = new Date().toISOString();
  if (!participant.checked_in_at) participant.checked_in_at = nowIso;
  participant.consent_agreed_at = nowIso;
  store.save();
  broadcastEvent(event.id, 'checkin');

  res.json({ participant: sanitizeParticipantForSelf(participant) });
});

app.get('/api/events/:code/participant/:participantId/state', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });

  const me = store.db.participants.find(
    (p) => p.event_id === event.id && p.id === req.params.participantId,
  );
  if (!me) return res.status(404).json({ error: '참가자 정보를 찾을 수 없습니다.' });

  if (event.status === 'EXPIRED') {
    return res.json({
      server_time: new Date().toISOString(),
      event: {
        id: event.id,
        code: event.code,
        title: event.title,
        status: 'EXPIRED',
        expires_at: event.expires_at,
      },
      me: sanitizeParticipantForSelf(me),
      expired: true,
    });
  }

  const activeRound = event.current_round || 1;
  const nextRound = Math.min(event.total_rounds, (event.current_round || 0) + 1);

  const myAssignment = store.db.table_assignments.find(
    (a) => a.event_id === event.id && a.round_no === activeRound && a.participant_id === me.id,
  );
  const myNextAssignment = store.db.table_assignments.find(
    (a) => a.event_id === event.id && a.round_no === nextRound && a.participant_id === me.id,
  );

  const currentTableNo = myAssignment?.table_no || me.group_no;
  const nextTableNo = myNextAssignment?.table_no || currentTableNo;

  // 현재 테이블 이성 3명
  const tableMemberIds = new Set(
    store.db.table_assignments
      .filter((a) => a.event_id === event.id && a.round_no === activeRound && a.table_no === currentTableNo)
      .map((a) => a.participant_id),
  );

  const allOpposite = store.db.participants
    .filter((p) => p.event_id === event.id && p.gender !== me.gender)
    .sort((a, b) => a.number - b.number)
    .map(sanitizeParticipantForOthers);

  const currentTablePartners = allOpposite.filter((p) => tableMemberIds.has(p.id));

  // 내가 만난 라운드 번호 매핑 (각 이성별 몇 라운드에서 만났는지)
  const metRoundByPartner = {};
  for (let r = 1; r <= event.total_rounds; r++) {
    const myAsgn = store.db.table_assignments.find(
      (a) => a.event_id === event.id && a.round_no === r && a.participant_id === me.id,
    );
    if (!myAsgn) continue;
    for (const a of store.db.table_assignments) {
      if (a.event_id === event.id && a.round_no === r && a.table_no === myAsgn.table_no && a.participant_id !== me.id) {
        metRoundByPartner[a.participant_id] = r;
      }
    }
  }

  // 아이스브레이킹 현재 테이블 뽑기 이력 & 중복 제외 목록
  const usedTopicIds = Array.from(store.getUsedTopicIdsForTable(event.id, activeRound, currentTableNo));
  const tableDraws = store.db.table_topic_draws
    .filter((d) => d.event_id === event.id && d.round_no === activeRound && d.table_no === currentTableNo)
    .sort((a, b) => Date.parse(b.drawn_at) - Date.parse(a.drawn_at));

  const topics = store.getAvailableTopicsForEvent(event.id);
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const currentTopic = tableDraws[0] ? topicById.get(tableDraws[0].topic_id) || null : null;

  // 내 메모
  const myMemos = store.db.memos.filter((m) => m.event_id === event.id && m.author_id === me.id);

  // 내 최종 선택
  const myChoices = store.db.final_choices
    .filter((c) => c.event_id === event.id && c.voter_id === me.id)
    .sort((a, b) => a.rank - b.rank);

  // 매칭 결과 (RESULT 상태일 때만, 지망 순위 비공개 + 상호 매칭된 상대 연락처만 포함)
  let myMatches = [];
  if (event.status === 'RESULT') {
    const rawMatches = store.db.matches.filter(
      (m) => m.event_id === event.id && (m.male_id === me.id || m.female_id === me.id),
    );
    myMatches = rawMatches
      .map((m) => {
        const partnerId = m.male_id === me.id ? m.female_id : m.male_id;
        const partner = store.db.participants.find((p) => p.id === partnerId);
        if (!partner) return null;
        return {
          match_id: m.id,
          partner: {
            ...sanitizeParticipantForOthers(partner),
            contact_type: partner.contact_type,
            contact_value: partner.contact_value,
          },
        };
      })
      .filter(Boolean);
  }

  res.json({
    server_time: new Date().toISOString(),
    event,
    me: sanitizeParticipantForSelf(me),
    current_table_no: currentTableNo,
    next_table_no: nextTableNo,
    current_table_partners: currentTablePartners,
    all_opposite_participants: allOpposite,
    met_round_by_partner: metRoundByPartner,
    icebreaking: {
      current_topic: currentTopic,
      draw_count: tableDraws.length,
      used_topic_ids: usedTopicIds,
      topics,
    },
    memos: myMemos,
    final_choices: myChoices,
    matches: myMatches,
  });
});

app.patch('/api/events/:code/participant/:participantId/profile', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  const me = store.db.participants.find((p) => p.event_id === event.id && p.id === req.params.participantId);
  if (!me) return res.status(404).json({ error: '참가자를 찾을 수 없습니다.' });

  const allowed = ['name', 'age', 'job_category', 'mbti', 'hobby', 'bio', 'contact_type', 'contact_value'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      me[key] = key === 'age' ? Number(req.body[key]) : String(req.body[key]).trim();
    }
  }
  store.save();
  broadcastEvent(event.id, 'profile');
  res.json({ participant: sanitizeParticipantForSelf(me) });
});

app.post('/api/events/:code/participant/:participantId/icebreaking/draw', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  if (event.status !== 'ROUND_ACTIVE') {
    return res.status(400).json({ error: '라운드 진행 중에만 주제를 뽑을 수 있습니다.' });
  }
  const me = store.db.participants.find((p) => p.event_id === event.id && p.id === req.params.participantId);
  if (!me || me.attendance_status !== 'ACTIVE') {
    return res.status(403).json({ error: '활성 참가자만 주제를 뽑을 수 있습니다.' });
  }

  const assignment = store.db.table_assignments.find(
    (a) => a.event_id === event.id && a.round_no === event.current_round && a.participant_id === me.id,
  );
  const tableNo = assignment?.table_no || me.group_no;

  try {
    const result = store.drawTopicForTable(event.id, event.current_round, tableNo, req.body.category || 'RANDOM', me.id);
    broadcastEvent(event.id, 'icebreaking');
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/events/:code/participant/:participantId/memos/:targetId', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  if (event.status === 'EXPIRED') return res.status(410).json({ error: '만료된 행사입니다.' });

  const { participantId, targetId } = req.params;
  const target = store.db.participants.find((p) => p.event_id === event.id && p.id === targetId);
  if (!target) return res.status(404).json({ error: '대상 참가자를 찾을 수 없습니다.' });
  if (target.attendance_status !== 'ACTIVE') {
    return res.status(400).json({ error: '불참 또는 중도 이탈 참가자에게는 메모를 남길 수 없습니다.' });
  }

  const { interest_level, tags, note } = req.body;
  let memo = store.db.memos.find(
    (m) => m.event_id === event.id && m.author_id === participantId && m.target_id === targetId,
  );

  const nowIso = new Date().toISOString();
  if (!memo) {
    memo = {
      id: `memo-${crypto.randomUUID().slice(0, 8)}`,
      event_id: event.id,
      author_id: participantId,
      target_id: targetId,
      interest_level: interest_level || null,
      tags: Array.isArray(tags) ? tags : [],
      note: String(note || '').slice(0, 300),
      updated_at: nowIso,
    };
    store.db.memos.push(memo);
  } else {
    if (interest_level !== undefined) memo.interest_level = interest_level;
    if (Array.isArray(tags)) memo.tags = tags;
    if (note !== undefined) memo.note = String(note).slice(0, 300);
    memo.updated_at = nowIso;
  }

  store.save();
  broadcastEvent(event.id, 'memo');
  res.json({ memo });
});

app.put('/api/events/:code/participant/:participantId/choices', (req, res) => {
  const event = store.getEventByCode(req.params.code);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  if (event.status !== 'VOTING') {
    return res.status(400).json({ error: '최종 선택 진행 중에만 제출·수정할 수 있습니다.' });
  }

  const me = store.db.participants.find((p) => p.event_id === event.id && p.id === req.params.participantId);
  if (!me || me.attendance_status !== 'ACTIVE') {
    return res.status(403).json({ error: '참여 상태가 아닙니다.' });
  }

  const choices = Array.isArray(req.body.choices) ? req.body.choices : [];
  if (choices.length > 3) {
    return res.status(400).json({ error: '최대 3지망까지만 선택할 수 있습니다.' });
  }

  const seenTargets = new Set();
  const seenRanks = new Set();
  const validated = [];

  for (const c of choices) {
    const rank = Number(c.rank);
    if (![1, 2, 3].includes(rank) || seenRanks.has(rank)) {
      return res.status(400).json({ error: '지망 순위가 올바르지 않습니다.' });
    }
    if (seenTargets.has(c.target_id)) {
      return res.status(400).json({ error: '동일한 상대를 중복 선택할 수 없습니다.' });
    }
    const target = store.db.participants.find(
      (p) => p.event_id === event.id && p.id === c.target_id && p.gender !== me.gender && p.attendance_status === 'ACTIVE',
    );
    if (!target) {
      return res.status(400).json({ error: '선택할 수 없는 참가자가 포함되어 있습니다.' });
    }
    seenRanks.add(rank);
    seenTargets.add(c.target_id);
    validated.push({ rank, target_id: c.target_id });
  }

  store.db.final_choices = store.db.final_choices.filter(
    (c) => !(c.event_id === event.id && c.voter_id === me.id),
  );
  const nowIso = new Date().toISOString();
  for (const v of validated) {
    store.db.final_choices.push({
      id: `chc-${crypto.randomUUID().slice(0, 8)}`,
      event_id: event.id,
      voter_id: me.id,
      target_id: v.target_id,
      rank: v.rank,
      updated_at: nowIso,
    });
  }

  store.save();
  broadcastEvent(event.id, 'voting');
  res.json({ choices: validated });
});

// ==========================================
// Admin APIs
// ==========================================
app.get('/api/admin/events', (_req, res) => {
  res.json({ events: store.listEvents() });
});

app.post('/api/admin/events', (req, res) => {
  try {
    const event = store.createEvent(req.body);
    res.status(201).json({ event });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/demo/reset', (_req, res) => {
  const event = store.resetDemo();
  broadcastEvent(event.id, 'reset');
  res.json({ event });
});

app.get('/api/admin/events/:eventId/dashboard', (req, res) => {
  const event = store.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });

  const participants = store.db.participants
    .filter((p) => p.event_id === event.id)
    .sort((a, b) => (a.gender === b.gender ? a.number - b.number : a.gender === 'M' ? -1 : 1));
  const assignments = store.db.table_assignments.filter((a) => a.event_id === event.id);
  const topics = store.db.icebreaking_topics.filter((t) => t.event_id === null || t.event_id === event.id);
  const draws = store.db.table_topic_draws.filter((d) => d.event_id === event.id);
  const memos = store.db.memos.filter((m) => m.event_id === event.id);
  const choices = store.db.final_choices.filter((c) => c.event_id === event.id);
  const matches = store.db.matches.filter((m) => m.event_id === event.id);

  res.json({
    server_time: new Date().toISOString(),
    event,
    participants,
    assignments,
    topics,
    draws,
    memos,
    choices,
    matches,
  });
});

app.patch('/api/admin/events/:eventId/control', (req, res) => {
  const event = store.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });

  const { action, round_no, add_seconds, announcement, round_duration_sec, table_count, total_rounds } = req.body;
  const now = Date.now();

  if (round_duration_sec) event.round_duration_sec = Math.max(60, Number(round_duration_sec));
  if (table_count) event.table_count = Math.max(1, Number(table_count));
  if (total_rounds) event.total_rounds = Math.max(1, Number(total_rounds));

  switch (action) {
    case 'START_ROUND': {
      const targetRound = Number(round_no) || Math.min(event.total_rounds, (event.current_round || 0) + 1);
      event.current_round = targetRound;
      event.status = 'ROUND_ACTIVE';
      event.paused_remaining_sec = null;
      event.round_ends_at = new Date(now + event.round_duration_sec * 1000).toISOString();
      break;
    }
    case 'PAUSE_TIMER': {
      if (event.status === 'ROUND_ACTIVE' && event.round_ends_at && event.paused_remaining_sec == null) {
        const remaining = Math.max(0, Math.ceil((Date.parse(event.round_ends_at) - now) / 1000));
        event.paused_remaining_sec = remaining;
        event.round_ends_at = null;
      }
      break;
    }
    case 'RESUME_TIMER': {
      if (event.status === 'ROUND_ACTIVE' && event.paused_remaining_sec != null) {
        event.round_ends_at = new Date(now + event.paused_remaining_sec * 1000).toISOString();
        event.paused_remaining_sec = null;
      }
      break;
    }
    case 'EXTEND_TIMER': {
      const delta = Number(add_seconds) || 60;
      if (event.status === 'ROUND_ACTIVE') {
        if (event.paused_remaining_sec != null) {
          event.paused_remaining_sec = Math.max(0, event.paused_remaining_sec + delta);
        } else if (event.round_ends_at) {
          event.round_ends_at = new Date(Date.parse(event.round_ends_at) + delta * 1000).toISOString();
        }
      }
      break;
    }
    case 'END_ROUND': {
      event.status = 'ROUND_WAIT';
      event.round_ends_at = null;
      event.paused_remaining_sec = null;
      break;
    }
    case 'OPEN_VOTING': {
      event.status = 'VOTING';
      event.round_ends_at = null;
      event.paused_remaining_sec = null;
      break;
    }
    case 'PUBLISH_RESULTS': {
      store.computeMatches(event.id);
      event.status = 'RESULT';
      event.ended_at = new Date(now).toISOString();
      event.expires_at = new Date(now + 24 * 60 * 60 * 1000).toISOString();
      break;
    }
    case 'SET_ANNOUNCEMENT': {
      event.announcement = announcement ? String(announcement).trim() : null;
      event.announcement_at = event.announcement ? new Date(now).toISOString() : null;
      break;
    }
    case 'RESET_READY': {
      event.status = 'READY';
      event.current_round = 0;
      event.round_ends_at = null;
      event.paused_remaining_sec = null;
      event.ended_at = null;
      event.expires_at = null;
      break;
    }
    default:
      break;
  }

  store.save();
  broadcastEvent(event.id, 'control');
  res.json({ event });
});

app.patch('/api/admin/events/:eventId/participants/:participantId', (req, res) => {
  const event = store.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  const p = store.db.participants.find(
    (item) => item.event_id === event.id && item.id === req.params.participantId,
  );
  if (!p) return res.status(404).json({ error: '참가자를 찾을 수 없습니다.' });

  const prevGroup = p.group_no;
  const fields = ['name', 'age', 'job_category', 'mbti', 'hobby', 'bio', 'phone_last4', 'contact_type', 'contact_value', 'group_no', 'attendance_status'];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      p[f] = f === 'age' || f === 'group_no' ? Number(req.body[f]) : req.body[f];
    }
  }

  if (req.body.group_no !== undefined && Number(req.body.group_no) !== prevGroup) {
    rebuildAssignmentsInMemory(store.db, event.id);
  }

  store.save();
  broadcastEvent(event.id, 'participant');
  res.json({ participant: p });
});

app.post('/api/admin/events/:eventId/participants/bulk', (req, res) => {
  const event = store.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  const list = Array.isArray(req.body.participants) ? req.body.participants : [];
  const added = [];
  for (const item of list) {
    const gender = item.gender === 'F' ? 'F' : 'M';
    const existingCount = store.db.participants.filter((p) => p.event_id === event.id && p.gender === gender).length;
    const number = Number(item.number) || existingCount + 1;
    const groupNo = Number(item.group_no) || ((number - 1) % event.table_count) + 1;
    const p = {
      id: `${gender.toLowerCase()}-${crypto.randomUUID().slice(0, 6)}`,
      event_id: event.id,
      gender,
      number,
      name: String(item.name || '참가자').trim(),
      age: Number(item.age) || 30,
      job_category: String(item.job_category || '직장인').trim(),
      mbti: String(item.mbti || 'ENFP').toUpperCase(),
      hobby: String(item.hobby || '맛집 탐방').trim(),
      bio: String(item.bio || '반갑습니다!').trim(),
      phone_last4: String(item.phone_last4 || '0000').slice(-4),
      contact_type: ['PHONE', 'KAKAO', 'INSTA'].includes(item.contact_type) ? item.contact_type : 'KAKAO',
      contact_value: String(item.contact_value || '').trim(),
      group_no: groupNo,
      attendance_status: 'ACTIVE',
      checked_in_at: null,
      consent_agreed_at: null,
    };
    store.db.participants.push(p);
    added.push(p);
  }
  rebuildAssignmentsInMemory(store.db, event.id);
  store.save();
  broadcastEvent(event.id, 'participants_bulk');
  res.status(201).json({ added });
});

app.post('/api/admin/events/:eventId/assignments/rebuild', (req, res) => {
  const event = store.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  rebuildAssignmentsInMemory(store.db, event.id);
  store.save();
  broadcastEvent(event.id, 'assignments');
  res.json({ ok: true });
});

app.post('/api/admin/events/:eventId/topics', (req, res) => {
  const event = store.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: '행사를 찾을 수 없습니다.' });
  const { category, question } = req.body;
  if (!question || !String(question).trim()) {
    return res.status(400).json({ error: '질문 내용을 입력해 주세요.' });
  }
  const topic = {
    id: `t-c-${crypto.randomUUID().slice(0, 6)}`,
    event_id: event.id,
    category: ['LIGHT', 'LIFE', 'LOVE'].includes(category) ? category : 'LIGHT',
    question: String(question).trim(),
    is_active: true,
  };
  store.db.icebreaking_topics.unshift(topic);
  store.save();
  broadcastEvent(event.id, 'topics');
  res.status(201).json({ topic });
});

app.patch('/api/admin/topics/:topicId', (req, res) => {
  const topic = store.db.icebreaking_topics.find((t) => t.id === req.params.topicId);
  if (!topic) return res.status(404).json({ error: '질문을 찾을 수 없습니다.' });
  if (req.body.is_active !== undefined) topic.is_active = Boolean(req.body.is_active);
  if (req.body.question !== undefined) topic.question = String(req.body.question).trim();
  store.save();
  res.json({ topic });
});

app.get('/api/admin/events/:eventId/export.csv', (req, res) => {
  const csv = store.exportCsv(req.params.eventId);
  if (!csv) return res.status(404).send('Event not found');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="rotation-results-${req.params.eventId}.csv"`);
  res.send(csv);
});

// Serve static frontend in production build
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, () => {
  console.log(`Rotation Dating Server listening on http://localhost:${PORT}`);
});
