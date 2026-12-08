import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createRequire } from 'module';
import dotenv from 'dotenv';

dotenv.config();

const require = createRequire(import.meta.url);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_URL);

// Initialize SQLite database (use /tmp on Vercel serverless where /var/task is read-only)
const dataDir = isVercel ? '/tmp/argus-data' : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

interface SqliteRunResult {
  lastInsertRowid: number | bigint;
  changes: number;
}

interface SqliteStatement {
  run: (...params: unknown[]) => SqliteRunResult;
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
}

interface SqliteDb {
  exec: (sql: string) => unknown;
  pragma: (source: string) => unknown;
  prepare: (sql: string) => SqliteStatement;
  transaction: <TArgs extends unknown[], TResult>(
    fn: (...args: TArgs) => TResult
  ) => (...args: TArgs) => TResult;
}

function openSqliteDatabase(dbPath: string): SqliteDb {
  try {
    const BetterSqlite3 = require('better-sqlite3') as new (p: string) => SqliteDb;
    return new BetterSqlite3(dbPath);
  } catch (err) {
    // Fallback to Node.js 22+ built-in node:sqlite when native better-sqlite3 binary is unavailable (e.g. Vercel serverless)
    const nodeSqlite = require('node:sqlite') as {
      DatabaseSync: new (p: string) => {
        exec: (sql: string) => void;
        prepare: (sql: string) => {
          run: (...params: unknown[]) => { lastInsertRowid: number | bigint; changes: number | bigint };
          get: (...params: unknown[]) => Record<string, unknown> | undefined;
          all: (...params: unknown[]) => Array<Record<string, unknown>>;
        };
      };
    };
    if (!nodeSqlite?.DatabaseSync) {
      throw err;
    }
    const rawDb = new nodeSqlite.DatabaseSync(dbPath);
    const normalizeParams = (params: unknown[]) =>
      params.map((p) => (p === undefined ? null : p));
    return {
      exec: (sql: string) => rawDb.exec(sql),
      pragma: (source: string) => rawDb.exec(`PRAGMA ${source}`),
      prepare: (sql: string) => {
        const stmt = rawDb.prepare(sql);
        return {
          run: (...params: unknown[]) => {
            const res = stmt.run(...normalizeParams(params));
            return {
              lastInsertRowid: Number(res.lastInsertRowid),
              changes: Number(res.changes),
            };
          },
          get: (...params: unknown[]) => {
            const row = stmt.get(...normalizeParams(params));
            return row ? { ...row } : undefined;
          },
          all: (...params: unknown[]) => {
            const rows = stmt.all(...normalizeParams(params));
            return rows.map((r) => ({ ...r }));
          },
        };
      },
      transaction: <TArgs extends unknown[], TResult>(fn: (...args: TArgs) => TResult) => {
        return (...args: TArgs): TResult => {
          rawDb.exec('BEGIN');
          try {
            const result = fn(...args);
            rawDb.exec('COMMIT');
            return result;
          } catch (txErr) {
            try {
              rawDb.exec('ROLLBACK');
            } catch {
              // Ignore rollback failure
            }
            throw txErr;
          }
        };
      },
    };
  }
}

const db = openSqliteDatabase(path.join(dataDir, 'argus.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Create database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('Admin', 'Guru', 'Wali Kelas')),
    full_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    full_name TEXT NOT NULL,
    login_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS school_settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    school_name TEXT NOT NULL DEFAULT 'SMP Negeri Harapan Bangsa',
    principal_name TEXT NOT NULL DEFAULT '',
    nuptk TEXT NOT NULL DEFAULT '',
    npsn TEXT NOT NULL DEFAULT '',
    accreditation TEXT NOT NULL DEFAULT 'A',
    curriculum TEXT NOT NULL DEFAULT 'Kurikulum Merdeka',
    postal_code TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    logo_data TEXT NOT NULL DEFAULT '',
    apps_script_url TEXT NOT NULL DEFAULT '',
    spreadsheet_url TEXT NOT NULL DEFAULT '',
    vercel_url TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  INSERT OR IGNORE INTO school_settings (id) VALUES (1);

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    gender TEXT NOT NULL CHECK(gender IN ('Laki-laki', 'Perempuan')),
    grade TEXT NOT NULL CHECK(grade IN ('7', '8', '9')),
    rombel TEXT NOT NULL CHECK(rombel IN ('A', 'B', 'C', 'D')),
    class_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    gender TEXT NOT NULL CHECK(gender IN ('Laki-laki', 'Perempuan')),
    subject TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS teacher_subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL,
    subject_id INTEGER NOT NULL,
    grade TEXT NOT NULL,
    rombel TEXT NOT NULL,
    class_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS homeroom_teachers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL,
    grade TEXT NOT NULL,
    rombel TEXT NOT NULL,
    class_name TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (teacher_id) REFERENCES teachers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS teaching_journals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER,
    teacher_name TEXT NOT NULL,
    date TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject_name TEXT NOT NULL DEFAULT '',
    lesson_hour TEXT NOT NULL,
    learning_outcome TEXT NOT NULL,
    learning_objective TEXT NOT NULL,
    kbm TEXT NOT NULL,
    reflection_assessment TEXT NOT NULL,
    absent_students TEXT NOT NULL DEFAULT '-',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS kktp_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    teacher_id INTEGER NOT NULL,
    subject_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    semester TEXT NOT NULL,
    interval_value INTEGER NOT NULL DEFAULT 75,
    tp_list TEXT NOT NULL DEFAULT '["TP 1: Memahami konsep dasar materi","TP 2: Menganalisis dan menerapkan konsep","TP 3: Menyelesaikan masalah kontekstual"]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(teacher_id, subject_name, class_name, academic_year, semester)
  );

  CREATE TABLE IF NOT EXISTS student_grades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    teacher_id INTEGER NOT NULL,
    subject_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    academic_year TEXT NOT NULL,
    semester TEXT NOT NULL,
    sumatif_scores TEXT NOT NULL DEFAULT '[]',
    sts REAL,
    sas REAL,
    sisipan_score REAL,
    sisipan_competency TEXT NOT NULL DEFAULT '',
    final_score REAL,
    final_competency TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    UNIQUE(student_id, teacher_id, subject_name, class_name, academic_year, semester)
  );

  CREATE TABLE IF NOT EXISTS student_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    class_name TEXT NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('H', 'S', 'I', 'A')),
    recorded_by TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    UNIQUE(student_id, date)
  );
`);

// Migrate legacy users table if CHECK constraint did not include 'Wali Kelas'
const usersSchemaRow = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
  .get() as { sql?: string } | undefined;
if (usersSchemaRow?.sql && !usersSchemaRow.sql.includes('Wali Kelas')) {
  db.pragma('foreign_keys = OFF');
  db.exec(`
    BEGIN TRANSACTION;
    CREATE TABLE users_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('Admin', 'Guru', 'Wali Kelas')),
      full_name TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    INSERT INTO users_new (id, username, password_hash, role, full_name, created_at)
      SELECT id, username, password_hash, role, full_name, created_at FROM users;
    DROP TABLE users;
    ALTER TABLE users_new RENAME TO users;
    COMMIT;
  `);
  db.pragma('foreign_keys = ON');
}

// Allowed Apps Script URL validation to prevent SSRF
function isValidAppsScriptUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

// Auto-apply deployment environment defaults (AI Studio Secrets / Vercel Env Vars)
(() => {
  const envGas = (process.env.APPS_SCRIPT_URL || '').trim();
  const envSheet = (process.env.SPREADSHEET_URL || '').trim();
  const rawVercel = (process.env.VERCEL_URL || '').trim();
  const envVercel = rawVercel
    ? rawVercel.startsWith('http://') || rawVercel.startsWith('https://')
      ? rawVercel
      : `https://${rawVercel}`
    : '';

  const current = db.prepare('SELECT apps_script_url, spreadsheet_url, vercel_url FROM school_settings WHERE id = 1').get() as
    | { apps_script_url: string; spreadsheet_url: string; vercel_url: string }
    | undefined;

  const nextGas = envGas && isValidAppsScriptUrl(envGas) ? envGas : current?.apps_script_url || '';
  const nextSheet = current?.spreadsheet_url || envSheet;
  const nextVercel = current?.vercel_url || envVercel;

  if (
    nextGas !== (current?.apps_script_url || '') ||
    nextSheet !== (current?.spreadsheet_url || '') ||
    nextVercel !== (current?.vercel_url || '')
  ) {
    db.prepare(
      'UPDATE school_settings SET apps_script_url = ?, spreadsheet_url = ?, vercel_url = ? WHERE id = 1'
    ).run(nextGas, nextSheet, nextVercel);
  }
})();

// Security helpers
const IN_MEMORY_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
function getSessionSigningKey(): string {
  return (
    (process.env.SESSION_SECRET || '').trim() ||
    (process.env.APPS_SCRIPT_SYNC_KEY || '').trim() ||
    (process.env.ADMIN_PASSWORD || '').trim() ||
    IN_MEMORY_SESSION_SECRET
  );
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.includes(':')) {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, keyHex] = parts;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  }
  // Support SHA-256 hex hashes created directly inside Google Apps Script Index.html
  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const digest = crypto.createHash('sha256').update(password).digest();
    const storedBuf = Buffer.from(storedHash, 'hex');
    if (digest.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(digest, storedBuf);
  }
  return false;
}

function hmacSign(data: string): string {
  return crypto.createHmac('sha256', getSessionSigningKey()).update(data).digest('base64url');
}

function verifyHmac(data: string, sig: string): boolean {
  const expected = hmacSign(data);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Captcha challenge store + stateless signed challenge fallback for serverless instances
interface CaptchaEntry {
  answer: string;
  question: string;
  expiresAt: number;
}
const captchaStore = new Map<string, CaptchaEntry>();
const usedCaptchaIds = new Set<string>();

function cleanupCaptchas() {
  const now = Date.now();
  for (const [id, entry] of captchaStore.entries()) {
    if (entry.expiresAt < now) {
      captchaStore.delete(id);
    }
  }
}

function generateCaptcha(): { captchaId: string; question: string } {
  cleanupCaptchas();
  const useMath = Math.random() > 0.4;
  let answer = '';
  let question = '';
  if (useMath) {
    const a = Math.floor(Math.random() * 15) + 3;
    const b = Math.floor(Math.random() * 12) + 2;
    const ops = ['+', '-'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    const x = op === '-' && a < b ? b : a;
    const y = op === '-' && a < b ? a : b;
    answer = op === '+' ? String(x + y) : String(x - y);
    question = `${x} ${op} ${y} = ?`;
  } else {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    answer = code;
    question = code;
  }

  const nonce = crypto.randomUUID();
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const answerHash = crypto.createHash('sha256').update(answer.toUpperCase()).digest('hex');
  const payload = Buffer.from(JSON.stringify({ nonce, answerHash, expiresAt })).toString('base64url');
  const captchaId = `${payload}.${hmacSign(payload)}`;
  captchaStore.set(captchaId, { answer, question, expiresAt });
  return { captchaId, question };
}

function verifyCaptchaChallenge(captchaId: string, answerInput: string): boolean {
  if (usedCaptchaIds.has(captchaId)) return false;
  const normalized = answerInput.trim().toUpperCase();
  if (!normalized) return false;

  const entry = captchaStore.get(captchaId);
  if (entry) {
    captchaStore.delete(captchaId);
    usedCaptchaIds.add(captchaId);
    return entry.expiresAt >= Date.now() && entry.answer.toUpperCase() === normalized;
  }

  // Stateless HMAC verification across Vercel serverless containers
  const dotIdx = captchaId.indexOf('.');
  if (dotIdx <= 0) return false;
  const payload = captchaId.slice(0, dotIdx);
  const sig = captchaId.slice(dotIdx + 1);
  if (!verifyHmac(payload, sig)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      nonce?: string;
      answerHash?: string;
      expiresAt?: number;
    };
    if (!decoded?.expiresAt || decoded.expiresAt < Date.now() || !decoded.answerHash) {
      return false;
    }
    const inputHash = crypto.createHash('sha256').update(normalized).digest('hex');
    const a = Buffer.from(inputHash);
    const b = Buffer.from(decoded.answerHash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    usedCaptchaIds.add(captchaId);
    return true;
  } catch {
    return false;
  }
}

interface AuthSession {
  token: string;
  user_id: number;
  username: string;
  role: 'Admin' | 'Guru' | 'Wali Kelas';
  full_name: string;
  login_at: string;
  expires_at: string;
}

interface AuthedRequest extends Request {
  session?: AuthSession;
}

const revokedTokenSet = new Set<string>();

function signSessionToken(payload: Omit<AuthSession, 'token' | 'expires_at'>): string {
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      jti: crypto.randomUUID(),
    })
  ).toString('base64url');
  return `${body}.${hmacSign(body)}`;
}

