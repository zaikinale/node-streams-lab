const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const { resolveSafePath, PathTraversalError } = require('./pathGuard');

async function listArchiveFiles(filesDir) {
  await fs.promises.mkdir(filesDir, { recursive: true });
  const entries = await fs.promises.readdir(filesDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const stat = await fs.promises.stat(path.join(filesDir, entry.name));
    files.push({ name: entry.name, size: stat.size });
  }

  return files;
}

function normalizeRequestedFiles(rawFiles) {
  if (!rawFiles) return [];
  if (Array.isArray(rawFiles)) {
    return rawFiles.map(String).filter(Boolean);
  }
  return [String(rawFiles)].filter(Boolean);
}

async function validateAndCollectFiles(filesDir, requestedNames) {
  if (requestedNames.length === 0) {
    const err = new Error('Не выбран ни один файл для архивации');
    err.statusCode = 400;
    throw err;
  }

  const collected = [];
  for (const name of requestedNames) {
    let fullPath;
    try {
      fullPath = resolveSafePath(filesDir, name);
    } catch (err) {
      if (err instanceof PathTraversalError) {
        err.statusCode = 400;
      }
      throw err;
    }

    let stat;
    try {
      stat = await fs.promises.stat(fullPath);
    } catch (err) {
      if (err.code === 'ENOENT') {
        const notFoundErr = new Error(`Файл не найден: ${path.basename(fullPath)}`);
        notFoundErr.statusCode = 404;
        throw notFoundErr;
      }
      throw err;
    }

    if (!stat.isFile()) {
      const dirErr = new Error(`Объект не является файлом: ${path.basename(fullPath)}`);
      dirErr.statusCode = 400;
      throw dirErr;
    }

    collected.push({
      name: path.basename(fullPath),
      fullPath,
      size: stat.size,
    });
  }

  return collected;
}

async function streamZipArchive(req, res, filesDir, rawFilesParam) {
  const requestedNames = normalizeRequestedFiles(rawFilesParam);

  let items;
  try {
    items = await validateAndCollectFiles(filesDir, requestedNames);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="bundle.zip"');

  const archive = archiver('zip', { zlib: { level: 9 } });

  let finished = false;
  const onClose = () => {
    if (!finished && !res.writableFinished) {
      archive.abort();
    }
  };
  res.on('close', onClose);

  archive.on('error', (err) => {
    console.error('Ошибка сборки ZIP:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Ошибка сборки архива' });
    } else if (!res.writableEnded) {
      res.end();
    }
  });

  archive.pipe(res);

  for (const item of items) {
    archive.file(item.fullPath, { name: item.name });
  }

  const manifestLines = [
    `Generated at: ${new Date().toISOString()}`,
    `Files count: ${items.length}`,
    'Files:',
    ...items.map((item) => ` - ${item.name} (${item.size} bytes)`),
  ];
  archive.append(manifestLines.join('\n') + '\n', { name: 'manifest.txt' });

  try {
    await archive.finalize();
    finished = true;
  } finally {
    res.off('close', onClose);
  }
}

module.exports = { listArchiveFiles, streamZipArchive };