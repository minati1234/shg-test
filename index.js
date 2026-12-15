import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initSchema, seedIfEmpty } from './db.js';
import { attachActor } from './middleware/auth.js';
import apiRouter from './routes/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

initSchema();
seedIfEmpty();

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(attachActor);

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api', apiRouter);

const clientDist = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`SHG Sakhi server running on http://localhost:${PORT}`);
});