function verifySignedSessionToken(token: string): AuthSession | null {
  if (revokedTokenSet.has(token)) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!verifyHmac(body, sig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      user_id?: number;
      username?: string;
      role?: 'Admin' | 'Guru' | 'Wali Kelas';
      full_name?: string;
      login_at?: string;
    };
    if (!parsed?.user_id || !parsed?.username || !parsed?.role) return null;
    return {
      token,
      user_id: parsed.user_id,
      username: parsed.username,
      role: parsed.role,
      full_name: parsed.full_name || parsed.username,
      login_at: parsed.login_at || new Date().toISOString(),
      expires_at: 'never',
    };
  } catch {
    return null;
  }
}

function getAuthenticatedSession(req: Request): AuthSession | null {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token || revokedTokenSet.has(token)) return null;

  const signed = verifySignedSessionToken(token);
  if (signed) return signed;

  const dbSession = db
    .prepare('SELECT * FROM sessions WHERE token = ?')
    .get(token) as AuthSession | undefined;
  return dbSession || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({
      error: 'Silakan masuk ke aplikasi terlebih dahulu.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }
  req.session = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.session?.role !== 'Admin') {
      res.status(403).json({ error: 'Akses ditolak. Khusus Admin.' });
      return;
    }
    next();
  });
}

// Helper for competency description based on KKTP interval table
function buildCompetencyText(score: number, tpList: string[], kktp = 75): string {
  const tpSummary = tpList.length > 0 ? tpList[0] : 'Tujuan Pembelajaran Lingkup Materi';
  const tpLower = tpList.length > 1 ? tpList[tpList.length - 1] : 'Tujuan Pembelajaran Lingkup Materi';
  if (score >= 93) {
    return `Menunjukkan penguasaan yang sangat baik dalam ${tpSummary}. Perlu penguatan dalam ${tpLower}.`;
  }
  if (score >= 83) {
    return `Menunjukkan penguasaan yang baik dalam ${tpSummary}. Perlu peningkatan dalam ${tpLower}.`;
  }
  if (score >= kktp) {
    return `Menunjukkan penguasaan cukup baik dalam ${tpSummary}. Perlu bimbingan dalam ${tpLower}.`;
  }
  return `Kurang menguasai dalam ${tpSummary}. Perlu pendampingan dalam ${tpLower}.`;
}

function buildFullSnapshot(includeUsers = false) {
  const settings = db.prepare('SELECT * FROM school_settings WHERE id = 1').get();
  const students = db.prepare('SELECT * FROM students ORDER BY name COLLATE NOCASE ASC').all();
  const teachers = db.prepare('SELECT * FROM teachers ORDER BY name COLLATE NOCASE ASC').all();
  const subjects = db.prepare('SELECT * FROM subjects ORDER BY code ASC').all();
  const teacherSubjects = db
    .prepare(
      `SELECT ts.*, t.name as teacher_name, t.gender as teacher_gender, t.subject as teacher_main_subject, s.code as subject_code, s.name as subject_name
       FROM teacher_subjects ts
       JOIN teachers t ON ts.teacher_id = t.id
       JOIN subjects s ON ts.subject_id = s.id
       ORDER BY t.name COLLATE NOCASE ASC`
    )
    .all();
  const homeroomTeachers = db
    .prepare(
      `SELECT h.*, t.name as teacher_name, t.gender as teacher_gender, t.subject as teacher_subject
       FROM homeroom_teachers h
       JOIN teachers t ON h.teacher_id = t.id
       ORDER BY t.name COLLATE NOCASE ASC`
    )
    .all();
  const journals = db.prepare('SELECT * FROM teaching_journals ORDER BY date DESC, id DESC').all();
  const grades = db
    .prepare(
      `SELECT sg.*, s.name as student_name
       FROM student_grades sg
       LEFT JOIN students s ON sg.student_id = s.id`
    )
    .all();
  const attendance = db
    .prepare(
      `SELECT sa.*, s.name as student_name
       FROM student_attendance sa
       LEFT JOIN students s ON sa.student_id = s.id`
    )
    .all();
  const kktp = db.prepare('SELECT * FROM kktp_settings').all();
  const users = includeUsers
    ? db.prepare('SELECT id, username, password_hash, role, full_name, created_at FROM users').all()
    : undefined;

  return {
    settings,
    students,
    teachers,
    subjects,
    teacherSubjects,
    homeroomTeachers,
    journals,
    grades,
    attendance,
    kktp,
    ...(users ? { users } : {}),
  };
}

let syncChain: Promise<void> = Promise.resolve();
let pushDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let lastSyncedAt = 0;
let lastPulledAt = 0;
let lastWriteAt = 0;
let hasPendingSync = false;
let inFlightPullPromise: Promise<{ pulled: boolean; counts?: Record<string, number>; error?: string }> | null = null;

function enqueueSyncTask<T>(task: () => Promise<T>): Promise<T> {
  const next = syncChain.then(task, task);
  syncChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function getConfiguredAppsScriptUrl(): string {
  const row = db.prepare('SELECT apps_script_url FROM school_settings WHERE id = 1').get() as
    | { apps_script_url: string }
    | undefined;
  const candidate = (row?.apps_script_url || process.env.APPS_SCRIPT_URL || '').trim();
  return candidate && isValidAppsScriptUrl(candidate) ? candidate : '';
}

function hasLocalAcademicData(): boolean {
  const st = (db.prepare('SELECT COUNT(*) as c FROM students').get() as { c: number }).c;
  const tc = (db.prepare('SELECT COUNT(*) as c FROM teachers').get() as { c: number }).c;
  const gr = (db.prepare('SELECT COUNT(*) as c FROM student_grades').get() as { c: number }).c;
  const jr = (db.prepare('SELECT COUNT(*) as c FROM teaching_journals').get() as { c: number }).c;
  return st + tc + gr + jr > 0;
}

function toNullableScore(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isNaN(num) ? null : num;
}

function hydrateLocalFromSnapshot(
  snapshot: Record<string, unknown>,
  options: { replaceEmpty?: boolean } = {}
) {
  const replaceEmpty = Boolean(options.replaceEmpty);
  const students = Array.isArray(snapshot.students) ? (snapshot.students as Array<Record<string, unknown>>) : [];
  const teachers = Array.isArray(snapshot.teachers) ? (snapshot.teachers as Array<Record<string, unknown>>) : [];
  const subjects = Array.isArray(snapshot.subjects) ? (snapshot.subjects as Array<Record<string, unknown>>) : [];
  const teacherSubjects = Array.isArray(snapshot.teacherSubjects)
    ? (snapshot.teacherSubjects as Array<Record<string, unknown>>)
    : [];
  const homeroomTeachers = Array.isArray(snapshot.homeroomTeachers)
    ? (snapshot.homeroomTeachers as Array<Record<string, unknown>>)
    : [];
  const journals = Array.isArray(snapshot.journals) ? (snapshot.journals as Array<Record<string, unknown>>) : [];
  const kktp = Array.isArray(snapshot.kktp) ? (snapshot.kktp as Array<Record<string, unknown>>) : [];
  const grades = Array.isArray(snapshot.grades) ? (snapshot.grades as Array<Record<string, unknown>>) : [];
  const attendance = Array.isArray(snapshot.attendance)
    ? (snapshot.attendance as Array<Record<string, unknown>>)
    : [];
  const users = Array.isArray(snapshot.users) ? (snapshot.users as Array<Record<string, unknown>>) : [];
  const remoteSettings =
    snapshot.settings && typeof snapshot.settings === 'object'
      ? (snapshot.settings as Record<string, unknown>)
      : null;

  const hasRemoteContent =
    students.length > 0 ||
    teachers.length > 0 ||
    subjects.length > 0 ||
    journals.length > 0 ||
    grades.length > 0 ||
    attendance.length > 0 ||
    kktp.length > 0 ||
    users.length > 0 ||
    Boolean(remoteSettings && String(remoteSettings.NamaSekolah || '').trim());

  if (!hasRemoteContent) {
    return false;
  }

  const tx = db.transaction(() => {
    if (remoteSettings) {
      const localSet = db.prepare('SELECT * FROM school_settings WHERE id = 1').get() as Record<string, string>;
      const incomingSchool = String(remoteSettings.NamaSekolah || '').trim();
      const schoolName =
        incomingSchool && (incomingSchool !== 'SMP Negeri Harapan Bangsa' || !localSet?.school_name)
          ? incomingSchool
          : localSet?.school_name || 'SMP Negeri Harapan Bangsa';
      const principalName = String(remoteSettings.NamaKepalaSekolah || localSet?.principal_name || '').trim();
      const nuptk = String(remoteSettings.NUPTK || localSet?.nuptk || '').trim();
      const npsn = String(remoteSettings.NPSN || localSet?.npsn || '').trim();
      const acc = ['A', 'B', 'C'].includes(String(remoteSettings.Akreditasi))
        ? String(remoteSettings.Akreditasi)
        : localSet?.accreditation || 'A';
      const curr = String(remoteSettings.Kurikulum || localSet?.curriculum || 'Kurikulum Merdeka').trim();
      const postal = String(remoteSettings.KodePos || localSet?.postal_code || '').trim();
      const addr = String(remoteSettings.AlamatSekolah || localSet?.address || '').trim();
      const telp = String(remoteSettings.Telp || localSet?.phone || '').trim();
      const logo = String(remoteSettings.LogoBase64 || localSet?.logo_data || '');
      const gasUrl = String(remoteSettings.AppsScriptURL || '').trim();
      const validGas = gasUrl && isValidAppsScriptUrl(gasUrl) ? gasUrl : localSet?.apps_script_url || '';
      const sheetUrl = String(remoteSettings.SpreadsheetURL || snapshot.spreadsheetUrl || localSet?.spreadsheet_url || '').trim();
      const vercelUrl = String(remoteSettings.VercelURL || localSet?.vercel_url || '').trim();

      db.prepare(
        `UPDATE school_settings SET
          school_name = ?, principal_name = ?, nuptk = ?, npsn = ?, accreditation = ?,
          curriculum = ?, postal_code = ?, address = ?, phone = ?, logo_data = ?,
          apps_script_url = ?, spreadsheet_url = ?, vercel_url = ?, updated_at = datetime('now')
         WHERE id = 1`
      ).run(schoolName, principalName, nuptk, npsn, acc, curr, postal, addr, telp, logo, validGas, sheetUrl, vercelUrl);
    }

    if (users.length > 0) {
      const upsertUser = db.prepare(
        `INSERT INTO users (username, password_hash, role, full_name)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(username) DO UPDATE SET
           password_hash = excluded.password_hash,
           role = excluded.role,
           full_name = excluded.full_name`
      );
      for (const u of users) {
        const uname = String(u.Username || '').trim();
        const phash = String(u.PasswordHash || '').trim();
        const r = String(u.Role || '').trim();
        const fname = String(u.NamaLengkap || uname).trim();
        if (uname && phash && (r === 'Admin' || r === 'Guru' || r === 'Wali Kelas')) {
          upsertUser.run(uname, phash, r, fname);
        }
      }
    }

    const shouldReplaceTable = (remoteRows: unknown[], tableName: string) => {
      if (remoteRows.length > 0) return true;
      if (replaceEmpty) return true;
      const localCount = (db.prepare(`SELECT COUNT(*) as c FROM ${tableName}`).get() as { c: number }).c;
      return localCount === 0;
    };

    db.pragma('foreign_keys = OFF');

    if (shouldReplaceTable(attendance, 'student_attendance')) {
      db.prepare('DELETE FROM student_attendance').run();
      const insAtt = db.prepare(
        `INSERT OR REPLACE INTO student_attendance (student_id, class_name, date, status, recorded_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const a of attendance) {
        const stId = Number(a.StudentID);
        const cls = String(a.Kelas || '').trim();
        const dt = String(a.Tanggal || '').trim();
        const status = ['H', 'S', 'I', 'A'].includes(String(a.Status)) ? String(a.Status) : 'H';
        if (stId && cls && dt) {
          insAtt.run(
            stId,
            cls,
            dt,
            status,
            String(a.DicatatOleh || ''),
            String(a.UpdatedAt || new Date().toISOString())
          );
        }
      }
    }

    if (shouldReplaceTable(grades, 'student_grades')) {
      db.prepare('DELETE FROM student_grades').run();
      const insGrade = db.prepare(
        `INSERT OR REPLACE INTO student_grades
         (student_id, teacher_id, subject_name, class_name, academic_year, semester, sumatif_scores, sts, sas, sisipan_score, sisipan_competency, final_score, final_competency, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const g of grades) {
        const stId = Number(g.StudentID);
        const tId = Number(g.TeacherID);
        const subj = String(g.MataPelajaran || '').trim();
        const cls = String(g.Kelas || '').trim();
        const year = String(g.TahunPelajaran || '').trim();
        const sem = String(g.Semester || '').trim();
        if (stId && tId && subj && cls && year && sem) {
          insGrade.run(
            stId,
            tId,
            subj,
            cls,
            year,
            sem,
            typeof g.SumatifJSON === 'string' ? g.SumatifJSON : JSON.stringify(g.SumatifJSON || []),
            toNullableScore(g.STS),
            toNullableScore(g.SAS),
            toNullableScore(g.NilaiSisipan),
            String(g.CapaianSisipan || ''),
            toNullableScore(g.NilaiAkhir),
            String(g.CapaianAkhir || ''),
            String(g.UpdatedAt || new Date().toISOString())
          );
        }
      }
    }

    if (shouldReplaceTable(kktp, 'kktp_settings')) {
      db.prepare('DELETE FROM kktp_settings').run();
      const insKktp = db.prepare(
        `INSERT OR REPLACE INTO kktp_settings (teacher_id, subject_name, class_name, academic_year, semester, interval_value, tp_list, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const k of kktp) {
        const tid = Number(k.TeacherID);
        const subj = String(k.MataPelajaran || '').trim();
        const cls = String(k.Kelas || '').trim();
        const year = String(k.TahunPelajaran || '').trim();
        const sem = String(k.Semester || '').trim();
        if (tid && subj && cls && year && sem) {
          insKktp.run(
            tid,
            subj,
            cls,
            year,
            sem,
            Number(k.IntervalKKTP || 75),
            typeof k.DaftarTPJSON === 'string' ? k.DaftarTPJSON : JSON.stringify(k.DaftarTPJSON || []),
            String(k.UpdatedAt || new Date().toISOString())
          );
        }
      }
    }

    if (shouldReplaceTable(journals, 'teaching_journals')) {
      db.prepare('DELETE FROM teaching_journals').run();
      const insJournal = db.prepare(
        `INSERT OR REPLACE INTO teaching_journals
         (id, teacher_id, teacher_name, date, class_name, subject_name, lesson_hour, learning_outcome, learning_objective, kbm, reflection_assessment, absent_students, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const j of journals) {
        const id = Number(j.ID);
        const tid = j.TeacherID ? Number(j.TeacherID) : null;
        const tname = String(j.NamaGuru || '').trim();
        if (id && tname) {
          insJournal.run(
            id,
            tid,
            tname,
            String(j.Tanggal || ''),
            String(j.Kelas || ''),
            String(j.MataPelajaran || ''),
            String(j.JamKe || ''),
            String(j.CapaianPembelajaran || ''),
            String(j.TujuanPembelajaran || ''),
            String(j.KBM || ''),
            String(j.RefleksiAsesmen || ''),
            String(j.SiswaTidakHadir || '-'),
            String(j.CreatedAt || new Date().toISOString())
          );
        }
      }
    }

    if (shouldReplaceTable(homeroomTeachers, 'homeroom_teachers')) {
      db.prepare('DELETE FROM homeroom_teachers').run();
      const insHr = db.prepare(
        'INSERT OR REPLACE INTO homeroom_teachers (id, teacher_id, grade, rombel, class_name) VALUES (?, ?, ?, ?, ?)'
      );
      for (const h of homeroomTeachers) {
        const id = Number(h.ID);
        const tid = Number(h.TeacherID);
        const grade = String(h.KodeKelas || '').trim();
        const rombel = String(h.Rombel || '').trim();
        const className = String(h.KelasLengkap || `${grade}${rombel}`).trim();
        if (id && tid && className) {
          insHr.run(id, tid, grade, rombel, className);
        }
      }
    }

    if (shouldReplaceTable(teacherSubjects, 'teacher_subjects')) {
      db.prepare('DELETE FROM teacher_subjects').run();
      const insTs = db.prepare(
        'INSERT OR REPLACE INTO teacher_subjects (id, teacher_id, subject_id, grade, rombel, class_name) VALUES (?, ?, ?, ?, ?, ?)'
      );
      for (const ts of teacherSubjects) {
        const id = Number(ts.ID);
        const tid = Number(ts.TeacherID);
        const sid = Number(ts.SubjectID);
        const grade = String(ts.Kelas || '').trim();
        const rombel = String(ts.Rombel || '').trim();
        const className = String(ts.KelasLengkap || `${grade}${rombel}`).trim();
        if (id && tid && sid && className) {
          insTs.run(id, tid, sid, grade, rombel, className);
        }
      }
    }

    if (shouldReplaceTable(subjects, 'subjects')) {
      db.prepare('DELETE FROM subjects').run();
      const insSubject = db.prepare(
        'INSERT OR REPLACE INTO subjects (id, code, name, created_at) VALUES (?, ?, ?, ?)'
      );
      for (const m of subjects) {
        const id = Number(m.ID);
        const code = String(m.KodeMapel || '').trim();
        const name = String(m.Pelajaran || '').trim();
        if (id && code && name) {
          insSubject.run(id, code, name, String(m.CreatedAt || new Date().toISOString()));
        }
      }
    }

    if (shouldReplaceTable(teachers, 'teachers')) {
      db.prepare('DELETE FROM teachers').run();
      const insTeacher = db.prepare(
        'INSERT OR REPLACE INTO teachers (id, name, gender, subject, created_at) VALUES (?, ?, ?, ?, ?)'
      );
      for (const t of teachers) {
        const id = Number(t.ID);
        const name = String(t.NamaGuru || '').trim();
        const gender = String(t.JenisKelamin) === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
        const subject = String(t.GuruMapel || '').trim();
        if (id && name) {
          insTeacher.run(id, name, gender, subject, String(t.CreatedAt || new Date().toISOString()));
        }
      }
    }

    if (shouldReplaceTable(students, 'students')) {
      db.prepare('DELETE FROM students').run();
      const insStudent = db.prepare(
        'INSERT OR REPLACE INTO students (id, name, gender, grade, rombel, class_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      for (const s of students) {
        const id = Number(s.ID);
        const name = String(s.NamaSiswa || '').trim();
        const gender = String(s.JenisKelamin) === 'Perempuan' ? 'Perempuan' : 'Laki-laki';
        const grade = ['7', '8', '9'].includes(String(s.Tingkat)) ? String(s.Tingkat) : '7';
        const rombel = ['A', 'B', 'C', 'D'].includes(String(s.Rombel).toUpperCase()) ? String(s.Rombel).toUpperCase() : 'A';
        const className = String(s.Kelas || `${grade}${rombel}`).trim();
        if (id && name) {
          insStudent.run(id, name, gender, grade, rombel, className, String(s.CreatedAt || new Date().toISOString()));
        }
      }
    }

    db.pragma('foreign_keys = ON');
  });

  tx();
  return true;
}

async function upsertUserToAppsScript(userRecord: {
  id?: number | bigint;
  username: string;
  password_hash: string;
  role: string;
  full_name: string;
}): Promise<void> {
  const targetUrl = getConfiguredAppsScriptUrl();
  if (!targetUrl || !isValidAppsScriptUrl(targetUrl)) return;
  try {
    await fetch(targetUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'upsertUser',
        user: {
          id: Number(userRecord.id || Date.now()),
          username: userRecord.username,
          password_hash: userRecord.password_hash,
          role: userRecord.role,
          full_name: userRecord.full_name,
          created_at: new Date().toISOString(),
        },
      }),
    });
  } catch {
    // Ignore transient network errors
  }
}

