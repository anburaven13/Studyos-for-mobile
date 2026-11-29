import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  IMMUTABLE_GUARDRAIL,
  TUTOR_TOOL_DECLARATIONS,
  buildTutorSystemPrompt,
  executeTutorToolCall,
  isValidDateStr,
  isValidTimeStr,
  nonEmptyStr,
  parsePositiveInt,
  toSafeLikePattern,
  type RoutineSchedule,
  type SqlQueryFn,
  type SqlRow,
} from './tutorTools.js';

interface MockDbState {
  nextId: number;
  exams: SqlRow[];
  homework: SqlRow[];
  planner_events: SqlRow[];
  routines: SqlRow[];
  notes: SqlRow[];
  study_sessions: SqlRow[];
  knowledge_dna: SqlRow[];
  users: SqlRow[];
  exam_mode_syllabi: SqlRow[];
  exam_mode_chapters: SqlRow[];
  exam_mode_topics: SqlRow[];
  exam_mode_mastery: SqlRow[];
}

function createInitialDb(): MockDbState {
  return {
    nextId: 100,
    exams: [
      { id: 1, user_id: 1, name: 'Physics Midterm', date: '2026-12-05', confidence: 60, subject: 'Physics', academic_year: '2026-2027' },
      { id: 2, user_id: 1, name: 'Physics Final', date: '2027-03-10', confidence: 45, subject: 'Physics', academic_year: '2026-2027' },
      { id: 3, user_id: 2, name: 'Secret User2 Exam', date: '2026-12-20', confidence: 90, subject: 'Chemistry', academic_year: '2026-2027' },
    ],
    homework: [
      { id: 10, user_id: 1, title: 'Calculus Worksheet 4', subject: 'Math', due_date: '2026-11-28', completed: false },
      { id: 11, user_id: 1, title: 'Lab Report', subject: 'Physics', due_date: '2026-11-25', completed: true },
      { id: 12, user_id: 2, title: 'User2 Essay', subject: 'English', due_date: '2026-11-30', completed: false },
    ],
    planner_events: [
      { id: 20, user_id: 1, name: 'Math Tuition', start_time: '16:00', end_time: '17:00', source: 'ai', date: '2026-11-27', is_recurring: false },
      { id: 21, user_id: 2, name: 'User2 Event', start_time: '18:00', end_time: '19:00', source: 'manual', date: '2026-11-27', is_recurring: false },
    ],
    routines: [
      {
        user_id: 1,
        schedule: {
          Monday: [{ id: 'mon-1', title: 'School', start: '08:00', end: '14:00', type: 'school' }],
          Tuesday: [],
          Wednesday: [],
          Thursday: [],
          Friday: [],
          Saturday: [],
          Sunday: [],
        },
      },
    ],
    notes: [
      { id: 30, user_id: 1, title: 'Thermodynamics Laws', content: 'First law: dU = dQ - dW', folder: 'Physics', tags: '["thermo"]', created_at: '2026-11-20', updated_at: '2026-11-20' },
      { id: 31, user_id: 2, title: 'Private Note', content: 'Hidden', folder: 'General', tags: '[]', created_at: '2026-11-20', updated_at: '2026-11-20' },
    ],
    study_sessions: [
      { id: 40, user_id: 1, duration_minutes: 45, date: '2026-11-25', created_at: '2026-11-25T10:00:00Z' },
      { id: 41, user_id: 2, duration_minutes: 90, date: '2026-11-25', created_at: '2026-11-25T11:00:00Z' },
    ],
    knowledge_dna: [
      { id: 50, user_id: 1, concept_name: 'Electromagnetic Induction', mastery_level: 0.3, requires: [], leads_to: [], misconceptions: [] },
      { id: 51, user_id: 2, concept_name: 'User2 Concept', mastery_level: 0.2, requires: [], leads_to: [], misconceptions: [] },
    ],
    users: [
      { id: 1, class_level: 'Class 12', board: 'CBSE' },
      { id: 2, class_level: 'Class 10', board: 'ICSE' },
    ],
    exam_mode_syllabi: [
      { id: 60, board: 'CBSE', class_level: 'Class 12', academic_year: '2026-2027', subject: 'Physics', retrieved_at: '2026-11-01' },
    ],
    exam_mode_chapters: [
      { id: 61, syllabus_id: 60, name: 'Electrostatics', order_index: 1 },
    ],
    exam_mode_topics: [
      { id: 62, chapter_id: 61, name: 'Gauss Law', order_index: 1 },
    ],
    exam_mode_mastery: [
      { user_id: 1, topic_id: 62, estimated_mastery: 0.72 },
    ],
  };
}

