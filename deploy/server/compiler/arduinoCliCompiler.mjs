import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

function parseBoundedInt(raw, fallback, min, max) {
  const n = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const TARGET_FQBN = 'arduino:avr:uno';
export const MAX_SKETCH_SOURCE_BYTES = 256 * 1024;
export const DEFAULT_COMPILE_TIMEOUT_MS = 30_000;
export const MAX_OUTPUT_CHARS = 128 * 1024;
export const MAX_CONCURRENT_COMPILES = parseBoundedInt(
  process.env.COMPILER_MAX_CONCURRENT,
  1,
  1,
  8,
);
export const MAX_COMPILE_QUEUE_DEPTH = parseBoundedInt(
  process.env.COMPILER_MAX_QUEUE,
  12,
  1,
  50,
);

const WINDOWS_CLI_CANDIDATES = [
  process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'Programs', 'arduino-cli', 'arduino-cli.exe')
    : null,
  process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', 'arduino-cli.exe')
    : null,
  'C:\\Program Files\\Arduino CLI\\arduino-cli.exe',
  'C:\\Program Files (x86)\\Arduino CLI\\arduino-cli.exe',
].filter(Boolean);

export function sanitizeSketchBaseName(rawFileName) {
  const base = String(rawFileName || 'BlinkSketch.ino')
    .split(/[/\\]/)
    .pop()
    .replace(/\.(ino|pde|cpp|c|h)$/i, '')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .replace(/^[^A-Za-z0-9]+/, '')
    .slice(0, 48);
  return base || 'BlinkSketch';
}