async function findUserFromAppsScript(username: string): Promise<{
  username: string;
  password_hash: string;
  role: 'Admin' | 'Guru' | 'Wali Kelas';
  full_name: string;
} | null> {
  const targetUrl = getConfiguredAppsScriptUrl();
  if (!targetUrl || !isValidAppsScriptUrl(targetUrl)) return null;
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'findUser', username }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      found?: boolean;
      user?: Record<string, unknown>;
    };
    if (!data?.found || !data.user) return null;
    const uname = String(data.user.Username || '').trim();
    const phash = String(data.user.PasswordHash || '').trim();
    const rawRole = String(data.user.Role || '').trim();
    const role: 'Admin' | 'Guru' | 'Wali Kelas' =
      rawRole === 'Admin' || rawRole === 'Wali Kelas' ? rawRole : 'Guru';
    const fullName = String(data.user.NamaLengkap || uname).trim();
    if (!uname || !phash) return null;
    db.prepare(
      `INSERT INTO users (username, password_hash, role, full_name)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(username) DO UPDATE SET
         password_hash = excluded.password_hash,
         role = excluded.role,
         full_name = excluded.full_name`
    ).run(uname, phash, role, fullName);
    return { username: uname, password_hash: phash, role, full_name: fullName };
  } catch {
    return null;
  }
}

async function checkHasAdminFromAppsScript(): Promise<{ hasUsers: boolean; adminClaimed: boolean } | null> {
  const targetUrl = getConfiguredAppsScriptUrl();
  if (!targetUrl || !isValidAppsScriptUrl(targetUrl)) return null;
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'hasAdmin' }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; hasUsers?: boolean; adminClaimed?: boolean };
    if (data?.ok) {
      return {
        hasUsers: Boolean(data.hasUsers),
        adminClaimed: Boolean(data.adminClaimed),
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function pushToAppsScript(
  overrideUrl?: string,
  options?: { allowEmptyTables?: string[] }
): Promise<{ ok: boolean; status: number; responseText?: string; spreadsheetUrl?: string }> {
  const targetUrl = (overrideUrl || getConfiguredAppsScriptUrl()).trim();
  if (!targetUrl || !isValidAppsScriptUrl(targetUrl)) {
    return { ok: false, status: 400 };
  }

  // Never overwrite a connected non-empty Spreadsheet from an unhydrated cold-start empty container
  const allowEmptyTables = options?.allowEmptyTables || [];
  if (lastPulledAt === 0 && !hasLocalAcademicData() && allowEmptyTables.length === 0) {
    await pullFromAppsScript(targetUrl);
    return { ok: true, status: 200 };
  }

  const syncKey = (process.env.APPS_SCRIPT_SYNC_KEY || '').trim();
  const payload = {
    action: 'syncAll',
    syncKey,
    allowEmptyTables,
    data: buildFullSnapshot(Boolean(syncKey)),
  };
  const response = await fetch(targetUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  let parsed: { ok?: boolean; spreadsheetUrl?: string } | null = null;
  try {
    parsed = JSON.parse(text) as { ok?: boolean; spreadsheetUrl?: string };
  } catch {
    parsed = null;
  }
  if (parsed?.spreadsheetUrl) {
    db.prepare(
      "UPDATE school_settings SET spreadsheet_url = CASE WHEN spreadsheet_url = '' THEN ? ELSE spreadsheet_url END WHERE id = 1"
    ).run(String(parsed.spreadsheetUrl));
  }
  if (response.ok && parsed?.ok !== false) {
    lastSyncedAt = Date.now();
    hasPendingSync = false;
  }
  return {
    ok: response.ok && parsed?.ok !== false,
    status: response.status,
    responseText: text.slice(0, 500),
    spreadsheetUrl: parsed?.spreadsheetUrl,
  };
}

async function pullFromAppsScript(
  overrideUrl?: string,
  options: { replaceEmpty?: boolean } = {}
): Promise<{ pulled: boolean; counts?: Record<string, number>; error?: string }> {
  const targetUrl = (overrideUrl || getConfiguredAppsScriptUrl()).trim();
  if (!targetUrl || !isValidAppsScriptUrl(targetUrl)) {
    return { pulled: false, error: 'URL Apps Script belum dikonfigurasi.' };
  }
  try {
    const syncKey = (process.env.APPS_SCRIPT_SYNC_KEY || '').trim();
    const response = syncKey
      ? await fetch(targetUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'getAllWithUsers', syncKey }),
        })
      : await fetch(`${targetUrl}${targetUrl.includes('?') ? '&' : '?'}action=getAll`, {
          method: 'GET',
          redirect: 'follow',
        });

    if (!response.ok) {
      return { pulled: false, error: `Apps Script HTTP ${response.status}` };
    }
    const text = await response.text();
    const snapshot = JSON.parse(text) as Record<string, unknown>;
    if (!snapshot || typeof snapshot !== 'object') {
      return { pulled: false, error: 'Format respons Spreadsheet tidak valid.' };
    }
    const hydrated = hydrateLocalFromSnapshot(snapshot, { replaceEmpty: options.replaceEmpty });
    lastPulledAt = Date.now();
    return {
      pulled: hydrated,
      counts: {
        students: Array.isArray(snapshot.students) ? snapshot.students.length : 0,
        teachers: Array.isArray(snapshot.teachers) ? snapshot.teachers.length : 0,
        grades: Array.isArray(snapshot.grades) ? snapshot.grades.length : 0,
        journals: Array.isArray(snapshot.journals) ? snapshot.journals.length : 0,
      },
    };
  } catch (err) {
    return { pulled: false, error: err instanceof Error ? err.message : 'Gagal menarik data Spreadsheet.' };
  }
}

