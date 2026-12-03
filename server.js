import express from 'express';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import { notifyBooking, notifyCancel } from './notify.js';

const OPEN = +process.env.OPEN_HOUR || 10, CLOSE = +process.env.CLOSE_HOUR || 20;
const PRICE = +process.env.PRICE || 40, NDAYS = 14, TZ = 'America/Sao_Paulo';
const ADMIN = process.env.ADMIN_TOKEN || '';

const db = new Database(process.env.DB_FILE || 'studio.db');
db.exec(`CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY, date TEXT NOT NULL, hour INTEGER NOT NULL,
  name TEXT NOT NULL, cpf TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL,
  code TEXT NOT NULL, consent INTEGER NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (date, hour))`);

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: TZ });
const nowHour = () => +new Date().toLocaleString('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }) % 24;
const dayList = () => Array.from({ length: NDAYS }, (_, i) => {
  const d = new Date(today() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10);
});
function cpfOk(c) {
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0; for (let i = 0; i < t; i++) s += c[i] * (t + 1 - i);
    if (((s * 10) % 11) % 10 != c[t]) return false;
  }
  return true;
}
const hits = new Map();
const limited = (req) => {
  const n = Date.now(), a = (hits.get(req.ip) || []).filter((t) => n - t < 60000); a.push(n); hits.set(req.ip, a);
  return a.length > 10;
};

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10kb' }));
app.use(express.static('public'));

app.get('/api/config', (_, res) => res.json({ open: OPEN, close: CLOSE, price: PRICE, days: dayList() }));

// Público: nunca expõe CPF, telefone ou e-mail
app.get('/api/slots', (_, res) =>
  res.json(db.prepare('SELECT id, date, hour, name FROM bookings WHERE date >= ?').all(today())));

app.post('/api/bookings', (req, res) => {
  if (limited(req)) return res.status(429).json({ error: 'Muitas tentativas. Aguarde um minuto.' });
  const { name, cpf, phone, email, date, hour, consent } = req.body || {};
  const n = String(name || '').trim().slice(0, 40), e = String(email || '').trim();
  const c = String(cpf || '').replace(/\D/g, ''), p = String(phone || '').replace(/\D/g, ''), h = Number(hour);
  const err = !n ? 'Informe o nome.'
    : !cpfOk(c) ? 'CPF inválido.'
    : p.length < 10 || p.length > 11 ? 'Celular inválido.'
    : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? 'E-mail inválido.'
    : consent !== true ? 'É preciso autorizar o uso dos dados.'
    : !dayList().includes(date) || !Number.isInteger(h) || h < OPEN || h >= CLOSE || (date === today() && h <= nowHour())
      ? 'Horário indisponível.' : null;
  if (err) return res.status(400).json({ error: err });
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  try {
    const r = db.prepare('INSERT INTO bookings (date,hour,name,cpf,phone,email,code,consent) VALUES (?,?,?,?,?,?,?,1)')
      .run(date, h, n, c, p, e, code);
    const b = { id: Number(r.lastInsertRowid), date, hour: h, name: n, phone: p, email: e, code };
    notifyBooking(b, PRICE).catch((x) => console.error('notify', x));
    res.status(201).json({ id: b.id, code });
  } catch (x) {
    if (String(x.code).startsWith('SQLITE_CONSTRAINT')) return res.status(409).json({ error: 'Esse horário acabou de ser reservado.' });
    console.error(x); res.status(500).json({ error: 'Erro interno.' });
  }
});

app.delete('/api/bookings/:id', (req, res) => {
  const b = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  const isAdmin = ADMIN && req.get('authorization') === `Bearer ${ADMIN}`;
  if (!b || (!isAdmin && req.query.code !== b.code)) return res.status(404).json({ error: 'Reserva não encontrada ou código incorreto.' });
  db.prepare('DELETE FROM bookings WHERE id = ?').run(b.id);
  notifyCancel(b).catch((x) => console.error('notify', x));
  res.json({ ok: true });
});

// Só o dono: lista completa com dados de contato
app.get('/api/admin/bookings', (req, res) => {
  if (!ADMIN || req.get('authorization') !== `Bearer ${ADMIN}`) return res.status(401).json({ error: 'Não autorizado.' });
  res.json(db.prepare('SELECT id,date,hour,name,cpf,phone,email,created FROM bookings ORDER BY date,hour').all());
});

app.listen(process.env.PORT || 3000, () => console.log('Agenda no ar'));
