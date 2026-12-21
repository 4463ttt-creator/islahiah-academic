import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';

import './db.js';
import authRoutes from './routes/auth.js';
import teacherRoutes from './routes/teachers.js';
import taskRoutes from './routes/tasks.js';
import announcementRoutes from './routes/announcements.js';
import dashboardRoutes from './routes/dashboard.js';
import sheetsRoutes from './routes/sheets.js';
import attendanceRoutes, { syncAllAttendanceSheets } from './routes/attendance.js';
import porporRoutes from './routes/porpor.js';
import { restoreFromSheetIfConfigured } from './sheetStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, '..', 'dist');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.use('/api/auth', authRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/sheets', sheetsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/porpor', porporRoutes);
app.use('/api', dashboardRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Academic Tracker server running at http://localhost:${PORT}`);
  restoreFromSheetIfConfigured();
  syncAllAttendanceSheets()
    .then((r) => console.log(`[Attendance] Auto-synced ${r.syncedRooms}/${r.totalRooms} rooms (${r.totalRecords} records)`))
    .catch((err) => console.error('[Attendance] Auto-sync failed:', err instanceof Error ? err.message : err));
});