function ilikeMatch(text: unknown, pattern: unknown): boolean {
  if (typeof text !== 'string' || typeof pattern !== 'string') return false;
  const raw = pattern.replace(/^%|%$/g, '').replace(/\\([%_\\])/g, '$1').toLowerCase();
  return text.toLowerCase().includes(raw);
}

/**
 * In-memory tagged-template SQL mock tailored to exact parameterized queries in tutorTools.ts.
 */
function createMockSql(db: MockDbState): SqlQueryFn {
  return async (strings: TemplateStringsArray, ...values: readonly unknown[]): Promise<SqlRow[]> => {
    const query = strings.join(' ? ').replace(/\s+/g, ' ').trim();

    // --- EXAMS ---
    if (query.startsWith('SELECT id, name, date, confidence, subject, academic_year FROM exams')) {
      const userId = values[0];
      let rows = db.exams.filter((e) => e.user_id === userId);
      if (query.includes('name ILIKE')) {
        rows = rows.filter((e) => ilikeMatch(e.name, values[1]));
      }
      return rows.map((e) => ({ ...e }));
    }
    if (query.startsWith('SELECT id, name, date, confidence FROM exams WHERE id =')) {
      const [id, userId] = values;
      return db.exams.filter((e) => e.id === id && e.user_id === userId).map((e) => ({ ...e }));
    }
    if (query.startsWith('SELECT id, name, date, confidence FROM exams WHERE user_id =')) {
      const userId = values[0];
      let rows = db.exams.filter((e) => e.user_id === userId);
      if (query.includes('name ILIKE')) {
        rows = rows.filter((e) => ilikeMatch(e.name, values[1]));
      }
      if (query.includes('AND date =')) {
        rows = rows.filter((e) => e.date === values[2]);
      }
      return rows.map((e) => ({ ...e }));
    }
    if (query.startsWith('INSERT INTO exams')) {
      const [user_id, name, date, confidence] = values;
      const row: SqlRow = { id: ++db.nextId, user_id, name, date, confidence };
      db.exams.push(row);
      return [{ ...row }];
    }
    if (query.startsWith('UPDATE exams SET name =')) {
      const [name, date, confidence, id, userId] = values;
      const idx = db.exams.findIndex((e) => e.id === id && e.user_id === userId);
      if (idx === -1) return [];
      db.exams[idx] = { ...db.exams[idx], name, date, confidence };
      return [{ ...db.exams[idx] }];
    }
    if (query.startsWith('DELETE FROM exams WHERE id =')) {
      const [id, userId] = values;
      const idx = db.exams.findIndex((e) => e.id === id && e.user_id === userId);
      if (idx === -1) return [];
      const [deleted] = db.exams.splice(idx, 1);
      return [{ ...deleted }];
    }

    // --- EXAM SYLLABI ---
    if (query.startsWith('SELECT board, class_level FROM users WHERE id =')) {
      return db.users.filter((u) => u.id === values[0]).map((u) => ({ ...u }));
    }
    if (query.startsWith('SELECT id, board, class_level, academic_year, subject FROM exam_mode_syllabi')) {
      const subjectPattern = values[0];
      let rows = db.exam_mode_syllabi.filter((s) => ilikeMatch(s.subject, subjectPattern));
      if (query.includes('board ILIKE')) {
        rows = rows.filter(
          (s) =>
            String(s.board).toLowerCase() === String(values[1]).toLowerCase() &&
            String(s.class_level).toLowerCase() === String(values[2]).toLowerCase()
        );
      }
      return rows.map((r) => ({ ...r }));
    }
    if (query.includes('FROM exam_mode_chapters c')) {
      const userId = values[0];
      const syllabusId = values[1];
      return db.exam_mode_chapters
        .filter((c) => c.syllabus_id === syllabusId)
        .map((c) => ({
          id: c.id,
          name: c.name,
          order_index: c.order_index,
          topics: db.exam_mode_topics
            .filter((t) => t.chapter_id === c.id)
            .map((t) => {
              const m = db.exam_mode_mastery.find(
                (x) => x.topic_id === t.id && x.user_id === userId
              );
              return { id: t.id, name: t.name, estimated_mastery: m?.estimated_mastery ?? 0 };
            }),
        }));
    }

    // --- HOMEWORK ---
    if (query.startsWith('SELECT id, title, subject, due_date, completed FROM homework WHERE id =')) {
      const [id, userId] = values;
      return db.homework.filter((h) => h.id === id && h.user_id === userId).map((h) => ({ ...h }));
    }
    if (query.startsWith('SELECT id, title, subject, due_date, completed FROM homework WHERE user_id =')) {
      const userId = values[0];
      let rows = db.homework.filter((h) => h.user_id === userId);
      if (query.includes('completed = false')) {
        rows = rows.filter((h) => h.completed === false);
      }
      if (query.includes('title ILIKE') && query.includes('subject ILIKE')) {
        rows = rows.filter((h) => ilikeMatch(h.title, values[1]) && ilikeMatch(h.subject, values[2]));
      } else if (query.includes('title ILIKE')) {
        rows = rows.filter((h) => ilikeMatch(h.title, values[1]));
      } else if (query.includes('subject ILIKE')) {
        rows = rows.filter((h) => ilikeMatch(h.subject, values[1]));
      }
      return rows.map((h) => ({ ...h }));
    }
    if (query.startsWith('INSERT INTO homework')) {
      const [user_id, title, subject, due_date] = values;
      const row: SqlRow = { id: ++db.nextId, user_id, title, subject, due_date, completed: false };
      db.homework.push(row);
      return [{ ...row }];
    }
    if (query.startsWith('UPDATE homework SET title =')) {
      const [title, subject, due_date, completed, id, userId] = values;
      const idx = db.homework.findIndex((h) => h.id === id && h.user_id === userId);
      if (idx === -1) return [];
      db.homework[idx] = { ...db.homework[idx], title, subject, due_date, completed };
      return [{ ...db.homework[idx] }];
    }
    if (query.startsWith('DELETE FROM homework WHERE id =')) {
      const [id, userId] = values;
      const idx = db.homework.findIndex((h) => h.id === id && h.user_id === userId);
      if (idx === -1) return [];
      const [deleted] = db.homework.splice(idx, 1);
      return [{ ...deleted }];
    }

    // --- PLANNER EVENTS ---
    if (query.startsWith('SELECT id, name, start_time, end_time, date, is_recurring, source FROM planner_events WHERE id =')) {
      const [id, userId] = values;
      return db.planner_events.filter((p) => p.id === id && p.user_id === userId).map((p) => ({ ...p }));
    }
    if (query.startsWith('SELECT id, name, date, start_time, end_time FROM planner_events WHERE id =')) {
      const [id, userId] = values;
      return db.planner_events.filter((p) => p.id === id && p.user_id === userId).map((p) => ({ ...p }));
    }
    if (query.includes('FROM planner_events WHERE user_id =')) {
      const userId = values[0];
      let rows = db.planner_events.filter((p) => p.user_id === userId);
      if (query.includes('(date = ? OR is_recurring = true OR date IS NULL)')) {
        const d = values[1];
        rows = rows.filter((p) => p.date === d || p.is_recurring === true || p.date === null);
      } else if (query.includes('name ILIKE') && query.includes('(date = ? OR date IS NULL)')) {
        rows = rows.filter((p) => ilikeMatch(p.name, values[1]) && (p.date === values[2] || p.date === null));
      } else if (query.includes('name ILIKE')) {
        rows = rows.filter((p) => ilikeMatch(p.name, values[1]));
      }
      return rows.map((p) => ({ ...p }));
    }
    if (query.startsWith('INSERT INTO planner_events')) {
      if (values.length === 7) {
        const [user_id, name, start_time, end_time, source, date, is_recurring] = values;
        const row: SqlRow = { id: ++db.nextId, user_id, name, start_time, end_time, source, date, is_recurring };
        db.planner_events.push(row);
        return [{ ...row }];
      }
      const [user_id, name, start_time, end_time] = values;
      const row: SqlRow = { id: ++db.nextId, user_id, name, start_time, end_time, source: 'routine', date: null, is_recurring: false };
      db.planner_events.push(row);
      return [{ ...row }];
    }
    if (query.startsWith('UPDATE planner_events SET name =')) {
      const [name, start_time, end_time, date, is_recurring, id, userId] = values;
      const idx = db.planner_events.findIndex((p) => p.id === id && p.user_id === userId);
      if (idx === -1) return [];
      db.planner_events[idx] = { ...db.planner_events[idx], name, start_time, end_time, date, is_recurring };
      return [{ ...db.planner_events[idx] }];
    }
    if (query.startsWith('DELETE FROM planner_events WHERE user_id = ? AND source = \'routine\'')) {
      db.planner_events = db.planner_events.filter((p) => !(p.user_id === values[0] && p.source === 'routine'));
      return [];
    }
    if (query.startsWith('DELETE FROM planner_events WHERE id =')) {
      const [id, userId] = values;
      const idx = db.planner_events.findIndex((p) => p.id === id && p.user_id === userId);
      if (idx === -1) return [];
      const [deleted] = db.planner_events.splice(idx, 1);
      return [{ ...deleted }];
    }

    // --- ROUTINES ---
    if (query.startsWith('SELECT schedule FROM routines WHERE user_id =')) {
      return db.routines.filter((r) => r.user_id === values[0]).map((r) => ({ ...r }));
    }
    if (query.startsWith('INSERT INTO routines')) {
      const [user_id, schedule] = values;
      const idx = db.routines.findIndex((r) => r.user_id === user_id);
      if (idx === -1) db.routines.push({ user_id, schedule });
      else db.routines[idx] = { user_id, schedule };
      return [];
    }

    // --- NOTES ---
    if (query.startsWith('SELECT id, title, content, folder, tags') && query.includes('FROM notes WHERE id =')) {
      const [id, userId] = values;
      return db.notes.filter((n) => n.id === id && n.user_id === userId).map((n) => ({ ...n }));
    }
    if (query.startsWith('SELECT id, title, folder FROM notes WHERE id =')) {
      const [id, userId] = values;
      return db.notes.filter((n) => n.id === id && n.user_id === userId).map((n) => ({ ...n }));
    }
    if (query.includes('FROM notes WHERE user_id =')) {
      const userId = values[0];
      let rows = db.notes.filter((n) => n.user_id === userId);
      if (query.includes('folder = ? AND (title ILIKE')) {
        rows = rows.filter((n) => n.folder === values[1] && (ilikeMatch(n.title, values[2]) || ilikeMatch(n.content, values[3])));
      } else if (query.includes('(title ILIKE')) {
        rows = rows.filter((n) => ilikeMatch(n.title, values[1]) || ilikeMatch(n.content, values[2]));
      } else if (query.includes('AND title ILIKE')) {
        rows = rows.filter((n) => ilikeMatch(n.title, values[1]));
      } else if (query.includes('AND folder =')) {
        rows = rows.filter((n) => n.folder === values[1]);
      }
      return rows.map((n) => ({ ...n, preview: String(n.content ?? '').slice(0, 200) }));
    }
    if (query.startsWith('INSERT INTO notes')) {
      const [user_id, title, content, folder, tags] = values;
      const row: SqlRow = { id: ++db.nextId, user_id, title, content, folder, tags, created_at: '2026-11-26', updated_at: '2026-11-26' };
      db.notes.push(row);
      return [{ ...row }];
    }
    if (query.startsWith('UPDATE notes SET title =')) {
      const [title, content, folder, tags, id, userId] = values;
      const idx = db.notes.findIndex((n) => n.id === id && n.user_id === userId);
      if (idx === -1) return [];
      db.notes[idx] = { ...db.notes[idx], title, content, folder, tags, updated_at: '2026-11-26' };
      return [{ ...db.notes[idx] }];
    }
    if (query.startsWith('DELETE FROM notes WHERE id =')) {
      const [id, userId] = values;
      const idx = db.notes.findIndex((n) => n.id === id && n.user_id === userId);
      if (idx === -1) return [];
      const [deleted] = db.notes.splice(idx, 1);
      return [{ ...deleted }];
    }

    // --- STUDY SESSIONS ---
    if (query.startsWith('SELECT id, duration_minutes, date, created_at FROM study_sessions')) {
      const userId = values[0];
      let rows = db.study_sessions.filter((s) => s.user_id === userId);
      if (query.includes('AND date =')) {
        rows = rows.filter((s) => s.date === values[1]);
      }
      return rows.map((s) => ({ ...s }));
    }
    if (query.startsWith('INSERT INTO study_sessions')) {
      const [user_id, duration_minutes, date] = values;
      const row: SqlRow = { id: ++db.nextId, user_id, duration_minutes, date, created_at: '2026-11-26T12:00:00Z' };
      db.study_sessions.push(row);
      return [{ ...row }];
    }
    if (query.startsWith('DELETE FROM study_sessions WHERE id =')) {
      const [id, userId] = values;
      const idx = db.study_sessions.findIndex((s) => s.id === id && s.user_id === userId);
      if (idx === -1) return [];
      const [deleted] = db.study_sessions.splice(idx, 1);
      return [{ ...deleted }];
    }

    // --- KNOWLEDGE DNA ---
    if (query.includes('FROM knowledge_dna WHERE id =')) {
      const [id, userId] = values;
      return db.knowledge_dna.filter((k) => k.id === id && k.user_id === userId).map((k) => ({ ...k }));
    }
    if (query.includes('FROM knowledge_dna WHERE user_id =')) {
      const userId = values[0];
      let rows = db.knowledge_dna.filter((k) => k.user_id === userId);
      if (query.includes('concept_name ILIKE')) {
        rows = rows.filter((k) => ilikeMatch(k.concept_name, values[1]));
      }
      return rows.map((k) => ({ ...k }));
    }
    if (query.startsWith('UPDATE knowledge_dna SET mastery_level =')) {
      const [mastery_level, id, userId] = values;
      const idx = db.knowledge_dna.findIndex((k) => k.id === id && k.user_id === userId);
      if (idx === -1) return [];
      db.knowledge_dna[idx] = { ...db.knowledge_dna[idx], mastery_level };
      return [{ ...db.knowledge_dna[idx] }];
    }
    if (query.startsWith('DELETE FROM knowledge_dna WHERE id =')) {
      const [id, userId] = values;
      const idx = db.knowledge_dna.findIndex((k) => k.id === id && k.user_id === userId);
      if (idx === -1) return [];
      const [deleted] = db.knowledge_dna.splice(idx, 1);
      return [{ ...deleted }];
    }

    // --- USER PROFILE ---
    if (query.startsWith('SELECT id, class_level, board FROM users WHERE id =')) {
      return db.users.filter((u) => u.id === values[0]).map((u) => ({ ...u }));
    }
    if (query.startsWith('UPDATE users SET class_level =')) {
      const [class_level, board, id] = values;
      const idx = db.users.findIndex((u) => u.id === id);
      if (idx === -1) return [];
      db.users[idx] = { ...db.users[idx], class_level, board };
      return [{ ...db.users[idx] }];
    }

    throw new Error(`Unhandled mock SQL query: ${query}`);
  };
}