async function ensureFreshFromSpreadsheet(maxAgeMs = 15000): Promise<void> {
  const url = getConfiguredAppsScriptUrl();
  if (!url) return;
  if (hasPendingSync || Date.now() - lastWriteAt < 10000) return;
  if (lastPulledAt > 0 && Date.now() - lastPulledAt < maxAgeMs) return;

  if (!inFlightPullPromise) {
    inFlightPullPromise = enqueueSyncTask(() => pullFromAppsScript(url, { replaceEmpty: false })).finally(() => {
      inFlightPullPromise = null;
    });
  }

  // On cold start / empty local DB (e.g. fresh Vercel container or new device), wait for hydration;
  // otherwise refresh without blocking too long.
  if (lastPulledAt === 0 || !hasLocalAcademicData()) {
    await inFlightPullPromise;
  } else {
    await Promise.race([
      inFlightPullPromise,
      new Promise<void>((resolve) => setTimeout(resolve, 1800)),
    ]);
  }
}

async function syncAfterWrite(options?: { allowEmptyTables?: string[] }): Promise<void> {
  lastWriteAt = Date.now();
  hasPendingSync = true;
  if (!getConfiguredAppsScriptUrl()) {
    hasPendingSync = false;
    return;
  }

  // On Vercel serverless, we MUST await the push before returning HTTP response,
  // otherwise Vercel freezes/kills the container before setTimeout fires!
  if (isVercel) {
    try {
      await enqueueSyncTask(() => pushToAppsScript(undefined, options));
    } catch {
      // Keep local change marked so periodic/manual sync can retry
    }
    return;
  }

  if (pushDebounceTimer) {
    clearTimeout(pushDebounceTimer);
  }
  pushDebounceTimer = setTimeout(() => {
    pushDebounceTimer = null;
    void enqueueSyncTask(() => pushToAppsScript(undefined, options)).catch(() => undefined);
  }, 150);
}

const app = express();
app.use(express.json({ limit: '5mb' }));

// Automatically restore Spreadsheet URL from validated client header on fresh Vercel cold starts
app.use((req: Request, _res: Response, next: NextFunction) => {
  const headerGas = typeof req.headers['x-apps-script-url'] === 'string'
    ? req.headers['x-apps-script-url'].trim()
    : '';
  if (headerGas && isValidAppsScriptUrl(headerGas)) {
    db.prepare(
      "UPDATE school_settings SET apps_script_url = ? WHERE id = 1 AND apps_script_url = ''"
    ).run(headerGas);
  }
  next();
});

function timingSafeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Public School Profile (for Login page logo & school name; pulls fresh Spreadsheet data if configured)
app.get('/api/public/school-profile', async (_req: Request, res: Response) => {
  await ensureFreshFromSpreadsheet(15000);
  const row = db
    .prepare(
      'SELECT school_name, principal_name, curriculum, accreditation, logo_data, apps_script_url, spreadsheet_url, vercel_url FROM school_settings WHERE id = 1'
    )
    .get();
  const userCountRow = db.prepare('SELECT COUNT(*) as total FROM users').get() as { total: number };
  const adminCountRow = db
    .prepare("SELECT COUNT(*) as total FROM users WHERE role = 'Admin'")
    .get() as { total: number };
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();

  let hasUsers = userCountRow.total > 0;
  let adminClaimed = Boolean(envAdminPass) || adminCountRow.total > 0;
  if (!adminClaimed && getConfiguredAppsScriptUrl()) {
    const remoteAdmin = await checkHasAdminFromAppsScript();
    if (remoteAdmin) {
      hasUsers = hasUsers || remoteAdmin.hasUsers;
      adminClaimed = adminClaimed || remoteAdmin.adminClaimed;
    }
  }

  res.json({
    profile: row,
    hasUsers,
    adminClaimed,
  });
});

// Bootstrap cross-device connection via ?gas= link (only when unconfigured, or when authenticated as Admin)
app.post('/api/sync/bootstrap', async (req: Request, res: Response) => {
  const { appsScriptUrl, currentOrigin } = req.body || {};
  const cleanGas = typeof appsScriptUrl === 'string' ? appsScriptUrl.trim() : '';
  if (!cleanGas || !isValidAppsScriptUrl(cleanGas)) {
    res.status(400).json({ error: 'URL Google Apps Script tidak valid.' });
    return;
  }

  const existing = getConfiguredAppsScriptUrl();
  if (existing && existing !== cleanGas) {
    const session = getAuthenticatedSession(req);
    if (session?.role !== 'Admin') {
      res.status(403).json({ error: 'Aplikasi sudah terhubung ke Spreadsheet lain. Login sebagai Admin untuk mengubah.' });
      return;
    }
  }

  const originStr =
    typeof currentOrigin === 'string' && currentOrigin.startsWith('https://') ? currentOrigin.trim() : '';

  db.prepare(
    `UPDATE school_settings
     SET apps_script_url = ?,
         vercel_url = CASE WHEN vercel_url = '' AND ? != '' THEN ? ELSE vercel_url END
     WHERE id = 1`
  ).run(cleanGas, originStr, originStr);

  const result = await enqueueSyncTask(() => pullFromAppsScript(cleanGas, { replaceEmpty: false }));
  res.json({ success: true, ...result });
});

// Captcha endpoint
app.get('/api/auth/captcha', (_req: Request, res: Response) => {
  res.json(generateCaptcha());
});

// One-time first-run Admin claim endpoint (locked once an Admin exists or ADMIN_PASSWORD env is set)
app.post('/api/auth/claim-admin', async (req: Request, res: Response) => {
  await ensureFreshFromSpreadsheet(15000);
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
  const adminCountRow = db
    .prepare("SELECT COUNT(*) as total FROM users WHERE role = 'Admin'")
    .get() as { total: number };

  let remoteClaimed = false;
  if (!envAdminPass && adminCountRow.total === 0 && getConfiguredAppsScriptUrl()) {
    const remoteAdmin = await checkHasAdminFromAppsScript();
    remoteClaimed = Boolean(remoteAdmin?.adminClaimed);
  }

  if (envAdminPass || adminCountRow.total > 0 || remoteClaimed) {
    res.status(403).json({ error: 'Akun Admin sudah diaktifkan sebelumnya.' });
    return;
  }

  const { username, password, fullName } = req.body || {};
  const cleanUser = typeof username === 'string' && username.trim() ? username.trim() : 'admin';
  const cleanPass = typeof password === 'string' ? password : '';
  const cleanName = typeof fullName === 'string' && fullName.trim() ? fullName.trim() : 'Administrator';

  if (cleanUser.length < 3) {
    res.status(400).json({ error: 'Username minimal 3 karakter.' });
    return;
  }
  if (!cleanPass || cleanPass.length < 3) {
    res.status(400).json({ error: 'Password minimal 3 karakter.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
  if (existing) {
    res.status(409).json({ error: 'Username sudah terdaftar.' });
    return;
  }

  const hash = hashPassword(cleanPass);
  const info = db.prepare('INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, ?, ?)').run(
    cleanUser,
    hash,
    'Admin',
    cleanName
  );
  await upsertUserToAppsScript({
    id: info.lastInsertRowid,
    username: cleanUser,
    password_hash: hash,
    role: 'Admin',
    full_name: cleanName,
  });
  await syncAfterWrite();

  res.status(201).json({
    message: `Akun Admin (${cleanUser}) berhasil diaktifkan. Silakan masuk.`,
    username: cleanUser,
  });
});

// Register endpoint (Daftar Baru)
app.post('/api/auth/register', async (req: Request, res: Response) => {
  const { username, password, role, fullName } = req.body || {};
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
  const cleanPass = typeof password === 'string' ? password : '';
  const cleanRole =
    role === 'Admin' || role === 'Guru' || role === 'Wali Kelas' ? role : null;

  if (!cleanUser || cleanUser.length < 3) {
    res.status(400).json({ error: 'Username minimal 3 karakter.' });
    return;
  }
  if (!cleanPass || cleanPass.length < 3) {
    res.status(400).json({ error: 'Password minimal 3 karakter.' });
    return;
  }
  if (!cleanRole) {
    res.status(400).json({ error: 'Pilih role Admin, Guru, atau Wali Kelas.' });
    return;
  }
  if (!cleanName) {
    res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    return;
  }

  let existing = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUser);
  if (!existing && getConfiguredAppsScriptUrl()) {
    const remoteUser = await findUserFromAppsScript(cleanUser);
    if (remoteUser) {
      existing = { id: 1 };
    }
  }
  if (existing) {
    res.status(409).json({ error: 'Username sudah terdaftar. Gunakan username lain.' });
    return;
  }

  const hash = hashPassword(cleanPass);
  const result = db
    .prepare('INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, ?, ?)')
    .run(cleanUser, hash, cleanRole, cleanName);
  await upsertUserToAppsScript({
    id: result.lastInsertRowid,
    username: cleanUser,
    password_hash: hash,
    role: cleanRole,
    full_name: cleanName,
  });
  await syncAfterWrite();

  res.status(201).json({
    message: 'Pendaftaran berhasil. Silakan login dengan akun baru Anda.',
    user: {
      id: result.lastInsertRowid,
      username: cleanUser,
      role: cleanRole,
      fullName: cleanName,
    },
  });
});

// Login endpoint (role, username, password, and server-verified captcha)
app.post('/api/auth/login', async (req: Request, res: Response) => {
  const { username, password, role, captchaId, captchaAnswer } = req.body || {};
  const cleanUser = typeof username === 'string' ? username.trim() : '';
  const cleanPass = typeof password === 'string' ? password : '';
  const cleanRole =
    role === 'Admin' || role === 'Guru' || role === 'Wali Kelas' ? role : null;
  const cleanCaptchaId = typeof captchaId === 'string' ? captchaId : '';
  const cleanCaptchaAnswer = typeof captchaAnswer === 'string' ? captchaAnswer.trim().toUpperCase() : '';

  if (!cleanCaptchaId || !cleanCaptchaAnswer) {
    res.status(400).json({ error: 'Kode Captcha wajib diisi.' });
    return;
  }

  if (!verifyCaptchaChallenge(cleanCaptchaId, cleanCaptchaAnswer)) {
    res.status(400).json({ error: 'Captcha tidak sesuai atau sudah kedaluwarsa.' });
    return;
  }

  if (!cleanUser || !cleanPass || !cleanRole) {
    res.status(400).json({ error: 'Role pengguna, username, dan password wajib diisi.' });
    return;
  }

  if (getConfiguredAppsScriptUrl() && !hasLocalAcademicData()) {
    await ensureFreshFromSpreadsheet(0);
  }

  // Check environment-configured Admin credentials first (overrides any claimed fallback)
  const envAdminUser = (process.env.ADMIN_USERNAME || 'admin').trim();
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();

  let matchedUser:
    | { id: number; username: string; role: 'Admin' | 'Guru' | 'Wali Kelas'; full_name: string }
    | undefined;
  let effectiveRole: 'Admin' | 'Guru' | 'Wali Kelas' = cleanRole;

  if (envAdminPass && cleanUser.toLowerCase() === envAdminUser.toLowerCase()) {
    if (!timingSafeEqualString(cleanPass, envAdminPass)) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }
    if (cleanRole !== 'Admin') {
      res.status(403).json({ error: `Akun ini terdaftar sebagai Admin, bukan ${cleanRole}.` });
      return;
    }
    const existingAdmin = db
      .prepare('SELECT id, username, role, full_name FROM users WHERE username = ?')
      .get(envAdminUser) as
      | { id: number; username: string; role: 'Admin' | 'Guru' | 'Wali Kelas'; full_name: string }
      | undefined;

    if (existingAdmin) {
      matchedUser = existingAdmin;
    } else {
      const placeholderHash = hashPassword(crypto.randomBytes(32).toString('hex'));
      const info = db
        .prepare('INSERT INTO users (username, password_hash, role, full_name) VALUES (?, ?, ?, ?)')
        .run(envAdminUser, placeholderHash, 'Admin', 'Administrator');
      matchedUser = {
        id: Number(info.lastInsertRowid),
        username: envAdminUser,
        role: 'Admin',
        full_name: 'Administrator',
      };
    }
  } else {
    let dbUser = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanUser) as
      | { id: number; username: string; password_hash: string; role: 'Admin' | 'Guru' | 'Wali Kelas'; full_name: string }
      | undefined;

    if (!dbUser && getConfiguredAppsScriptUrl()) {
      await findUserFromAppsScript(cleanUser);
      dbUser = db.prepare('SELECT * FROM users WHERE username = ?').get(cleanUser) as
        | { id: number; username: string; password_hash: string; role: 'Admin' | 'Guru' | 'Wali Kelas'; full_name: string }
        | undefined;
    }

    if (!dbUser || !verifyPassword(cleanPass, dbUser.password_hash)) {
      res.status(401).json({ error: 'Username atau password salah.' });
      return;
    }

    if (dbUser.role !== cleanRole) {
      // Allow Guru appointed in homeroom_teachers to log in as Wali Kelas, or Wali Kelas to log in as Guru
      const isHomeroomInDb = Boolean(
        db
          .prepare(
            `SELECT h.id FROM homeroom_teachers h
             JOIN teachers t ON h.teacher_id = t.id
             WHERE LOWER(TRIM(t.name)) = LOWER(TRIM(?))`
          )
          .get(dbUser.full_name)
      );
      const canSwitchTeacherRole =
        (dbUser.role === 'Guru' && cleanRole === 'Wali Kelas' && isHomeroomInDb) ||
        (dbUser.role === 'Wali Kelas' && cleanRole === 'Guru');

      if (!canSwitchTeacherRole) {
        res.status(403).json({ error: `Akun ini terdaftar sebagai ${dbUser.role}, bukan ${cleanRole}.` });
        return;
      }
    }
    matchedUser = dbUser;
    effectiveRole = cleanRole;
  }

  const loginAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const token = signSessionToken({
    user_id: matchedUser.id,
    username: matchedUser.username,
    role: effectiveRole,
    full_name: matchedUser.full_name,
    login_at: loginAt,
  });

  db.prepare(
    'INSERT INTO sessions (token, user_id, username, role, full_name, login_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(token, matchedUser.id, matchedUser.username, effectiveRole, matchedUser.full_name, loginAt, expiresAt);

  res.json({
    token,
    user: {
      id: matchedUser.id,
      username: matchedUser.username,
      role: effectiveRole,
      fullName: matchedUser.full_name,
      loginAt,
    },
  });
});

// Logout endpoint
app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  if (req.session) {
    revokedTokenSet.add(req.session.token);
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.session.token);
  }
  res.json({ success: true });
});

