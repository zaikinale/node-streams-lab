const path = require('path');
const express = require('express');
const { listMediaFiles, streamMediaFile } = require('./services/mediaStream');
const { listArchiveFiles, streamZipArchive } = require('./services/archiveService');

const app = express();
const PORT = process.env.PORT || 8000;

const MEDIA_DIR = path.join(__dirname, 'media');
const FILES_DIR = path.join(__dirname, 'files');
const PUBLIC_DIR = path.join(__dirname, 'public');

app.use(express.static(PUBLIC_DIR));

app.get('/api/media', async (req, res) => {
  try {
    const media = await listMediaFiles(MEDIA_DIR);
    res.json(media);
  } catch (err) {
    console.error('Ошибка чтения media:', err);
    res.status(500).json({ error: 'Не удалось получить список медиафайлов' });
  }
});

app.get('/api/stream/:filename', async (req, res) => {
  try {
    await streamMediaFile(req, res, MEDIA_DIR, req.params.filename);
  } catch (err) {
    console.error('Ошибка стриминга:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
  }
});

app.get('/api/files', async (req, res) => {
  try {
    const files = await listArchiveFiles(FILES_DIR);
    res.json(files);
  } catch (err) {
    console.error('Ошибка чтения files:', err);
    res.status(500).json({ error: 'Не удалось получить список файлов' });
  }
});

app.get('/api/archive', async (req, res) => {
  try {
    await streamZipArchive(req, res, FILES_DIR, req.query.files);
  } catch (err) {
    console.error('Ошибка генерации архива:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
  }
});

app.listen(PORT, () => {
  console.log(`Сервер запущен: http://localhost:${PORT}`);
});