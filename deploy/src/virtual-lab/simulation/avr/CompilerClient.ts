import { parseIntelHex } from './IntelHexLoader';
import type {
  CompileSketchResult,
  CompilerHealthStatus,
} from './SketchTypes';

const DEFAULT_TARGET_FQBN = 'arduino:avr:uno';
const CLIENT_COMPILE_TIMEOUT_MS = 60_000;

export function normalizeCompilerApiBase(rawUrl?: string): string {
  if (!rawUrl) return '';
  return rawUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api\/compiler$/i, '');
}

export function getCompilerApiBase(): string {
  const envUrl = (
    import.meta as unknown as { env?: { VITE_COMPILER_API_URL?: string } }
  ).env?.VITE_COMPILER_API_URL;
  return normalizeCompilerApiBase(envUrl);
}

function isLocalHostname(): boolean {
  if (typeof window === 'undefined') return true;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function buildUnreachableMessage(base: string): string {
  if (base) {
    return `Hosted Arduino compiler service (${base}) is currently unreachable. Please check your connection or retry shortly.`;
  }
  if (!isLocalHostname()) {
    return 'Arduino compiler service is not configured or unreachable for this deployment (VITE_COMPILER_API_URL).';
  }
  return 'Could not reach the local Arduino compiler service. Start it with `npm run compiler` (port 4199) or set VITE_COMPILER_API_URL.';
}

function createCombinedSignal(
  externalSignal?: AbortSignal,
  timeoutMs = CLIENT_COMPILE_TIMEOUT_MS,
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export async function checkCompilerHealth(
  signal?: AbortSignal,
): Promise<CompilerHealthStatus> {
  const base = getCompilerApiBase();
  const { signal: combinedSignal, cleanup } = createCombinedSignal(signal, 8000);
  try {
    const res = await fetch(`${base}/api/compiler/health`, {
      method: 'GET',
      signal: combinedSignal,
    });
    const data = (await res.json()) as CompilerHealthStatus;
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError' && signal?.aborted) {
      throw err;
    }
    return {
      ok: false,
      cliAvailable: false,
      cliVersion: null,
      avrCoreInstalled: false,
      avrCoreVersion: null,
      targetFqbn: DEFAULT_TARGET_FQBN,
      errorCode: 'COMPILER_UNREACHABLE',
      setupHint: buildUnreachableMessage(base),
    };
  } finally {
    cleanup();
  }
}

export async function compileArduinoSketch(
  params: {
    fileName: string;
    code: string;
    fqbn?: string;
  },
  signal?: AbortSignal,
): Promise<CompileSketchResult> {
  const base = getCompilerApiBase();
  const startedAt = Date.now();

  if (!base && !isLocalHostname()) {
    return {
      ok: false,
      errorCode: 'COMPILER_NOT_CONFIGURED',
      message:
        'Hosted Arduino compiler URL (VITE_COMPILER_API_URL) is not configured for this deployment.',
      durationMs: 0,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }

  const { signal: combinedSignal, cleanup, didTimeout } = createCombinedSignal(signal);

  let res: Response;
  try {
    res = await fetch(`${base}/api/compiler/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: params.fileName,
        code: params.code,
        fqbn: params.fqbn ?? DEFAULT_TARGET_FQBN,
      }),
      signal: combinedSignal,
    });
  } catch (err) {
    cleanup();
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (didTimeout()) {
        return {
          ok: false,
          errorCode: 'COMPILE_TIMEOUT',
          message: 'Compiler request timed out waiting for a server response.',
          durationMs: Date.now() - startedAt,
          diagnostics: [],
          stdout: '',
          stderr: '',
        };
      }
      throw err;
    }
    return {
      ok: false,
      errorCode: 'COMPILER_UNREACHABLE',
      message: buildUnreachableMessage(base),
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }

  cleanup();

  let data: CompileSketchResult;
  try {
    data = (await res.json()) as CompileSketchResult;
  } catch {
    return {
      ok: false,
      errorCode: 'COMPILER_UNREACHABLE',
      message: `Compiler service returned invalid response (HTTP ${res.status}).`,
      durationMs: Date.now() - startedAt,
      diagnostics: [],
      stdout: '',
      stderr: '',
    };
  }

  // Validate compiled Intel HEX using the unified IntelHexLoader pipeline
  if (data.ok && data.hex) {
    try {
      parseIntelHex(data.hex);
    } catch (err) {
      return {
        ok: false,
        errorCode: 'INVALID_HEX_OUTPUT',
        message:
          err instanceof Error
            ? `Compiled HEX failed validation: ${err.message}`
            : 'Compiled HEX failed Intel HEX validation.',
        durationMs: data.durationMs ?? Date.now() - startedAt,
        diagnostics: data.diagnostics ?? [],
        stdout: data.stdout ?? '',
        stderr: data.stderr ?? '',
      };
    }
  }

  return data;
}