// Dashboard stats (available to both Admin and Guru)
app.get('/api/dashboard', requireAuth, async (_req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const students = db.prepare('SELECT grade, rombel, class_name, gender FROM students').all() as Array<{
    grade: string;
    rombel: string;
    class_name: string;
    gender: string;
  }>;
  const teacherCount = (db.prepare('SELECT COUNT(*) as c FROM teachers').get() as { c: number }).c;
  const subjectCount = (db.prepare('SELECT COUNT(*) as c FROM subjects').get() as { c: number }).c;
  const homeroomCount = (db.prepare('SELECT COUNT(*) as c FROM homeroom_teachers').get() as { c: number }).c;

  const classMap = new Map<string, { className: string; grade: string; rombel: string; total: number; male: number; female: number }>();
  const grades = ['7', '8', '9'];
  const rombels = ['A', 'B', 'C', 'D'];
  for (const g of grades) {
    for (const r of rombels) {
      const cn = `${g}${r}`;
      classMap.set(cn, { className: cn, grade: g, rombel: r, total: 0, male: 0, female: 0 });
    }
  }

  let maleTotal = 0;
  let femaleTotal = 0;
  for (const s of students) {
    const entry = classMap.get(s.class_name) || {
      className: s.class_name,
      grade: s.grade,
      rombel: s.rombel,
      total: 0,
      male: 0,
      female: 0,
    };
    entry.total += 1;
    if (s.gender === 'Laki-laki') {
      entry.male += 1;
      maleTotal += 1;
    } else {
      entry.female += 1;
      femaleTotal += 1;
    }
    classMap.set(s.class_name, entry);
  }

  res.json({
    totalStudents: students.length,
    maleStudents: maleTotal,
    femaleStudents: femaleTotal,
    totalTeachers: teacherCount,
    totalSubjects: subjectCount,
    totalHomerooms: homeroomCount,
    totalClassesWithStudents: Array.from(classMap.values()).filter((c) => c.total > 0).length,
    classBreakdown: Array.from(classMap.values()),
  });
});

// ========================
// STUDENTS CRUD
// ========================
app.get('/api/students', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const classFilter = typeof req.query.className === 'string' ? req.query.className.trim() : '';
  let sql = 'SELECT * FROM students WHERE 1=1';
  const params: string[] = [];
  if (q) {
    sql += ' AND name LIKE ?';
    params.push(`%${q}%`);
  }
  if (classFilter) {
    sql += ' AND class_name = ?';
    params.push(classFilter);
  }
  sql += ' ORDER BY name COLLATE NOCASE ASC';
  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

app.post('/api/students', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const { name, gender, grade, rombel } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanGender = gender === 'Laki-laki' || gender === 'Perempuan' ? gender : null;
  const cleanGrade = ['7', '8', '9'].includes(String(grade)) ? String(grade) : null;
  const cleanRombel = ['A', 'B', 'C', 'D'].includes(String(rombel).toUpperCase())
    ? String(rombel).toUpperCase()
    : null;

  if (!cleanName || !cleanGender || !cleanGrade || !cleanRombel) {
    res.status(400).json({ error: 'Nama siswa, jenis kelamin, tingkat (7/8/9), dan rombel (A/B/C/D) wajib valid.' });
    return;
  }

  const className = `${cleanGrade}${cleanRombel}`;
  const info = db
    .prepare('INSERT INTO students (name, gender, grade, rombel, class_name) VALUES (?, ?, ?, ?, ?)')
    .run(cleanName, cleanGender, cleanGrade, cleanRombel, className);

  await syncAfterWrite();
  res.status(201).json(db.prepare('SELECT * FROM students WHERE id = ?').get(info.lastInsertRowid));
});

app.post('/api/students/bulk', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const rows = Array.isArray(req.body?.students) ? req.body.students : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Data siswa impor kosong.' });
    return;
  }

  const insertStmt = db.prepare(
    'INSERT INTO students (name, gender, grade, rombel, class_name) VALUES (?, ?, ?, ?, ?)'
  );
  let inserted = 0;
  const tx = db.transaction(() => {
    for (const row of rows) {
      const name = String(row.name || '').trim();
      const rawGender = String(row.gender || '').trim().toLowerCase();
      const gender = rawGender.startsWith('p') ? 'Perempuan' : 'Laki-laki';
      const rawClass = String(row.className || `${row.grade || ''}${row.rombel || ''}`)
        .trim()
        .toUpperCase();
      const match = rawClass.match(/^(7|8|9)\s*([A-D])$/);
      if (!name || !match) continue;
      const grade = match[1];
      const rombel = match[2];
      insertStmt.run(name, gender, grade, rombel, `${grade}${rombel}`);
      inserted += 1;
    }
  });
  tx();

  await syncAfterWrite();
  res.json({ inserted });
});

app.put('/api/students/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { name, gender, grade, rombel } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanGender = gender === 'Laki-laki' || gender === 'Perempuan' ? gender : null;
  const cleanGrade = ['7', '8', '9'].includes(String(grade)) ? String(grade) : null;
  const cleanRombel = ['A', 'B', 'C', 'D'].includes(String(rombel).toUpperCase())
    ? String(rombel).toUpperCase()
    : null;

  if (!id || !cleanName || !cleanGender || !cleanGrade || !cleanRombel) {
    res.status(400).json({ error: 'Data siswa tidak valid.' });
    return;
  }
  const className = `${cleanGrade}${cleanRombel}`;
  db.prepare('UPDATE students SET name = ?, gender = ?, grade = ?, rombel = ?, class_name = ? WHERE id = ?').run(
    cleanName,
    cleanGender,
    cleanGrade,
    cleanRombel,
    className,
    id
  );
  await syncAfterWrite();
  res.json(db.prepare('SELECT * FROM students WHERE id = ?').get(id));
});

app.delete('/api/students/all', requireAdmin, async (_req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM students').run();
  await syncAfterWrite({ allowEmptyTables: ['Siswa', 'NilaiRapor', 'AbsensiSiswa'] });
  res.json({ success: true });
});

app.delete('/api/students/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM students WHERE id = ?').run(Number(req.params.id));
  await syncAfterWrite({ allowEmptyTables: ['Siswa', 'NilaiRapor', 'AbsensiSiswa'] });
  res.json({ success: true });
});

// ========================
// TEACHERS CRUD
// ========================
app.get('/api/teachers', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  let sql = 'SELECT * FROM teachers';
  const params: string[] = [];
  if (q) {
    sql += ' WHERE name LIKE ?';
    params.push(`%${q}%`);
  }
  sql += ' ORDER BY name COLLATE NOCASE ASC';
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/teachers', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const { name, gender, subject } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanGender = gender === 'Laki-laki' || gender === 'Perempuan' ? gender : null;
  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
  if (!cleanName || !cleanGender || !cleanSubject) {
    res.status(400).json({ error: 'Nama guru, jenis kelamin, dan mata pelajaran wajib diisi.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO teachers (name, gender, subject) VALUES (?, ?, ?)')
    .run(cleanName, cleanGender, cleanSubject);
  await syncAfterWrite();
  res.status(201).json(db.prepare('SELECT * FROM teachers WHERE id = ?').get(info.lastInsertRowid));
});

app.post('/api/teachers/bulk', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const rows = Array.isArray(req.body?.teachers) ? req.body.teachers : [];
  if (rows.length === 0) {
    res.status(400).json({ error: 'Data guru impor kosong.' });
    return;
  }
  const insertStmt = db.prepare('INSERT INTO teachers (name, gender, subject) VALUES (?, ?, ?)');
  let inserted = 0;
  const tx = db.transaction(() => {
    for (const row of rows) {
      const name = String(row.name || '').trim();
      const rawGender = String(row.gender || '').trim().toLowerCase();
      const gender = rawGender.startsWith('p') ? 'Perempuan' : 'Laki-laki';
      const subject = String(row.subject || '').trim();
      if (!name || !subject) continue;
      insertStmt.run(name, gender, subject);
      inserted += 1;
    }
  });
  tx();
  await syncAfterWrite();
  res.json({ inserted });
});

app.put('/api/teachers/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { name, gender, subject } = req.body || {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanGender = gender === 'Laki-laki' || gender === 'Perempuan' ? gender : null;
  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';
  if (!id || !cleanName || !cleanGender || !cleanSubject) {
    res.status(400).json({ error: 'Data guru tidak valid.' });
    return;
  }
  db.prepare('UPDATE teachers SET name = ?, gender = ?, subject = ? WHERE id = ?').run(
    cleanName,
    cleanGender,
    cleanSubject,
    id
  );
  await syncAfterWrite();
  res.json(db.prepare('SELECT * FROM teachers WHERE id = ?').get(id));
});

app.delete('/api/teachers/all', requireAdmin, async (_req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM teachers').run();
  await syncAfterWrite({ allowEmptyTables: ['Guru', 'GuruMataPelajaran', 'WaliKelas'] });
  res.json({ success: true });
});

app.delete('/api/teachers/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM teachers WHERE id = ?').run(Number(req.params.id));
  await syncAfterWrite({ allowEmptyTables: ['Guru', 'GuruMataPelajaran', 'WaliKelas'] });
  res.json({ success: true });
});

// ========================
// SUBJECTS & TEACHER-SUBJECTS (Guru Mata Pelajaran)
// ========================
app.get('/api/subjects', requireAuth, async (_req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  res.json(db.prepare('SELECT * FROM subjects ORDER BY code ASC, name COLLATE NOCASE ASC').all());
});

app.post('/api/subjects', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const { code, name } = req.body || {};
  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (!cleanCode || !cleanName) {
    res.status(400).json({ error: 'Kode Mapel dan Pelajaran wajib diisi.' });
    return;
  }
  const info = db.prepare('INSERT INTO subjects (code, name) VALUES (?, ?)').run(cleanCode, cleanName);
  await syncAfterWrite();
  res.status(201).json(db.prepare('SELECT * FROM subjects WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/subjects/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM subjects WHERE id = ?').run(Number(req.params.id));
  await syncAfterWrite({ allowEmptyTables: ['MataPelajaran', 'GuruMataPelajaran'] });
  res.json({ success: true });
});