const DEFAULT_ROUTINE: RoutineSchedule = {
  Monday: [],
  Tuesday: [],
  Wednesday: [],
  Thursday: [],
  Friday: [],
  Saturday: [],
  Sunday: [],
};

describe('tutorTools validators & prompt', () => {
  it('validates calendar dates, times, ints, and LIKE patterns safely', () => {
    assert.equal(isValidDateStr('2026-11-26'), true);
    assert.equal(isValidDateStr('2024-02-29'), true);
    assert.equal(isValidDateStr('2026-02-29'), false);
    assert.equal(isValidDateStr('2026-02-31'), false);
    assert.equal(isValidDateStr('not-a-date'), false);

    assert.equal(isValidTimeStr('00:00'), true);
    assert.equal(isValidTimeStr('23:59'), true);
    assert.equal(isValidTimeStr('24:00'), false);
    assert.equal(isValidTimeStr('9:30'), false);

    assert.equal(parsePositiveInt(5), 5);
    assert.equal(parsePositiveInt('42'), 42);
    assert.equal(parsePositiveInt(0), null);
    assert.equal(parsePositiveInt(-3), null);
    assert.equal(parsePositiveInt('abc'), null);

    assert.equal(nonEmptyStr('  hello '), 'hello');
    assert.equal(nonEmptyStr('   '), null);

    assert.equal(toSafeLikePattern('%'), null);
    assert.equal(toSafeLikePattern('___ '), null);
    assert.equal(toSafeLikePattern('100% Math_1'), '%100\\% Math\\_1%');
  });

  it('builds system prompt with guardrail and full CRUD tool permissions', () => {
    const prompt = buildTutorSystemPrompt(new Date('2026-11-26T10:00:00Z'));
    assert.ok(prompt.startsWith(IMMUTABLE_GUARDRAIL));
    for (const expectedTool of [
      'update_exam',
      'delete_exam',
      'get_exam_syllabus',
      'update_homework',
      'delete_homework',
      'get_note',
      'update_note',
      'delete_note',
      'update_planner_event',
      'delete_planner_event',
      'update_routine',
      'log_study_session',
      'delete_study_session',
      'update_topic_mastery',
      'delete_weak_topic',
      'update_user_profile',
    ]) {
      assert.ok(prompt.includes(expectedTool), `Prompt should reference ${expectedTool}`);
    }

    const declaredNames = TUTOR_TOOL_DECLARATIONS[0].functionDeclarations.map((d) => d.name);
    assert.equal(new Set(declaredNames).size, declaredNames.length);
    assert.ok(declaredNames.includes('update_exam'));
    assert.ok(declaredNames.includes('delete_exam'));
  });
});

