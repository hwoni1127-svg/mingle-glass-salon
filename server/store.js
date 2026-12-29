import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CUSTOM_TAGS, DEFAULT_TOPICS, SEED_PARTICIPANTS } from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

function createInitialDb() {
  const eventId = 'evt-rot2601';
  const nowIso = new Date().toISOString();

  const event = {
    id: eventId,
    code: 'ROT2601',
    title: '성수동 직장인 3:3 로테이션 살롱',
    event_date: nowIso,
    table_count: 4,
    total_rounds: 4,
    round_duration_sec: 1200, // 20분
    fixed_gender: 'F',
    status: 'READY', // READY | ROUND_ACTIVE | ROUND_WAIT | VOTING | RESULT | EXPIRED
    current_round: 0,
    round_ends_at: null,
    paused_remaining_sec: null,
    announcement: null,
    announcement_at: null,
    custom_tags: structuredClone(DEFAULT_CUSTOM_TAGS),
    ended_at: null,
    expires_at: null,
    created_at: nowIso,
  };

  const participants = SEED_PARTICIPANTS.map((p) => ({
    ...p,
    event_id: eventId,
    attendance_status: 'ACTIVE', // ACTIVE | NO_SHOW | LEFT_EARLY
    checked_in_at: null,
    consent_agreed_at: null,
  }));

  const db = {
    events: [event],
    participants,
    table_assignments: [],
    icebreaking_topics: structuredClone(DEFAULT_TOPICS),
    table_topic_draws: [],
    memos: [],
    final_choices: [],
    matches: [],
  };

  rebuildAssignmentsInMemory(db, eventId);
  return db;
}

export function rebuildAssignmentsInMemory(db, eventId) {
  const event = db.events.find((e) => e.id === eventId);
  if (!event) return;

  db.table_assignments = db.table_assignments.filter((a) => a.event_id !== eventId);
  const eventParticipants = db.participants.filter((p) => p.event_id === eventId);

  const tableCount = Math.max(1, Number(event.table_count) || 4);
  const totalRounds = Math.max(1, Number(event.total_rounds) || 4);

  for (let r = 1; r <= totalRounds; r++) {
    for (const p of eventParticipants) {
      const groupNo = Math.min(Math.max(1, Number(p.group_no) || 1), tableCount);
      const tableNo =
        p.gender === event.fixed_gender
          ? groupNo
          : ((groupNo - 1 + (r - 1)) % tableCount) + 1;

      db.table_assignments.push({
        id: `asgn-${eventId}-${r}-${p.id}`,
        event_id: eventId,
        round_no: r,
        table_no: tableNo,
        participant_id: p.id,
      });
    }
  }
}