app.get('/api/teacher-subjects', requireAuth, async (_req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const rows = db
    .prepare(
      `SELECT ts.id, ts.teacher_id, ts.subject_id, ts.grade, ts.rombel, ts.class_name,
              t.name as teacher_name, t.gender as teacher_gender, t.subject as teacher_subject,
              s.code as subject_code, s.name as subject_name
       FROM teacher_subjects ts
       JOIN teachers t ON ts.teacher_id = t.id
       JOIN subjects s ON ts.subject_id = s.id
       ORDER BY t.name COLLATE NOCASE ASC, ts.class_name ASC`
    )
    .all();
  res.json(rows);
});

app.post('/api/teacher-subjects', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const { teacher_id, subject_id, grade, rombel } = req.body || {};
  const tId = Number(teacher_id);
  const sId = Number(subject_id);
  const cleanGrade = ['7', '8', '9'].includes(String(grade)) ? String(grade) : null;
  const cleanRombel = ['A', 'B', 'C', 'D'].includes(String(rombel).toUpperCase())
    ? String(rombel).toUpperCase()
    : null;
  if (!tId || !sId || !cleanGrade || !cleanRombel) {
    res.status(400).json({ error: 'Pilih guru, mata pelajaran, kelas, dan rombel.' });
    return;
  }
  const className = `${cleanGrade}${cleanRombel}`;
  const info = db
    .prepare(
      'INSERT INTO teacher_subjects (teacher_id, subject_id, grade, rombel, class_name) VALUES (?, ?, ?, ?, ?)'
    )
    .run(tId, sId, cleanGrade, cleanRombel, className);
  await syncAfterWrite();
  res.status(201).json({ id: info.lastInsertRowid });
});

app.put('/api/teacher-subjects/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { teacher_id, subject_id, grade, rombel } = req.body || {};
  const tId = Number(teacher_id);
  const sId = Number(subject_id);
  const cleanGrade = ['7', '8', '9'].includes(String(grade)) ? String(grade) : null;
  const cleanRombel = ['A', 'B', 'C', 'D'].includes(String(rombel).toUpperCase())
    ? String(rombel).toUpperCase()
    : null;
  if (!id || !tId || !sId || !cleanGrade || !cleanRombel) {
    res.status(400).json({ error: 'Data guru mata pelajaran tidak valid.' });
    return;
  }
  const className = `${cleanGrade}${cleanRombel}`;
  db.prepare(
    'UPDATE teacher_subjects SET teacher_id = ?, subject_id = ?, grade = ?, rombel = ?, class_name = ? WHERE id = ?'
  ).run(tId, sId, cleanGrade, cleanRombel, className, id);
  await syncAfterWrite();
  res.json({ success: true });
});

app.delete('/api/teacher-subjects/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM teacher_subjects WHERE id = ?').run(Number(req.params.id));
  await syncAfterWrite({ allowEmptyTables: ['GuruMataPelajaran'] });
  res.json({ success: true });
});

// ========================
// HOMEROOM TEACHERS (Wali Kelas)
// ========================
app.get('/api/homeroom-teachers', requireAuth, async (_req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const rows = db
    .prepare(
      `SELECT h.id, h.teacher_id, h.grade, h.rombel, h.class_name,
              t.name as teacher_name, t.gender as teacher_gender, t.subject as teacher_subject
       FROM homeroom_teachers h
       JOIN teachers t ON h.teacher_id = t.id
       ORDER BY t.name COLLATE NOCASE ASC, h.class_name ASC`
    )
    .all();
  res.json(rows);
});

app.post('/api/homeroom-teachers', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const { teacher_id, grade, rombel } = req.body || {};
  const tId = Number(teacher_id);
  const cleanGrade = ['7', '8', '9'].includes(String(grade)) ? String(grade) : null;
  const cleanRombel = ['A', 'B', 'C', 'D'].includes(String(rombel).toUpperCase())
    ? String(rombel).toUpperCase()
    : null;
  if (!tId || !cleanGrade || !cleanRombel) {
    res.status(400).json({ error: 'Pilih guru, kode kelas, dan rombel.' });
    return;
  }
  const className = `${cleanGrade}${cleanRombel}`;
  const existing = db.prepare('SELECT id FROM homeroom_teachers WHERE class_name = ?').get(className);
  if (existing) {
    res.status(409).json({ error: `Kelas ${className} sudah memiliki wali kelas.` });
    return;
  }
  const info = db
    .prepare('INSERT INTO homeroom_teachers (teacher_id, grade, rombel, class_name) VALUES (?, ?, ?, ?)')
    .run(tId, cleanGrade, cleanRombel, className);
  await syncAfterWrite();
  res.status(201).json({ id: info.lastInsertRowid });
});

app.put('/api/homeroom-teachers/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { teacher_id, grade, rombel } = req.body || {};
  const tId = Number(teacher_id);
  const cleanGrade = ['7', '8', '9'].includes(String(grade)) ? String(grade) : null;
  const cleanRombel = ['A', 'B', 'C', 'D'].includes(String(rombel).toUpperCase())
    ? String(rombel).toUpperCase()
    : null;
  if (!id || !tId || !cleanGrade || !cleanRombel) {
    res.status(400).json({ error: 'Data wali kelas tidak valid.' });
    return;
  }
  const className = `${cleanGrade}${cleanRombel}`;
  const conflict = db
    .prepare('SELECT id FROM homeroom_teachers WHERE class_name = ? AND id != ?')
    .get(className, id);
  if (conflict) {
    res.status(409).json({ error: `Kelas ${className} sudah digunakan wali kelas lain.` });
    return;
  }
  db.prepare('UPDATE homeroom_teachers SET teacher_id = ?, grade = ?, rombel = ?, class_name = ? WHERE id = ?').run(
    tId,
    cleanGrade,
    cleanRombel,
    className,
    id
  );
  await syncAfterWrite();
  res.json({ success: true });
});

app.delete('/api/homeroom-teachers/:id', requireAdmin, async (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM homeroom_teachers WHERE id = ?').run(Number(req.params.id));
  await syncAfterWrite({ allowEmptyTables: ['WaliKelas'] });
  res.json({ success: true });
});

// ========================
// SCHOOL SETTINGS (Setting Profil)
// ========================
app.get('/api/settings', requireAuth, async (_req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  res.json(db.prepare('SELECT * FROM school_settings WHERE id = 1').get());
});

app.put('/api/settings', requireAdmin, async (req: AuthedRequest, res: Response) => {
  const body = req.body || {};
  const appsScriptUrl = typeof body.apps_script_url === 'string' ? body.apps_script_url.trim() : '';
  if (appsScriptUrl && !isValidAppsScriptUrl(appsScriptUrl)) {
    res.status(400).json({ error: 'URL Apps Script harus HTTPS dari domain script.google.com.' });
    return;
  }

  const logoData = typeof body.logo_data === 'string' ? body.logo_data : '';
  if (logoData && !logoData.startsWith('data:image/png;base64,') && !logoData.startsWith('data:image/jpeg;base64,') && !logoData.startsWith('data:image/jpg;base64,')) {
    res.status(400).json({ error: 'Format logo harus JPEG, JPG, atau PNG.' });
    return;
  }

  const previous = db.prepare('SELECT apps_script_url FROM school_settings WHERE id = 1').get() as
    | { apps_script_url: string }
    | undefined;
  const gasChanged = Boolean(appsScriptUrl && appsScriptUrl !== (previous?.apps_script_url || ''));

  db.prepare(
    `UPDATE school_settings SET
      school_name = ?,
      principal_name = ?,
      nuptk = ?,
      npsn = ?,
      accreditation = ?,
      curriculum = ?,
      postal_code = ?,
      address = ?,
      phone = ?,
      logo_data = ?,
      apps_script_url = ?,
      spreadsheet_url = ?,
      vercel_url = ?,
      updated_at = datetime('now')
    WHERE id = 1`
  ).run(
    String(body.school_name || '').trim(),
    String(body.principal_name || '').trim(),
    String(body.nuptk || '').trim(),
    String(body.npsn || '').trim(),
    ['A', 'B', 'C'].includes(String(body.accreditation)) ? String(body.accreditation) : 'A',
    String(body.curriculum || 'Kurikulum Merdeka').trim(),
    String(body.postal_code || '').trim(),
    String(body.address || '').trim(),
    String(body.phone || '').trim(),
    logoData,
    appsScriptUrl,
    String(body.spreadsheet_url || '').trim(),
    String(body.vercel_url || '').trim()
  );

  // If connecting an existing Spreadsheet on a fresh/empty device, pull existing data first instead of overwriting it!
  if (appsScriptUrl) {
    if (gasChanged && !hasLocalAcademicData()) {
      await enqueueSyncTask(() => pullFromAppsScript(appsScriptUrl, { replaceEmpty: false }));
    } else {
      await syncAfterWrite();
    }
  }
  res.json(db.prepare('SELECT * FROM school_settings WHERE id = 1').get());
});

// Sync status endpoint
app.get('/api/sync/status', requireAuth, (_req: AuthedRequest, res: Response) => {
  const row = db
    .prepare('SELECT apps_script_url, spreadsheet_url, vercel_url FROM school_settings WHERE id = 1')
    .get() as { apps_script_url: string; spreadsheet_url: string; vercel_url: string } | undefined;
  const gasUrl = getConfiguredAppsScriptUrl();
  res.json({
    connected: Boolean(gasUrl),
    appsScriptUrl: row?.apps_script_url || gasUrl,
    spreadsheetUrl: row?.spreadsheet_url || '',
    vercelUrl: row?.vercel_url || '',
    lastSyncedAt: lastSyncedAt ? new Date(lastSyncedAt).toISOString() : null,
    lastPulledAt: lastPulledAt ? new Date(lastPulledAt).toISOString() : null,
  });
});

// Manual Push Sync to Google Apps Script Web App
app.post('/api/sync/apps-script', requireAdmin, async (_req: AuthedRequest, res: Response) => {
  const targetUrl = getConfiguredAppsScriptUrl();
  if (!targetUrl) {
    res.status(400).json({ error: 'URL Google Apps Script belum diatur atau bukan URL script.google.com HTTPS yang valid.' });
    return;
  }
  try {
    const result = await enqueueSyncTask(() => pushToAppsScript(targetUrl));
    res.json({
      success: result.ok,
      status: result.status,
      spreadsheetUrl: result.spreadsheetUrl,
      responseText: result.responseText,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal terhubung ke Google Apps Script.';
    res.status(502).json({ error: message });
  }
});

// Manual Pull Sync from Google Spreadsheet via Apps Script (available to Admin, Guru, Wali Kelas)
app.post('/api/sync/pull', requireAuth, async (req: AuthedRequest, res: Response) => {
  const bodyUrl = typeof req.body?.appsScriptUrl === 'string' ? req.body.appsScriptUrl.trim() : '';
  if (bodyUrl && isValidAppsScriptUrl(bodyUrl) && !getConfiguredAppsScriptUrl()) {
    db.prepare("UPDATE school_settings SET apps_script_url = ? WHERE id = 1 AND apps_script_url = ''").run(bodyUrl);
  }
  const targetUrl = getConfiguredAppsScriptUrl();
  if (!targetUrl) {
    res.status(400).json({ error: 'URL Google Apps Script belum diatur. Silakan isi di Admin -> Setting Profil.' });
    return;
  }
  const result = await enqueueSyncTask(() => pullFromAppsScript(targetUrl, { replaceEmpty: true }));
  if (result.error) {
    res.status(502).json({ error: result.error });
    return;
  }
  res.json({ success: true, ...result, settings: db.prepare('SELECT * FROM school_settings WHERE id = 1').get() });
});

// ========================
// TEACHER CONTEXT (Role & Homeroom & Assignments)
// ========================
app.get('/api/teacher/context', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const session = req.session!;
  const teachers = db.prepare('SELECT * FROM teachers ORDER BY name COLLATE NOCASE ASC').all() as Array<{
    id: number;
    name: string;
    gender: string;
    subject: string;
  }>;

  const matchedTeacher = teachers.find(
    (t) => t.name.trim().toLowerCase() === session.full_name.trim().toLowerCase()
  );

  const allAssignments = db
    .prepare(
      `SELECT ts.id, ts.teacher_id, ts.subject_id, ts.grade, ts.rombel, ts.class_name,
              t.name as teacher_name, s.code as subject_code, s.name as subject_name
       FROM teacher_subjects ts
       JOIN teachers t ON ts.teacher_id = t.id
       JOIN subjects s ON ts.subject_id = s.id
       ORDER BY ts.class_name ASC`
    )
    .all() as Array<{
    id: number;
    teacher_id: number;
    subject_id: number;
    grade: string;
    rombel: string;
    class_name: string;
    teacher_name: string;
    subject_code: string;
    subject_name: string;
  }>;

  const allHomerooms = db
    .prepare(
      `SELECT h.id, h.teacher_id, h.grade, h.rombel, h.class_name, t.name as teacher_name
       FROM homeroom_teachers h
       JOIN teachers t ON h.teacher_id = t.id
       ORDER BY h.class_name ASC`
    )
    .all() as Array<{
    id: number;
    teacher_id: number;
    grade: string;
    rombel: string;
    class_name: string;
    teacher_name: string;
  }>;

  const myAssignments = matchedTeacher
    ? allAssignments.filter((a) => a.teacher_id === matchedTeacher.id)
    : [];
  const myHomerooms = matchedTeacher
    ? allHomerooms.filter((h) => h.teacher_id === matchedTeacher.id)
    : [];

  const isHomeroomRole = session.role === 'Wali Kelas';
  res.json({
    matchedTeacher: matchedTeacher || null,
    isHomeroomTeacher: isHomeroomRole || myHomerooms.length > 0,
    myHomerooms: myHomerooms.length > 0 ? myHomerooms : isHomeroomRole ? allHomerooms : [],
    allHomerooms,
    myAssignments,
    allAssignments,
  });
});

// ========================
// TEACHING JOURNALS (Jurnal Pembelajaran)
// ========================
app.get('/api/journals', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const classFilter = typeof req.query.className === 'string' ? req.query.className.trim() : '';
  const dateFilter = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  let sql = 'SELECT * FROM teaching_journals WHERE 1=1';
  const params: string[] = [];
  if (classFilter) {
    sql += ' AND class_name = ?';
    params.push(classFilter);
  }
  if (dateFilter) {
    sql += ' AND date = ?';
    params.push(dateFilter);
  }
  sql += ' ORDER BY date DESC, id DESC';
  res.json(db.prepare(sql).all(...params));
});