function capText(text, maxChars = MAX_OUTPUT_CHARS) {
  if (!text) return '';
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n...[output truncated]`;
}

export async function resolveArduinoCliPath(explicitPath) {
  const override = explicitPath !== undefined ? explicitPath : process.env.ARDUINO_CLI_PATH;
  if (override !== undefined && override !== '') {
    try {
      await fs.access(override);
      return override;
    } catch {
      return null;
    }
  }
  if (override === '') {
    // Explicit empty override allows tests to simulate missing CLI deterministically
    return null;
  }

  for (const candidate of WINDOWS_CLI_CANDIDATES) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try next candidate
    }
  }

  try {
    const cmd = process.platform === 'win32' ? 'where.exe' : 'which';
    const { stdout } = await execFileAsync(cmd, ['arduino-cli'], {
      timeout: 3000,
      windowsHide: true,
    });
    const first = stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find(Boolean);
    if (first) return first;
  } catch {
    // Not found on PATH
  }

  return null;
}

const HEALTH_CACHE_TTL_MS = 60_000;
let cachedHealth = null;
let cachedHealthAt = 0;

export async function checkCompilerHealth({ cliPathOverride, bypassCache } = {}) {
  if (
    !bypassCache &&
    cliPathOverride === undefined &&
    cachedHealth &&
    Date.now() - cachedHealthAt < HEALTH_CACHE_TTL_MS
  ) {
    return cachedHealth;
  }
  const cliPath = await resolveArduinoCliPath(cliPathOverride);
  if (!cliPath) {
    return {
      ok: false,
      cliAvailable: false,
      cliVersion: null,
      avrCoreInstalled: false,
      avrCoreVersion: null,
      targetFqbn: TARGET_FQBN,
      errorCode: 'CLI_NOT_FOUND',
      setupHint:
        'Install Arduino CLI on Windows (`winget install ArduinoSA.CLI`), then run `arduino-cli core install arduino:avr`.',
    };
  }

  let cliVersion = null;
  try {
    const { stdout } = await execFileAsync(cliPath, ['version', '--format', 'json'], {
      timeout: 5000,
      windowsHide: true,
    });
    const parsed = JSON.parse(stdout);
    cliVersion = parsed.VersionString ?? parsed.version ?? null;
  } catch {
    cliVersion = 'unknown';
  }

  let avrCoreInstalled = false;
  let avrCoreVersion = null;
  try {
    const { stdout } = await execFileAsync(cliPath, ['core', 'list', '--format', 'json'], {
      timeout: 8000,
      windowsHide: true,
    });
    const parsed = JSON.parse(stdout);
    const platforms = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.platforms)
        ? parsed.platforms
        : [];
    const avr = platforms.find(
      (p) => p?.id === 'arduino:avr' || p?.ID === 'arduino:avr',
    );
    if (avr) {
      avrCoreInstalled = true;
      avrCoreVersion = avr.installed_version ?? avr.Installed ?? avr.latest_version ?? null;
    }
  } catch {
    avrCoreInstalled = false;
  }

  if (!avrCoreInstalled) {
    return {
      ok: false,
      cliAvailable: true,
      cliVersion,
      avrCoreInstalled: false,
      avrCoreVersion: null,
      targetFqbn: TARGET_FQBN,
      errorCode: 'AVR_CORE_MISSING',
      setupHint:
        'Arduino CLI is installed, but the `arduino:avr` board core is missing. Run: `arduino-cli core update-index` then `arduino-cli core install arduino:avr`.',
    };
  }

  const result = {
    ok: true,
    cliAvailable: true,
    cliVersion,
    avrCoreInstalled: true,
    avrCoreVersion,
    targetFqbn: TARGET_FQBN,
  };
  if (cliPathOverride === undefined) {
    cachedHealth = result;
    cachedHealthAt = Date.now();
  }
  return result;
}

export function parseGccDiagnostics(rawText, displayFileName) {
  const diagnostics = [];
  const seen = new Set();
  const re = /^((?:[A-Za-z]:)?[^:\r\n]+):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.+)$/gim;

  let match;
  while ((match = re.exec(rawText)) !== null) {
    const rawFile = match[1].trim();
    const line = Number.parseInt(match[2], 10);
    const column = match[3] ? Number.parseInt(match[3], 10) : undefined;
    const rawKind = match[4].toLowerCase();
    const message = match[5].trim();

    if (!Number.isFinite(line) || line < 1) continue;
    // Skip internal core/toolchain headers unless no sketch lines exist; keep sketch diagnostics clean
    const isSketchFile =
      rawFile.endsWith('.ino') ||
      rawFile.endsWith('.ino.cpp') ||
      rawFile.toLowerCase().includes(displayFileName.replace(/\..+$/, '').toLowerCase());
    if (!isSketchFile && rawKind === 'note') continue;

    const severity =
      rawKind === 'warning'
        ? 'warning'
        : rawKind === 'note'
          ? 'info'
          : 'error';

    const key = `${line}:${column ?? 0}:${severity}:${message}`;
    if (seen.has(key)) continue;
    seen.add(key);

    diagnostics.push({
      file: isSketchFile ? displayFileName : path.basename(rawFile),
      line,
      ...(column !== undefined ? { column } : {}),
      severity,
      message,
    });
  }

  return diagnostics;
}

function killProcessTree(child) {
  if (!child || child.pid === undefined) return;
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      return;
    } catch {
      // Fallback below
    }
  }
  try {
    child.kill('SIGKILL');
  } catch {
    // Ignore already exited
  }
}

let activeCompiles = 0;
const compileWaitQueue = [];

export function getCompilerQueueMetrics() {
  return {
    activeCompiles,
    queuedCompiles: compileWaitQueue.length,
    maxConcurrent: MAX_CONCURRENT_COMPILES,
    maxQueueDepth: MAX_COMPILE_QUEUE_DEPTH,
  };
}

function acquireCompileSlot({
  signal,
  maxConcurrent = MAX_CONCURRENT_COMPILES,
  maxQueueDepth = MAX_COMPILE_QUEUE_DEPTH,
} = {}) {
  if (signal?.aborted) {
    return Promise.reject(Object.assign(new Error('Compilation request aborted.'), { code: 'COMPILE_ABORTED' }));
  }
  if (activeCompiles < maxConcurrent) {
    activeCompiles += 1;
    return Promise.resolve();
  }
  if (compileWaitQueue.length >= maxQueueDepth) {
    return Promise.reject(
      Object.assign(
        new Error('Compiler queue is full. Please retry in a few seconds.'),
        { code: 'SERVER_BUSY' },
      ),
    );
  }
  return new Promise((resolve, reject) => {
    const entry = {
      resolve: () => {
        if (signal && onAbort) signal.removeEventListener('abort', onAbort);
        resolve();
      },
    };
    const onAbort = () => {
      const idx = compileWaitQueue.indexOf(entry);
      if (idx !== -1) compileWaitQueue.splice(idx, 1);
      reject(Object.assign(new Error('Compilation request aborted.'), { code: 'COMPILE_ABORTED' }));
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
    compileWaitQueue.push(entry);
  });
}

function releaseCompileSlot() {
  const next = compileWaitQueue.shift();
  if (next) {
    next.resolve();
  } else {
    activeCompiles = Math.max(0, activeCompiles - 1);
  }
}

export async function compileArduinoSketch(
  { fileName, code, fqbn },
  options = {},
) {
  const startedAt = Date.now();
  const targetFqbn = fqbn ?? TARGET_FQBN;

  if (targetFqbn !== TARGET_FQBN) {
    return {
      ok: false,
      errorCode: 'UNSUPPORTED_BOARD',
      message: `Unsupported board FQBN "${targetFqbn}". Only "${TARGET_FQBN}" (Arduino UNO R3) is supported.`,
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }

  if (typeof code !== 'string' || code.trim().length === 0) {
    return {
      ok: false,
      errorCode: 'EMPTY_SKETCH',
      message: 'Sketch source code is empty. Add setup() and loop() before compiling.',
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }

  const byteLen = Buffer.byteLength(code, 'utf8');
  if (byteLen > MAX_SKETCH_SOURCE_BYTES) {
    return {
      ok: false,
      errorCode: 'PAYLOAD_TOO_LARGE',
      message: `Sketch size (${Math.round(byteLen / 1024)} KB) exceeds the 256 KB maximum limit.`,
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }

  const cliPath = await resolveArduinoCliPath(options.cliPathOverride);
  if (!cliPath) {
    return {
      ok: false,
      errorCode: 'CLI_NOT_FOUND',
      message:
        'Arduino CLI is not installed or not found on PATH. Install via `winget install ArduinoSA.CLI` and run `arduino-cli core install arduino:avr`.',
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_COMPILE_TIMEOUT_MS;
  const baseName = sanitizeSketchBaseName(fileName);
  const displayFileName = `${baseName}.ino`;

  try {
    await acquireCompileSlot({
      signal: options.signal,
      maxConcurrent: options.maxConcurrent,
      maxQueueDepth: options.maxQueueDepth,
    });
  } catch (err) {
    const code = err?.code === 'SERVER_BUSY' ? 'SERVER_BUSY' : 'COMPILE_ABORTED';
    return {
      ok: false,
      errorCode: code,
      message: err instanceof Error ? err.message : 'Compiler is busy.',
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }
  let tempRoot = null;

  try {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'uno-compile-'));
    const sketchDir = path.join(tempRoot, baseName);
    const outDir = path.join(tempRoot, 'out');
    await fs.mkdir(sketchDir, { recursive: true });
    await fs.mkdir(outDir, { recursive: true });
    await fs.writeFile(path.join(sketchDir, displayFileName), code, 'utf8');

    const args = [
      'compile',
      '--fqbn',
      TARGET_FQBN,
      '--warnings',
      'all',
      '--format',
      'json',
      '--output-dir',
      outDir,
      sketchDir,
    ];

    const execResult = await new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let settled = false;
      let timedOut = false;

      const child = execFile(
        cliPath,
        args,
        {
          shell: false,
          windowsHide: true,
          maxBuffer: 2 * 1024 * 1024,
        },
        (err, out, errOut) => {
          stdout = out ?? '';
          stderr = errOut ?? '';
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ err, stdout, stderr, timedOut });
        },
      );

      const timer = setTimeout(() => {
        timedOut = true;
        killProcessTree(child);
      }, timeoutMs);

      if (options.signal) {
        if (options.signal.aborted) {
          killProcessTree(child);
        } else {
          options.signal.addEventListener('abort', () => killProcessTree(child), {
            once: true,
          });
        }
      }
    });

    const durationMs = Date.now() - startedAt;

    if (execResult.timedOut) {
      return {
        ok: false,
        errorCode: 'COMPILE_TIMEOUT',
        message: `Compilation timed out after ${Math.round(timeoutMs / 1000)} seconds.`,
        durationMs,
        diagnostics: [],
        stdout: capText(execResult.stdout),
        stderr: capText(execResult.stderr),
      };
    }

    let cliJson = null;
    try {
      cliJson = JSON.parse(execResult.stdout);
    } catch {
      cliJson = null;
    }

    const compilerOut = cliJson?.compiler_out ?? execResult.stdout ?? '';
    const compilerErr = cliJson?.compiler_err ?? execResult.stderr ?? '';
    const cliErrorMsg = cliJson?.error ?? '';
    const combinedErr = [compilerErr, cliErrorMsg].filter(Boolean).join('\n');

    if (
      combinedErr.includes("platform 'arduino:avr' not found") ||
      combinedErr.includes('Platform arduino:avr') ||
      combinedErr.includes('Unknown FQBN')
    ) {
      return {
        ok: false,
        errorCode: 'AVR_CORE_MISSING',
        message:
          'Arduino AVR core (`arduino:avr`) is not installed. Run `arduino-cli core update-index` and `arduino-cli core install arduino:avr`.',
        durationMs,
        diagnostics: [],
        stdout: capText(compilerOut),
        stderr: capText(combinedErr),
      };
    }

    const diagnostics = parseGccDiagnostics(combinedErr, displayFileName);
    const compileFailed = Boolean(execResult.err) || cliJson?.success === false;

    if (compileFailed) {
      return {
        ok: false,
        errorCode: 'COMPILE_ERROR',
        message:
          diagnostics.length > 0
            ? `Compilation failed with ${diagnostics.filter((d) => d.severity === 'error').length || diagnostics.length} diagnostic(s).`
            : cliErrorMsg || 'Arduino sketch compilation failed.',
        durationMs,
        diagnostics,
        stdout: capText(compilerOut),
        stderr: capText(combinedErr),
      };
    }

    // Locate application HEX without bootloader (`<BaseName>.ino.hex`)
    const expectedHexPath = path.join(outDir, `${displayFileName}.hex`);
    let hexText = '';
    try {
      hexText = await fs.readFile(expectedHexPath, 'utf8');
    } catch {
      const files = await fs.readdir(outDir).catch(() => []);
      const fallbackHex = files.find(
        (f) => f.endsWith('.hex') && !f.includes('with_bootloader'),
      );
      if (fallbackHex) {
        hexText = await fs.readFile(path.join(outDir, fallbackHex), 'utf8');
      }
    }

    if (!hexText || !hexText.includes(':00000001FF')) {
      return {
        ok: false,
        errorCode: 'HEX_OUTPUT_MISSING',
        message: 'Compilation finished, but valid application .hex output was not generated.',
        durationMs,
        diagnostics,
        stdout: capText(compilerOut),
        stderr: capText(combinedErr),
      };
    }

    const programBytes =
      cliJson?.builder_result?.executable_sections?.find((s) => s?.name === 'text')?.size ??
      undefined;
    const maxProgramBytes =
      cliJson?.builder_result?.executable_sections?.find((s) => s?.name === 'text')?.max_size ??
      32256;

    return {
      ok: true,
      fqbn: TARGET_FQBN,
      durationMs,
      hex: hexText,
      hexFileName: `${displayFileName}.hex`,
      programBytes,
      maxProgramBytes,
      diagnostics, // preserves compiler warnings even on success
      stdout: capText(compilerOut),
      stderr: capText(combinedErr),
    };
  } finally {
    releaseCompileSlot();
    if (tempRoot) {
      await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => {});
    }
  }
}