export class Store {
  constructor() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      try {
        this.db = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
      } catch {
        this.db = createInitialDb();
        this.save();
      }
    } else {
      this.db = createInitialDb();
      this.save();
    }
  }

  save() {
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.db, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  resetDemo() {
    this.db = createInitialDb();
    this.save();
    return this.db.events[0];
  }

  checkAndSyncEventState(event) {
    if (!event) return event;
    const now = Date.now();
    let changed = false;

    // 24시간 자동 만료 체크
    if (event.status === 'RESULT' && event.expires_at && now > Date.parse(event.expires_at)) {
      event.status = 'EXPIRED';
      changed = true;
    }

    // 타이머 자동 종료 체크 (ROUND_ACTIVE -> ROUND_WAIT)
    if (
      event.status === 'ROUND_ACTIVE' &&
      event.round_ends_at &&
      event.paused_remaining_sec == null &&
      now >= Date.parse(event.round_ends_at)
    ) {
      event.status = 'ROUND_WAIT';
      event.round_ends_at = null;
      changed = true;
    }

    if (changed) this.save();
    return event;
  }

  getEventByCode(code) {
    const event = this.db.events.find(
      (e) => e.code.toUpperCase() === String(code || '').trim().toUpperCase(),
    );
    return this.checkAndSyncEventState(event);
  }

  getEventById(id) {
    const event = this.db.events.find((e) => e.id === id);
    return this.checkAndSyncEventState(event);
  }

  listEvents() {
    return this.db.events.map((e) => this.checkAndSyncEventState(e));
  }

  createEvent(payload) {
    const code =
      (payload.code && String(payload.code).trim().toUpperCase()) ||
      `ROT${Math.floor(1000 + Math.random() * 9000)}`;
    if (this.getEventByCode(code)) {
      throw new Error('이미 사용 중인 행사 코드입니다.');
    }
    const id = `evt-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const event = {
      id,
      code,
      title: String(payload.title || '새 로테이션 소개팅').trim(),
      event_date: payload.event_date || nowIso,
      table_count: Math.max(1, Number(payload.table_count) || 4),
      total_rounds: Math.max(1, Number(payload.total_rounds) || 4),
      round_duration_sec: Math.max(60, Number(payload.round_duration_sec) || 1200),
      fixed_gender: payload.fixed_gender === 'M' ? 'M' : 'F',
      status: 'READY',
      current_round: 0,
      round_ends_at: null,
      paused_remaining_sec: null,
      announcement: null,
      announcement_at: null,
      custom_tags: structuredClone(DEFAULT_CUSTOM_TAGS),
      ended_at: null,
      expires_at: null,
      created_at: nowIso,
    };
    this.db.events.unshift(event);
    this.save();
    return event;
  }

  getUsedTopicIdsForTable(eventId, roundNo, tableNo) {
    const currentAssignments = this.db.table_assignments.filter(
      (a) => a.event_id === eventId && a.round_no === roundNo && a.table_no === tableNo,
    );
    const memberIds = new Set(currentAssignments.map((a) => a.participant_id));

    // 현재 테이블 멤버들이 이전 라운드들에서 속했던 (round_no, table_no) 집합
    const visitedRoundTables = new Set([`${roundNo}:${tableNo}`]);
    for (const a of this.db.table_assignments) {
      if (a.event_id === eventId && a.round_no < roundNo && memberIds.has(a.participant_id)) {
        visitedRoundTables.add(`${a.round_no}:${a.table_no}`);
      }
    }

    const usedTopicIds = new Set();
    for (const draw of this.db.table_topic_draws) {
      if (draw.event_id === eventId && visitedRoundTables.has(`${draw.round_no}:${draw.table_no}`)) {
        usedTopicIds.add(draw.topic_id);
      }
    }
    return usedTopicIds;
  }

  getAvailableTopicsForEvent(eventId) {
    return this.db.icebreaking_topics.filter(
      (t) => t.is_active && (t.event_id === null || t.event_id === eventId),
    );
  }

  drawTopicForTable(eventId, roundNo, tableNo, category, drawnById) {
    const usedIds = this.getUsedTopicIdsForTable(eventId, roundNo, tableNo);
    const allTopics = this.getAvailableTopicsForEvent(eventId);
    const pool = allTopics.filter((t) => {
      if (usedIds.has(t.id)) return false;
      if (category && category !== 'RANDOM' && t.category !== category) return false;
      return true;
    });

    if (pool.length === 0) {
      throw new Error('해당 카테고리의 미사용 주제를 모두 사용했습니다. 다른 카테고리나 랜덤을 선택해 주세요.');
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    const draw = {
      id: `draw-${crypto.randomUUID().slice(0, 8)}`,
      event_id: eventId,
      round_no: roundNo,
      table_no: tableNo,
      topic_id: chosen.id,
      drawn_by_id: drawnById,
      drawn_at: new Date().toISOString(),
    };
    this.db.table_topic_draws.push(draw);
    this.save();
    return { draw, topic: chosen };
  }

  computeMatches(eventId) {
    const activeIds = new Set(
      this.db.participants
        .filter((p) => p.event_id === eventId && p.attendance_status === 'ACTIVE')
        .map((p) => p.id),
    );

    const participantById = new Map(
      this.db.participants.filter((p) => p.event_id === eventId).map((p) => [p.id, p]),
    );

    const choices = this.db.final_choices.filter(
      (c) => c.event_id === eventId && activeIds.has(c.voter_id) && activeIds.has(c.target_id),
    );

    const choiceMap = new Map();
    for (const c of choices) {
      choiceMap.set(`${c.voter_id}->${c.target_id}`, c.rank);
    }

    this.db.matches = this.db.matches.filter((m) => m.event_id !== eventId);

    const created = [];
    const seenPairs = new Set();

    for (const c of choices) {
      const voter = participantById.get(c.voter_id);
      const target = participantById.get(c.target_id);
      if (!voter || !target || voter.gender === target.gender) continue;

      const reverseRank = choiceMap.get(`${c.target_id}->${c.voter_id}`);
      if (!reverseRank) continue;

      const maleId = voter.gender === 'M' ? voter.id : target.id;
      const femaleId = voter.gender === 'F' ? voter.id : target.id;
      const pairKey = `${maleId}:${femaleId}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const match = {
        id: `mtch-${crypto.randomUUID().slice(0, 8)}`,
        event_id: eventId,
        male_id: maleId,
        female_id: femaleId,
        male_rank: voter.gender === 'M' ? c.rank : reverseRank,
        female_rank: voter.gender === 'F' ? c.rank : reverseRank,
        created_at: new Date().toISOString(),
      };
      this.db.matches.push(match);
      created.push(match);
    }

    this.save();
    return created;
  }

  exportCsv(eventId) {
    const event = this.getEventById(eventId);
    if (!event) return '';
    const participants = this.db.participants.filter((p) => p.event_id === eventId);
    const byId = new Map(participants.map((p) => [p.id, p]));
    const matches = this.db.matches.filter((m) => m.event_id === eventId);
    const memos = this.db.memos.filter((m) => m.event_id === eventId);

    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [];

    lines.push('=== 상호 매칭 결과 ===');
    lines.push(['남성', '남성 직군', '남성 연락처', '남성 지망', '여성', '여성 직군', '여성 연락처', '여성 지망'].map(esc).join(','));
    for (const m of matches) {
      const male = byId.get(m.male_id);
      const female = byId.get(m.female_id);
      if (!male || !female) continue;
      lines.push(
        [
          `남 ${male.number}번 · ${male.name}`,
          male.job_category,
          `${male.contact_type}:${male.contact_value}`,
          `${m.male_rank}지망`,
          `여 ${female.number}번 · ${female.name}`,
          female.job_category,
          `${female.contact_type}:${female.contact_value}`,
          `${m.female_rank}지망`,
        ]
          .map(esc)
          .join(','),
      );
    }

    lines.push('');
    lines.push('=== 참가자 호감도 및 메모 내역 ===');
    lines.push(['작성자', '대상', '호감도', '빠른 인상 태그', '한줄 메모', '수정 시각'].map(esc).join(','));
    const levelLabel = { TOP: '가장 관심', GOOD: '관심', NORMAL: '보통', PASS: '패스' };
    for (const memo of memos) {
      const author = byId.get(memo.author_id);
      const target = byId.get(memo.target_id);
      if (!author || !target) continue;
      lines.push(
        [
          `${author.gender === 'M' ? '남' : '여'} ${author.number}번 · ${author.name}`,
          `${target.gender === 'M' ? '남' : '여'} ${target.number}번 · ${target.name}`,
          levelLabel[memo.interest_level] || '-',
          (memo.tags || []).join(' / '),
          memo.note || '',
          memo.updated_at || '',
        ]
          .map(esc)
          .join(','),
      );
    }

    return `\uFEFF${lines.join('\n')}`;
  }
}