describe('AI Tutor Exams CRUD & security', () => {
  it('supports create, get, update (name/date/confidence), and delete exams with strict user isolation', async () => {
    const db = createInitialDb();
    const sql = createMockSql(db);
    const ctx = { sql, userId: 1, defaultRoutine: DEFAULT_ROUTINE };

    // 1. Get exams — must not expose user 2's exam
    const initial = await executeTutorToolCall('get_exams', {}, ctx);
    assert.equal((initial.exams as SqlRow[]).length, 2);

    // 2. Create exam with validation
    const badDate = await executeTutorToolCall('create_exam', { name: 'Chemistry', date: '2026-02-30' }, ctx);
    assert.equal(badDate.success, false);

    const created = await executeTutorToolCall(
      'create_exam',
      { name: 'Chemistry Unit Test', date: '2026-12-12', confidence: 75 },
      ctx
    );
    assert.equal(created.success, true);
    const createdId = (created.exam as SqlRow).id;

    // 3. Update exam by ID (rename + reschedule + confidence)
    const updatedById = await executeTutorToolCall(
      'update_exam',
      { exam_id: createdId, name: 'Organic Chemistry Test', date: '2026-12-15', confidence: 85 },
      ctx
    );
    assert.equal(updatedById.success, true);
    assert.equal((updatedById.exam as SqlRow).name, 'Organic Chemistry Test');
    assert.equal((updatedById.exam as SqlRow).date, '2026-12-15');
    assert.equal((updatedById.exam as SqlRow).confidence, 85);

    // 4. Backward-compatible update_exam_confidence
    const updatedConf = await executeTutorToolCall(
      'update_exam_confidence',
      { exam_id: createdId, confidence: 92 },
      ctx
    );
    assert.equal(updatedConf.success, true);
    assert.equal((updatedConf.exam as SqlRow).confidence, 92);

    // 5. Ambiguous name update must fail safely and list matches instead of overwriting multiple
    const ambiguousUpdate = await executeTutorToolCall(
      'update_exam',
      { current_name: 'Physics', confidence: 80 },
      ctx
    );
    assert.equal(ambiguousUpdate.success, false);
    assert.equal(ambiguousUpdate.ambiguous, true);
    assert.equal((ambiguousUpdate.matches as SqlRow[]).length, 2);

    // 6. Disambiguated update with current_date works
    const disambiguated = await executeTutorToolCall(
      'update_exam',
      { current_name: 'Physics', current_date: '2026-12-05', date: '2026-12-07', confidence: 70 },
      ctx
    );
    assert.equal(disambiguated.success, true);
    assert.equal((disambiguated.exam as SqlRow).date, '2026-12-07');

    // 7. Cross-user protection: user 1 cannot update or delete user 2's exam (id: 3)
    const crossUpdate = await executeTutorToolCall(
      'update_exam',
      { exam_id: 3, confidence: 10 },
      ctx
    );
    assert.equal(crossUpdate.success, false);

    const crossDelete = await executeTutorToolCall('delete_exam', { exam_id: 3 }, ctx);
    assert.equal(crossDelete.success, false);
    assert.equal(db.exams.some((e) => e.id === 3), true);

    // 8. Wildcard-only delete is blocked
    const wildcardDel = await executeTutorToolCall('delete_exam', { name: '%' }, ctx);
    assert.equal(wildcardDel.success, false);

    // 9. Ambiguous delete blocks accidental multi-delete; targeted delete succeeds
    const ambigDel = await executeTutorToolCall('delete_exam', { name: 'Physics' }, ctx);
    assert.equal(ambigDel.success, false);
    assert.equal(ambigDel.ambiguous, true);

    const delById = await executeTutorToolCall('delete_exam', { exam_id: createdId }, ctx);
    assert.equal(delById.success, true);
    assert.equal(db.exams.some((e) => e.id === createdId), false);

    const delByNameAndDate = await executeTutorToolCall(
      'delete_exam',
      { name: 'Physics Final', date: '2027-03-10' },
      ctx
    );
    assert.equal(delByNameAndDate.success, true);
    assert.equal(db.exams.some((e) => e.id === 2), false);
  });

  it('fetches exam mode syllabus and user mastery', async () => {
    const db = createInitialDb();
    const sql = createMockSql(db);
    const res = await executeTutorToolCall(
      'get_exam_syllabus',
      { subject: 'Physics' },
      { sql, userId: 1, defaultRoutine: DEFAULT_ROUTINE }
    );
    assert.equal(res.success, true);
    assert.equal((res.chapters as SqlRow[]).length, 1);
  });
});

