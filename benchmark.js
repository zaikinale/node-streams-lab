const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { once } = require('events');
const { pipeline } = require('stream/promises');
const { performance } = require('perf_hooks');

const TMP_DIR = path.join(__dirname, 'tmp');
const LOG_PATH = path.join(TMP_DIR, 'big.log');
const BUFFER_GZ_PATH = path.join(TMP_DIR, 'big-buffer.gz');
const STREAM_GZ_PATH = path.join(TMP_DIR, 'big-stream.gz');

const getRssMb = () => Number((process.memoryUsage().rss / 1024 / 1024).toFixed(2));

async function generateBigLog(targetBytes = 55 * 1024 * 1024) {
    await fs.promises.mkdir(TMP_DIR, { recursive: true });
    const ws = fs.createWriteStream(LOG_PATH, { encoding: 'utf8' });
    const line = '2026-12-14T10:00:00.000Z INFO stream-benchmark payload=0123456789ABCDEF\n';

    let written = 0;
    let i = 0;

    while (written < targetBytes) {
        const chunk = `[${i++}] ${line}`;
        written += Buffer.byteLength(chunk);
        const canContinue = ws.write(chunk);
        if (!canContinue) {
            await once(ws, 'drain');
        }
    }

    ws.end();
    await once(ws, 'finish');
    return written;
}

async function runBufferCompression() {
    const rssBefore = getRssMb();
    const t0 = performance.now();

    const raw = await fs.promises.readFile(LOG_PATH);
    const compressed = zlib.gzipSync(raw);
    await fs.promises.writeFile(BUFFER_GZ_PATH, compressed);

    const elapsedMs = (performance.now() - t0).toFixed(1);
    const rssAfter = getRssMb();
    console.log(
        `[BUFFER] Время: ${elapsedMs} мс | RSS до: ${rssBefore} МБ -> после: ${rssAfter} МБ`
    );
}

async function runStreamCompression() {
    const rssBefore = getRssMb();
    const t0 = performance.now();

    await pipeline(
        fs.createReadStream(LOG_PATH),
        zlib.createGzip(),
        fs.createWriteStream(STREAM_GZ_PATH)
    );

    const elapsedMs = (performance.now() - t0).toFixed(1);
    const rssAfter = getRssMb();
    console.log(
        `[STREAM] Время: ${elapsedMs} мс | RSS до: ${rssBefore} МБ -> после: ${rssAfter} МБ`
    );
}

async function main() {
    const sizeBytes = await generateBigLog();
    console.log(`Сгенерирован big.log: ${(sizeBytes / 1024 / 1024).toFixed(2)} МБ`);

    await runBufferCompression();
    await runStreamCompression();

    const [bufStat, strStat] = await Promise.all([
        fs.promises.stat(BUFFER_GZ_PATH),
        fs.promises.stat(STREAM_GZ_PATH),
    ]);
    console.log(`Размер big-buffer.gz: ${bufStat.size} Б | big-stream.gz: ${strStat.size} Б`);
}

main().catch((err) => {
    console.error('Ошибка бенчмарка:', err);
    process.exit(1);
});