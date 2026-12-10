import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import net from 'node:net';

function isPortListening(port = 8000, timeoutMs = 150): Promise<boolean> {
  return new Promise((resolve) => {
    const s = new net.Socket();
    let settled = false;
    s.setTimeout(timeoutMs);
    s.on('connect', () => {
      if (!settled) {
        settled = true;
        s.destroy();
        resolve(true);
      }
    });
    s.on('timeout', () => {
      if (!settled) {
        settled = true;
        s.destroy();
        resolve(false);
      }
    });
    s.on('error', () => {
      if (!settled) {
        settled = true;
        s.destroy();
        resolve(false);
      }
    });
    s.connect(port, '127.0.0.1');
  });
}

function silentOfflineProxyGuard(): Plugin {
  return {
    name: 'silent-offline-proxy-guard',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.startsWith('/api/stable-audio')) {
          const active = await isPortListening(8000);
          if (!active) {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ offline: true, error: 'Stable Audio daemon is offline' }));
            return;
          }
        }
        next();
      });
    },
  };
}

const SERVER_LOG_PRIORITY: Record<string, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
  verbose: 5,
};

const ANSI = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  bold: '\x1b[1m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  blue: '\x1b[34m',
  gray: '\x1b[90m',
  magenta: '\x1b[35m',
};

const LEVEL_ANSI: Record<string, string> = {
  error: `${ANSI.bold}${ANSI.red}`,
  warn: `${ANSI.bold}${ANSI.yellow}`,
  info: `${ANSI.bold}${ANSI.cyan}`,
  debug: `${ANSI.blue}`,
  verbose: `${ANSI.gray}`,
};

function formatTerminalLogEntry(entry: {
  timestamp?: string;
  level?: string;
  namespace?: string;
  message?: string;
  data?: unknown;
  error?: { name?: string; message?: string; stack?: string[]; cause?: unknown };
  callSite?: string;
  stack?: string[];
}): string {
  const level = (entry.level || 'info').toLowerCase();
  const iso = entry.timestamp || new Date().toISOString();
  const tIdx = iso.indexOf('T');
  const time = tIdx !== -1 ? iso.slice(tIdx + 1, tIdx + 13) : iso;
  const badgeColor = LEVEL_ANSI[level] || ANSI.cyan;
  const levelTag = level.toUpperCase().padEnd(7, ' ');
  const ns = entry.namespace || 'app';
  const callSiteStr = entry.callSite ? ` ${ANSI.dim}(${entry.callSite})${ANSI.reset}` : '';

  const lines: string[] = [
    `${ANSI.dim}${time}${ANSI.reset} ${badgeColor}${levelTag}${ANSI.reset} ${ANSI.magenta}[${ns}]${ANSI.reset} ${entry.message || ''}${callSiteStr}`,
  ];

  if (entry.data !== undefined) {
    try {
      const compact = JSON.stringify(entry.data);
      const clipped = compact.length > 800 ? `${compact.slice(0, 800)}…` : compact;
      lines.push(`${ANSI.dim}              ${clipped}${ANSI.reset}`);
    } catch {
      // Ignore unserializable data
    }
  }

  if (entry.error) {
    lines.push(
      `              ${ANSI.red}${entry.error.name || 'Error'}: ${entry.error.message || ''}${ANSI.reset}`
    );
    if (Array.isArray(entry.error.stack)) {
      for (const frame of entry.error.stack.slice(0, 10)) {
        lines.push(`${ANSI.dim}                at ${frame}${ANSI.reset}`);
      }
    }
  }

  if (Array.isArray(entry.stack) && entry.stack.length > 0 && !entry.error?.stack?.length) {
    for (const frame of entry.stack.slice(0, 8)) {
      lines.push(`${ANSI.dim}                at ${frame}${ANSI.reset}`);
    }
  }

  return lines.join('\n');
}

function storiaDevLogBridge(): Plugin {
  const MAX_BODY_BYTES = 256 * 1024;

  return {
    name: 'storia-dev-log-bridge',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/__storia_log' || req.method !== 'POST') {
          next();
          return;
        }

        const serverLevel = (process.env.STORIA_SERVER_LOG_LEVEL || 'verbose').toLowerCase();
        const maxPriority = SERVER_LOG_PRIORITY[serverLevel] ?? SERVER_LOG_PRIORITY.verbose;

        const chunks: Buffer[] = [];
        let totalBytes = 0;
        let overflowed = false;

        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_BODY_BYTES) {
            overflowed = true;
            return;
          }
          chunks.push(chunk);
        });

        req.on('end', () => {
          res.writeHead(overflowed ? 413 : 204);
          res.end();
          if (overflowed || maxPriority === 0) return;

          try {
            const body = Buffer.concat(chunks).toString('utf8');
            const parsed = JSON.parse(body);
            const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];

            for (const entry of entries) {
              const prio = SERVER_LOG_PRIORITY[String(entry?.level || 'info').toLowerCase()] ?? 3;
              if (prio > maxPriority) continue;

              const formatted = formatTerminalLogEntry(entry);
              if (prio <= SERVER_LOG_PRIORITY.warn) {
                process.stderr.write(`${formatted}\n`);
              } else {
                process.stdout.write(`${formatted}\n`);
              }
            }
          } catch {
            // Ignore malformed client log payloads in dev
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), silentOfflineProxyGuard(), storiaDevLogBridge()],
  server: {
    host: '127.0.0.1',
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
    proxy: {
      '/api/stable-audio': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/stable-audio/, ''),
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if (res && 'writeHead' in res && !(res as any).headersSent) {
              (res as any).writeHead(503, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Stable Audio daemon offline', code: 'ECONNREFUSED' }));
            }
          });
        },
      },
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});

