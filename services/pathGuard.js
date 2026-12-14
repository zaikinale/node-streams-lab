const path = require('path');

class PathTraversalError extends Error {
    constructor(message = 'Некорректный путь к файлу') {
        super(message);
        this.name = 'PathTraversalError';
        this.statusCode = 400;
    }
}

function resolveSafePath(baseDir, rawFilename) {
    if (typeof rawFilename !== 'string' || rawFilename.length === 0) {
        throw new PathTraversalError('Имя файла не указано');
    }

    const decoded = decodeURIComponent(rawFilename);
    if (decoded.includes('\0') || path.basename(decoded) !== decoded) {
        throw new PathTraversalError('Запрещённое имя файла');
    }

    const rootResolved = path.resolve(baseDir);
    const targetResolved = path.resolve(rootResolved, decoded);
    const prefix = rootResolved.endsWith(path.sep)
        ? rootResolved
        : rootResolved + path.sep;

    if (!targetResolved.startsWith(prefix)) {
        throw new PathTraversalError('Попытка выхода за пределы директории');
    }

    return targetResolved;
}

module.exports = { resolveSafePath, PathTraversalError };