app.post('/api/journals', requireAuth, async (req: AuthedRequest, res: Response) => {
  const b = req.body || {};
  const session = req.session!;
  const teacherName = String(b.teacher_name || session.full_name).trim();
  const date = String(b.date || '').trim();
  const className = String(b.class_name || '').trim();
  const subjectName = String(b.subject_name || '').trim();
  const lessonHour = String(b.lesson_hour || '').trim();
  const learningOutcome = String(b.learning_outcome || '').trim();
  const learningObjective = String(b.learning_objective || '').trim();
  const kbm = String(b.kbm || '').trim();
  const reflection = String(b.reflection_assessment || '').trim();
  const absentStudents = String(b.absent_students || '-').trim();

  if (!date || !className || !lessonHour || !learningOutcome || !learningObjective || !kbm || !reflection) {
    res.status(400).json({ error: 'Semua kolom jurnal pembelajaran wajib diisi.' });
    return;
  }

  const matchedTeacher = db
    .prepare('SELECT id FROM teachers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))')
    .get(teacherName) as { id: number } | undefined;

  const info = db
    .prepare(
      `INSERT INTO teaching_journals
       (teacher_id, teacher_name, date, class_name, subject_name, lesson_hour, learning_outcome, learning_objective, kbm, reflection_assessment, absent_students)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      matchedTeacher?.id || null,
      teacherName,
      date,
      className,
      subjectName,
      lessonHour,
      learningOutcome,
      learningObjective,
      kbm,
      reflection,
      absentStudents
    );

  await syncAfterWrite();
  res.status(201).json(db.prepare('SELECT * FROM teaching_journals WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/journals/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  db.prepare(
    `UPDATE teaching_journals SET
      date = ?, class_name = ?, subject_name = ?, lesson_hour = ?,
      learning_outcome = ?, learning_objective = ?, kbm = ?, reflection_assessment = ?, absent_students = ?
     WHERE id = ?`
  ).run(
    String(b.date || '').trim(),
    String(b.class_name || '').trim(),
    String(b.subject_name || '').trim(),
    String(b.lesson_hour || '').trim(),
    String(b.learning_outcome || '').trim(),
    String(b.learning_objective || '').trim(),
    String(b.kbm || '').trim(),
    String(b.reflection_assessment || '').trim(),
    String(b.absent_students || '-').trim(),
    id
  );
  await syncAfterWrite();
  res.json(db.prepare('SELECT * FROM teaching_journals WHERE id = ?').get(id));
});

app.delete('/api/journals/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM teaching_journals WHERE id = ?').run(Number(req.params.id));
  await syncAfterWrite({ allowEmptyTables: ['JurnalPembelajaran'] });
  res.json({ success: true });
});

// ========================
// KKTP & GRADES (Rapor Online - Data Penilaian)
// ========================
app.get('/api/grades/sheet', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const teacherId = Number(req.query.teacherId || 0);
  const subjectName = String(req.query.subjectName || '').trim();
  const className = String(req.query.className || '').trim();
  const academicYear = String(req.query.academicYear || '').trim();
  const semester = String(req.query.semester || '').trim();

  if (!teacherId || !subjectName || !className || !academicYear || !semester) {
    res.status(400).json({ error: 'Parameter penilaian tidak lengkap.' });
    return;
  }

  const students = db
    .prepare('SELECT * FROM students WHERE class_name = ? ORDER BY name COLLATE NOCASE ASC')
    .all(className) as Array<{ id: number; name: string; gender: string; class_name: string }>;

  let kktp = db
    .prepare(
      'SELECT * FROM kktp_settings WHERE teacher_id = ? AND subject_name = ? AND class_name = ? AND academic_year = ? AND semester = ?'
    )
    .get(teacherId, subjectName, className, academicYear, semester) as
    | { interval_value: number; tp_list: string }
    | undefined;

  if (!kktp) {
    kktp = {
      interval_value: 75,
      tp_list: JSON.stringify([
        'TP 1: Memahami konsep dasar materi',
        'TP 2: Menganalisis dan menerapkan konsep',
        'TP 3: Menyelesaikan masalah kontekstual',
      ]),
    };
  }

  const grades = db
    .prepare(
      'SELECT * FROM student_grades WHERE teacher_id = ? AND subject_name = ? AND class_name = ? AND academic_year = ? AND semester = ?'
    )
    .all(teacherId, subjectName, className, academicYear, semester) as Array<{
    student_id: number;
    sumatif_scores: string;
    sts: number | null;
    sas: number | null;
    sisipan_score: number | null;
    sisipan_competency: string;
    final_score: number | null;
    final_competency: string;
  }>;

  const gradeMap = new Map(grades.map((g) => [g.student_id, g]));

  const rows = students.map((st) => {
    const g = gradeMap.get(st.id);
    let parsedSumatif: Array<number | null> = [];
    if (g?.sumatif_scores) {
      try {
        parsedSumatif = JSON.parse(g.sumatif_scores);
      } catch {
        parsedSumatif = [];
      }
    }
    return {
      student_id: st.id,
      student_name: st.name,
      student_gender: st.gender,
      sumatif_scores: parsedSumatif,
      sts: g?.sts ?? null,
      sas: g?.sas ?? null,
      sisipan_score: g?.sisipan_score ?? null,
      sisipan_competency: g?.sisipan_competency ?? '',
      final_score: g?.final_score ?? null,
      final_competency: g?.final_competency ?? '',
    };
  });

  let tpList: string[] = [];
  try {
    tpList = JSON.parse(kktp.tp_list);
  } catch {
    tpList = ['TP 1'];
  }

  res.json({
    interval_value: kktp.interval_value,
    tp_list: tpList,
    rows,
  });
});

app.put('/api/grades/kktp', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { teacherId, subjectName, className, academicYear, semester, intervalValue, tpList } = req.body || {};
  const numVal = Number(intervalValue);
  if (!teacherId || !subjectName || !className || !academicYear || !semester || Number.isNaN(numVal) || numVal < 0 || numVal > 100) {
    res.status(400).json({ error: 'Nilai KKTP harus di antara 0 dan 100.' });
    return;
  }

  const tpJson = JSON.stringify(Array.isArray(tpList) && tpList.length > 0 ? tpList : ['TP 1']);
  db.prepare(
    `INSERT INTO kktp_settings (teacher_id, subject_name, class_name, academic_year, semester, interval_value, tp_list, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(teacher_id, subject_name, class_name, academic_year, semester)
     DO UPDATE SET interval_value = excluded.interval_value, tp_list = excluded.tp_list, updated_at = datetime('now')`
  ).run(Number(teacherId), String(subjectName), String(className), String(academicYear), String(semester), Math.round(numVal), tpJson);

  await syncAfterWrite();
  res.json({ success: true, interval_value: Math.round(numVal) });
});

app.put('/api/grades/student', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { studentId, teacherId, subjectName, className, academicYear, semester, sumatifScores, sts, sas } = req.body || {};
  if (!studentId || !teacherId || !subjectName || !className || !academicYear || !semester) {
    res.status(400).json({ error: 'Data siswa dan mata pelajaran tidak lengkap.' });
    return;
  }

  const existing = db
    .prepare(
      'SELECT * FROM student_grades WHERE student_id = ? AND teacher_id = ? AND subject_name = ? AND class_name = ? AND academic_year = ? AND semester = ?'
    )
    .get(Number(studentId), Number(teacherId), String(subjectName), String(className), String(academicYear), String(semester)) as
    | { sumatif_scores: string; sts: number | null; sas: number | null }
    | undefined;

  const finalSumatif =
    sumatifScores !== undefined
      ? JSON.stringify(
          (Array.isArray(sumatifScores) ? sumatifScores : []).map((v) =>
            v === null || v === '' ? null : Math.max(0, Math.min(100, Number(v)))
          )
        )
      : existing?.sumatif_scores ?? '[]';

  const finalSts =
    sts !== undefined
      ? sts === null || sts === ''
        ? null
        : Math.max(0, Math.min(100, Number(sts)))
      : existing?.sts ?? null;

  const finalSas =
    sas !== undefined
      ? sas === null || sas === ''
        ? null
        : Math.max(0, Math.min(100, Number(sas)))
      : existing?.sas ?? null;

  db.prepare(
    `INSERT INTO student_grades (student_id, teacher_id, subject_name, class_name, academic_year, semester, sumatif_scores, sts, sas, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(student_id, teacher_id, subject_name, class_name, academic_year, semester)
     DO UPDATE SET sumatif_scores = excluded.sumatif_scores, sts = excluded.sts, sas = excluded.sas, updated_at = datetime('now')`
  ).run(
    Number(studentId),
    Number(teacherId),
    String(subjectName),
    String(className),
    String(academicYear),
    String(semester),
    finalSumatif,
    finalSts,
    finalSas
  );

  await syncAfterWrite();
  res.json({ success: true });
});

app.post('/api/grades/calculate', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { teacherId, subjectName, className, academicYear, semester, mode } = req.body || {};
  if (!teacherId || !subjectName || !className || !academicYear || !semester || !['sisipan', 'akhir'].includes(mode)) {
    res.status(400).json({ error: 'Parameter perhitungan nilai tidak valid.' });
    return;
  }

  const kktp = db
    .prepare(
      'SELECT interval_value, tp_list FROM kktp_settings WHERE teacher_id = ? AND subject_name = ? AND class_name = ? AND academic_year = ? AND semester = ?'
    )
    .get(Number(teacherId), String(subjectName), String(className), String(academicYear), String(semester)) as
    | { interval_value: number; tp_list: string }
    | undefined;

  const kktpVal = kktp?.interval_value ?? 75;
  let tpList: string[] = ['Tujuan Pembelajaran Lingkup Materi'];
  if (kktp?.tp_list) {
    try {
      const parsed = JSON.parse(kktp.tp_list);
      if (Array.isArray(parsed) && parsed.length > 0) tpList = parsed;
    } catch {
      // default
    }
  }

  const students = db
    .prepare('SELECT id FROM students WHERE class_name = ?')
    .all(String(className)) as Array<{ id: number }>;

  const upsertStmt = db.prepare(
    `INSERT INTO student_grades (student_id, teacher_id, subject_name, class_name, academic_year, semester, sisipan_score, sisipan_competency, final_score, final_competency, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(student_id, teacher_id, subject_name, class_name, academic_year, semester)
     DO UPDATE SET
       sisipan_score = COALESCE(excluded.sisipan_score, student_grades.sisipan_score),
       sisipan_competency = CASE WHEN excluded.sisipan_competency != '' THEN excluded.sisipan_competency ELSE student_grades.sisipan_competency END,
       final_score = COALESCE(excluded.final_score, student_grades.final_score),
       final_competency = CASE WHEN excluded.final_competency != '' THEN excluded.final_competency ELSE student_grades.final_competency END,
       updated_at = datetime('now')`
  );

  const tx = db.transaction(() => {
    for (const st of students) {
      const g = db
        .prepare(
          'SELECT sumatif_scores, sts, sas FROM student_grades WHERE student_id = ? AND teacher_id = ? AND subject_name = ? AND class_name = ? AND academic_year = ? AND semester = ?'
        )
        .get(st.id, Number(teacherId), String(subjectName), String(className), String(academicYear), String(semester)) as
        | { sumatif_scores: string; sts: number | null; sas: number | null }
        | undefined;

      let sumatifVals: number[] = [];
      if (g?.sumatif_scores) {
        try {
          const parsed = JSON.parse(g.sumatif_scores);
          if (Array.isArray(parsed)) {
            sumatifVals = parsed.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
          }
        } catch {
          sumatifVals = [];
        }
      }

      const naSumatif = sumatifVals.length > 0 ? sumatifVals.reduce((a, b) => a + b, 0) / sumatifVals.length : 0;

      if (mode === 'sisipan') {
        const stsVal = typeof g?.sts === 'number' ? g.sts : 0;
        const sisipanScore = Math.round(((naSumatif + stsVal) / 2) * 10) / 10;
        const comp = buildCompetencyText(sisipanScore, tpList, kktpVal);
        upsertStmt.run(
          st.id,
          Number(teacherId),
          String(subjectName),
          String(className),
          String(academicYear),
          String(semester),
          sisipanScore,
          comp,
          null,
          ''
        );
      } else {
        const akhirParts: number[] = [];
        if (typeof g?.sts === 'number') akhirParts.push(g.sts);
        if (typeof g?.sas === 'number') akhirParts.push(g.sas);
        const naAkhir = akhirParts.length > 0 ? akhirParts.reduce((a, b) => a + b, 0) / akhirParts.length : 0;
        const finalScore = Math.round(((naSumatif + naAkhir) / 2) * 10) / 10;
        const comp = buildCompetencyText(finalScore, tpList, kktpVal);
        upsertStmt.run(
          st.id,
          Number(teacherId),
          String(subjectName),
          String(className),
          String(academicYear),
          String(semester),
          null,
          '',
          finalScore,
          comp
        );
      }
    }
  });
  tx();

  await syncAfterWrite();
  res.json({ success: true });
});

// ========================
// ATTENDANCE (Absensi - Wali Kelas)
// ========================
app.get('/api/attendance', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const className = String(req.query.className || '').trim();
  const date = String(req.query.date || '').trim();
  if (!className || !date) {
    res.status(400).json({ error: 'Kelas dan tanggal wajib dipilih.' });
    return;
  }

  const students = db
    .prepare('SELECT id, name, gender, class_name FROM students WHERE class_name = ? ORDER BY name COLLATE NOCASE ASC')
    .all(className) as Array<{ id: number; name: string; gender: string; class_name: string }>;

  const records = db
    .prepare('SELECT student_id, status FROM student_attendance WHERE class_name = ? AND date = ?')
    .all(className, date) as Array<{ student_id: number; status: string }>;

  const map = new Map(records.map((r) => [r.student_id, r.status]));
  res.json(
    students.map((s) => ({
      student_id: s.id,
      student_name: s.name,
      gender: s.gender,
      class_name: s.class_name,
      status: map.get(s.id) || 'H',
    }))
  );
});

app.put('/api/attendance', requireAuth, async (req: AuthedRequest, res: Response) => {
  const { studentId, className, date, status } = req.body || {};
  if (!studentId || !className || !date || !['H', 'S', 'I', 'A'].includes(status)) {
    res.status(400).json({ error: 'Data absensi tidak valid.' });
    return;
  }
  db.prepare(
    `INSERT INTO student_attendance (student_id, class_name, date, status, recorded_by, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(student_id, date)
     DO UPDATE SET status = excluded.status, recorded_by = excluded.recorded_by, updated_at = datetime('now')`
  ).run(Number(studentId), String(className), String(date), String(status), req.session!.full_name);

  await syncAfterWrite();
  res.json({ success: true });
});

app.get('/api/attendance/recap', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const className = String(req.query.className || '').trim();
  const mode = String(req.query.mode || 'bulanan'); // mingguan | bulanan
  const month = String(req.query.month || '').trim(); // YYYY-MM
  const weekStart = String(req.query.weekStart || '').trim(); // YYYY-MM-DD
  const studentNameFilter = String(req.query.studentName || '').trim().toLowerCase();

  if (!className) {
    res.status(400).json({ error: 'Kelas wajib dipilih.' });
    return;
  }

  let students = db
    .prepare('SELECT id, name, gender, class_name FROM students WHERE class_name = ? ORDER BY name COLLATE NOCASE ASC')
    .all(className) as Array<{ id: number; name: string; gender: string; class_name: string }>;

  if (studentNameFilter) {
    students = students.filter((s) => s.name.toLowerCase().includes(studentNameFilter));
  }

  let dateFrom = '';
  let dateTo = '';
  if (mode === 'mingguan' && weekStart) {
    dateFrom = weekStart;
    const d = new Date(weekStart);
    d.setDate(d.getDate() + 6);
    dateTo = d.toISOString().slice(0, 10);
  } else if (month) {
    dateFrom = `${month}-01`;
    dateTo = `${month}-31`;
  }

  let records: Array<{ student_id: number; status: string; date: string }> = [];
  if (dateFrom && dateTo) {
    records = db
      .prepare('SELECT student_id, status, date FROM student_attendance WHERE class_name = ? AND date >= ? AND date <= ?')
      .all(className, dateFrom, dateTo) as Array<{ student_id: number; status: string; date: string }>;
  } else {
    records = db
      .prepare('SELECT student_id, status, date FROM student_attendance WHERE class_name = ?')
      .all(className) as Array<{ student_id: number; status: string; date: string }>;
  }

  const summary = students.map((s) => {
    const mine = records.filter((r) => r.student_id === s.id);
    return {
      student_id: s.id,
      student_name: s.name,
      gender: s.gender,
      class_name: s.class_name,
      H: mine.filter((m) => m.status === 'H').length,
      S: mine.filter((m) => m.status === 'S').length,
      I: mine.filter((m) => m.status === 'I').length,
      A: mine.filter((m) => m.status === 'A').length,
      total: mine.length,
    };
  });

  res.json({ dateFrom, dateTo, summary });
});

// ========================
// REPORT CARD AGGREGATION (Cetak Rapor)
// ========================
app.get('/api/rapor', requireAuth, async (req: AuthedRequest, res: Response) => {
  await ensureFreshFromSpreadsheet();
  const className = String(req.query.className || '').trim();
  const studentId = Number(req.query.studentId || 0);
  const academicYear = String(req.query.academicYear || '2025/2026').trim();
  const semester = String(req.query.semester || 'Ganjil').trim();

  if (!className) {
    res.status(400).json({ error: 'Kelas wajib dipilih.' });
    return;
  }

  const settings = db.prepare('SELECT * FROM school_settings WHERE id = 1').get();
  const homeroom = db
    .prepare(
      `SELECT h.*, t.name as teacher_name
       FROM homeroom_teachers h
       JOIN teachers t ON h.teacher_id = t.id
       WHERE h.class_name = ?`
    )
    .get(className) as { teacher_name: string } | undefined;

  const classSubjects = db
    .prepare(
      `SELECT ts.teacher_id, t.name as teacher_name, s.code as subject_code, s.name as subject_name
       FROM teacher_subjects ts
       JOIN teachers t ON ts.teacher_id = t.id
       JOIN subjects s ON ts.subject_id = s.id
       WHERE ts.class_name = ?
       ORDER BY s.code ASC, s.name ASC`
    )
    .all(className) as Array<{
    teacher_id: number;
    teacher_name: string;
    subject_code: string;
    subject_name: string;
  }>;

  const students = (studentId
    ? db.prepare('SELECT * FROM students WHERE id = ? AND class_name = ?').all(studentId, className)
    : db.prepare('SELECT * FROM students WHERE class_name = ? ORDER BY name COLLATE NOCASE ASC').all(className)) as Array<{
    id: number;
    name: string;
    gender: string;
    class_name: string;
  }>;

  const allGrades = db
    .prepare('SELECT * FROM student_grades WHERE class_name = ? AND academic_year = ? AND semester = ?')
    .all(className, academicYear, semester) as Array<{
    student_id: number;
    teacher_id: number;
    subject_name: string;
    sumatif_scores: string;
    sts: number | null;
    sas: number | null;
    final_score: number | null;
    final_competency: string;
  }>;

  const allAttendance = db
    .prepare('SELECT student_id, status FROM student_attendance WHERE class_name = ?')
    .all(className) as Array<{ student_id: number; status: string }>;

  const reports = students.map((st) => {
    const subjectsList = classSubjects.map((cs) => {
      const g = allGrades.find(
        (gr) =>
          gr.student_id === st.id &&
          gr.subject_name.toLowerCase() === cs.subject_name.toLowerCase()
      );
      let computedScore = g?.final_score ?? null;
      if (computedScore === null && g) {
        let sumatif: number[] = [];
        try {
          sumatif = JSON.parse(g.sumatif_scores).filter((n: unknown) => typeof n === 'number');
        } catch {
          sumatif = [];
        }
        const naSumatif = sumatif.length ? sumatif.reduce((a, b) => a + b, 0) / sumatif.length : 0;
        const akhirArr = [g.sts, g.sas].filter((n): n is number => typeof n === 'number');
        const naAkhir = akhirArr.length ? akhirArr.reduce((a, b) => a + b, 0) / akhirArr.length : 0;
        if (sumatif.length || akhirArr.length) {
          computedScore = Math.round(((naSumatif + naAkhir) / 2) * 10) / 10;
        }
      }

      return {
        subject_code: cs.subject_code,
        subject_name: cs.subject_name,
        teacher_name: cs.teacher_name,
        final_score: computedScore ?? 0,
        competency:
          g?.final_competency ||
          (computedScore !== null
            ? buildCompetencyText(computedScore, ['Tujuan Pembelajaran Lingkup Materi'])
            : 'Belum ada penilaian yang dihitung.'),
      };
    });

    const att = allAttendance.filter((a) => a.student_id === st.id);
    return {
      student: st,
      subjects: subjectsList,
      attendance: {
        S: att.filter((a) => a.status === 'S').length,
        I: att.filter((a) => a.status === 'I').length,
        A: att.filter((a) => a.status === 'A').length,
      },
    };
  });

  res.json({
    settings,
    homeroomTeacherName: homeroom?.teacher_name || 'Belum Ditunjuk',
    academicYear,
    semester,
    className,
    reports,
  });
});

// Download raw Code.gs or Index.html directly from server
app.get('/api/gas-template/:file', requireAuth, (req: AuthedRequest, res: Response) => {
  const file = req.params.file;
  if (file !== 'Code.gs' && file !== 'Index.html') {
    res.status(404).json({ error: 'File template tidak ditemukan.' });
    return;
  }
  const candidates = [
    path.resolve(process.cwd(), file),
    path.resolve(import.meta.dirname, file),
    path.resolve(import.meta.dirname, '..', file),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.status(404).json({ error: 'File belum tersedia.' });
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(fs.readFileSync(filePath, 'utf-8'));
});

// Digital Asset Links for Google Play Store Trusted Web Activity (TWA)
app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
  const pkg = (process.env.ANDROID_PACKAGE_NAME || '').trim() || 'id.sch.saras.rapor';
  const rawFp = (process.env.ANDROID_SHA256_FINGERPRINT || '').trim();
  const fingerprints = rawFp
    ? rawFp
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : ['00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00'];

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: pkg,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
});

async function startServer() {
  const httpServer = http.createServer(app);
  if (!isVercel && !isProduction) {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = (await import(
      /* @vite-ignore */ vitePkg
    )) as typeof import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : true,
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    if (disableHmr) {
      app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            next();
            return;
          }
          const code = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket disabled when DISABLE_HMR=true */'
            )
            .replace(
              'else throw new SendBeforeConnectError("send was called before connect");',
              'else return;'
            )
            .replace(
              'else throw new SendBeforeConnectError("invoke was called before connect");',
              'else return;'
            );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.send(code);
        } catch {
          next();
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  if (!process.env.VERCEL) {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`SARAS server listening on http://localhost:${PORT}`);
    });
    // Initial non-blocking Spreadsheet sync on server boot
    void ensureFreshFromSpreadsheet(0);
  }
}

if (!process.env.VERCEL) {
  void startServer();
}

export default app;

