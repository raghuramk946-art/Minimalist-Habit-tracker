const http = require('http');
const fs = require('fs');
const path = require('path');

const HOST = '127.0.0.1';
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const ROOT_DIR = path.resolve(__dirname);

// Strict allowlist of public static assets safe to serve in local development
const ALLOWED_FILES = new Set([
  'index.html',
  'style.css',
  'app.js',
  'google_sheets_tracker.html'
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()'
};

function sendText(res, statusCode, message) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8'
  });
  res.end(message);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return sendText(res, 405, 'Method Not Allowed');
  }

  let rawPath;
  try {
    const parsedUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    rawPath = decodeURIComponent(parsedUrl.pathname);
  } catch {
    return sendText(res, 400, 'Bad Request');
  }

  // Reject null bytes, backslashes, or any path traversal attempt
  if (rawPath.includes('\0') || rawPath.includes('\\')) {
    return sendText(res, 400, 'Bad Request');
  }

  const relativePath = rawPath === '/' ? 'index.html' : rawPath.replace(/^\/+/, '');
  const normalized = path.posix.normalize(relativePath);

  // Block hidden files (dotfiles), parent escapes, and anything outside the allowlist
  if (
    normalized.startsWith('..') ||
    normalized.startsWith('.') ||
    normalized.includes('/.') ||
    !ALLOWED_FILES.has(normalized)
  ) {
    return sendText(res, 404, 'Not Found');
  }

  const targetPath = path.resolve(ROOT_DIR, normalized);
  const relativeCheck = path.relative(ROOT_DIR, targetPath);
  if (relativeCheck.startsWith('..') || path.isAbsolute(relativeCheck)) {
    return sendText(res, 403, 'Forbidden');
  }

  fs.realpath(targetPath, (realErr, resolvedPath) => {
    if (realErr) {
      return sendText(res, realErr.code === 'ENOENT' ? 404 : 500, realErr.code === 'ENOENT' ? 'Not Found' : 'Internal Server Error');
    }

    const realRelative = path.relative(ROOT_DIR, resolvedPath);
    if (realRelative.startsWith('..') || path.isAbsolute(realRelative)) {
      return sendText(res, 403, 'Forbidden');
    }

    fs.stat(resolvedPath, (statErr, stats) => {
      if (statErr || !stats.isFile()) {
        return sendText(res, 404, 'Not Found');
      }

      const extname = path.extname(resolvedPath).toLowerCase();
      const contentType = MIME_TYPES[extname] || 'application/octet-stream';

      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': contentType,
        'Content-Length': stats.size
      });

      if (req.method === 'HEAD') {
        return res.end();
      }

      const stream = fs.createReadStream(resolvedPath);
      stream.on('error', () => {
        if (!res.headersSent) {
          sendText(res, 500, 'Internal Server Error');
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
    });
  });
});

server.listen(PORT, HOST, () => {
  console.log(`MYDAY local dev server running at http://${HOST}:${PORT}/`);
});
