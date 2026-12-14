const fs = require('fs');
const path = require('path');
const { pipeline } = require('stream/promises');
const { resolveSafePath, PathTraversalError } = require('./pathGuard');

const CHUNK_SIZE = 1024 * 1024; 

const MIME_TYPES = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav',
};

function getMimeType(filename) {
    const ext = path.extname(filename).toLowerCase();
    return MIME_TYPES[ext] || 'application/octet-stream';
}

async function listMediaFiles(mediaDir) {
    await fs.promises.mkdir(mediaDir, { recursive: true });
    const entries = await fs.promises.readdir(mediaDir, { withFileTypes: true });
    const result = [];

    for (const entry of entries) {
        if (!entry.isFile()) continue;
        const ext = path.extname(entry.name).toLowerCase();
        if (!MIME_TYPES[ext]) continue;
        const stat = await fs.promises.stat(path.join(mediaDir, entry.name));
        result.push({ name: entry.name, size: stat.size, mimeType: MIME_TYPES[ext] });
    }

    return result;
}

async function streamMediaFile(req, res, mediaDir, filename) {
    let filePath;
    try {
        filePath = resolveSafePath(mediaDir, filename);
    } catch (err) {
        if (err instanceof PathTraversalError) {
            return res.status(400).json({ error: err.message });
        }
        throw err;
    }

    let stat;
    try {
        stat = await fs.promises.stat(filePath);
    } catch (err) {
        if (err.code === 'ENOENT') {
            return res.status(404).json({ error: 'Медиафайл не найден' });
        }
        throw err;
    }

    if (!stat.isFile()) {
        return res.status(404).json({ error: 'Объект не является файлом' });
    }

    const fileSize = stat.size;
    const mimeType = getMimeType(filePath);
    const rangeHeader = req.headers.range;

    const ac = new AbortController();
    const onClose = () => {
        if (!res.writableFinished) {
            ac.abort();
        }
    };
    res.on('close', onClose);

    try {
        if (rangeHeader) {
            const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
            if (!match) {
                return res
                    .status(416)
                    .set('Content-Range', `bytes */${fileSize}`)
                    .end();
            }

        const start = Number(match[1]);
        const requestedEnd = match[2] ? Number(match[2]) : start + CHUNK_SIZE - 1;
        const end = Math.min(requestedEnd, fileSize - 1);

        if (Number.isNaN(start) || start < 0 || start >= fileSize || start > end) {
            return res
                .status(416)
                .set('Content-Range', `bytes */${fileSize}`)
                .end();
        }

        const contentLength = end - start + 1;
            res.writeHead(206, {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': contentLength,
                'Content-Type': mimeType,
            });

        await pipeline(
            fs.createReadStream(filePath, { start, end }),
            res,
                { signal: ac.signal }
            );
        } else {
            res.writeHead(200, {
                'Content-Length': fileSize,
                'Accept-Ranges': 'bytes',
                'Content-Type': mimeType,
            });

        await pipeline(
            fs.createReadStream(filePath),
                res,
                { signal: ac.signal }
      );
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      return;
    }
    if (!res.headersSent) {
      res.status(500).json({ error: 'Ошибка чтения медиапотока' });
    } else if (!res.writableEnded) {
      res.destroy(err);
    }
  } finally {
    res.off('close', onClose);
  }
}

module.exports = { listMediaFiles, streamMediaFile };