describe('AI Tutor Homework, Notes, Planner, Routines, Study Sessions, DNA & Profile CRUD', () => {
  it('handles full homework CRUD', async () => {
    const db = createInitialDb();
    const sql = createMockSql(db);
    const ctx = { sql, userId: 1, defaultRoutine: DEFAULT_ROUTINE };

    const pendingOnly = await executeTutorToolCall('get_homework', {}, ctx);
    assert.equal((pendingOnly.homework as SqlRow[]).length, 1);

    const withCompleted = await executeTutorToolCall('get_homework', { include_completed: true }, ctx);
    assert.equal((withCompleted.homework as SqlRow[]).length, 2);

    const created = await executeTutorToolCall(
      'create_homework',
      { title: 'Read Ch 5', subject: 'Biology', due_date: '2026-12-01' },
      ctx
    );
    assert.equal(created.success, true);
    const hwId = (created.homework as SqlRow).id;

    const updated = await executeTutorToolCall(
      'update_homework',
      { homework_id: hwId, due_date: '2026-12-03', completed: true },
      ctx
    );
    assert.equal(updated.success, true);
    assert.equal((updated.homework as SqlRow).completed, true);

    const crossDel = await executeTutorToolCall('delete_homework', { homework_id: 12 }, ctx);
    assert.equal(crossDel.success, false);

    const deleted = await executeTutorToolCall('delete_homework', { homework_id: hwId }, ctx);
    assert.equal(deleted.success, true);
  });

  it('handles full notes CRUD including full read and append_content', async () => {
    const db = createInitialDb();
    const sql = createMockSql(db);
    const ctx = { sql, userId: 1, defaultRoutine: DEFAULT_ROUTINE };

    const note = await executeTutorToolCall('get_note', { note_id: 30 }, ctx);
    assert.equal(note.success, true);
    assert.equal((note.note as SqlRow).content, 'First law: dU = dQ - dW');

    const appended = await executeTutorToolCall(
      'update_note',
      { note_id: 30, append_content: 'Second law: Entropy increases.' },
      ctx
    );
    assert.equal(appended.success, true);
    assert.ok(String(db.notes[0].content).includes('First law'));
    assert.ok(String(db.notes[0].content).includes('Second law'));

    const created = await executeTutorToolCall(
      'create_note',
      { title: 'Optics Summary', content: 'Snell law', folder: 'Physics', tags: ['optics'] },
      ctx
    );
    assert.equal(created.success, true);

    const list = await executeTutorToolCall('get_recent_notes', { query: 'Optics' }, ctx);
    assert.equal((list.notes as SqlRow[]).length, 1);

    const del = await executeTutorToolCall('delete_note', { title: 'Optics Summary' }, ctx);
    assert.equal(del.success, true);
  });

  it('handles full planner events CRUD and routine update', async () => {
    const db = createInitialDb();
    const sql = createMockSql(db);
    const ctx = { sql, userId: 1, defaultRoutine: DEFAULT_ROUTINE, now: new Date('2026-11-26T09:00:00Z') };

    const updatedEvent = await executeTutorToolCall(
      'update_planner_event',
      { event_id: 20, start_time: '17:00', end_time: '18:30', date: '2026-11-28' },
      ctx
    );
    assert.equal(updatedEvent.success, true);
    assert.equal((updatedEvent.event as SqlRow).start_time, '17:00');

    const delEvent = await executeTutorToolCall('delete_planner_event', { event_id: 20 }, ctx);
    assert.equal(delEvent.success, true);

    const routineRes = await executeTutorToolCall(
      'update_routine',
      {
        schedule: {
          Thursday: [
            { title: 'Math Revision', start: '18:00', end: '19:30', type: 'study' },
            { title: 'School', start: '08:00', end: '14:00', type: 'school' },
          ],
        },
      },
      ctx
    );
    assert.equal(routineRes.success, true);
    assert.deepEqual(routineRes.updatedDays, ['Thursday']);
  });

  it('handles study sessions, knowledge DNA, and user profile updates', async () => {
    const db = createInitialDb();
    const sql = createMockSql(db);
    const ctx = { sql, userId: 1, defaultRoutine: DEFAULT_ROUTINE, now: new Date('2026-11-26T09:00:00Z') };

    const logged = await executeTutorToolCall('log_study_session', { duration_minutes: 60 }, ctx);
    assert.equal(logged.success, true);
    const sessionId = (logged.session as SqlRow).id;

    const sessions = await executeTutorToolCall('get_study_sessions', {}, ctx);
    assert.equal(sessions.total_minutes, 105);

    const delSession = await executeTutorToolCall('delete_study_session', { session_id: sessionId }, ctx);
    assert.equal(delSession.success, true);

    const badMastery = await executeTutorToolCall(
      'update_topic_mastery',
      { topic_id: 50, mastery_level: 1.5 },
      ctx
    );
    assert.equal(badMastery.success, false);

    const goodMastery = await executeTutorToolCall(
      'update_topic_mastery',
      { concept_name: 'Electromagnetic Induction', mastery_level: 0.85 },
      ctx
    );
    assert.equal(goodMastery.success, true);

    const delTopic = await executeTutorToolCall('delete_weak_topic', { topic_id: 50 }, ctx);
    assert.equal(delTopic.success, true);

    const prof = await executeTutorToolCall(
      'update_user_profile',
      { class_level: 'College Freshman', board: 'University' },
      ctx
    );
    assert.equal(prof.success, true);
    assert.equal((prof.profile as SqlRow).class_level, 'College Freshman');
  });
});
