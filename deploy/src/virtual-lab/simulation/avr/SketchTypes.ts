export const MAX_SKETCH_FILE_BYTES = 256 * 1024; // 256 KB guard for .ino / C++ sketch files
export const SKETCH_DRAFT_STORAGE_KEY = 'arduino-vlab-sketch-draft-v1';

export type FirmwareDrawerTab = 'editor' | 'hex';

export type SketchSourceOrigin = 'starter' | 'opened-file' | 'restored-draft';

export interface EditorDiagnostic {
  /** Optional source filename */
  file?: string;
  /** 1-indexed source line (mapped from arduino-cli compiler errors) */
  line: number;
  /** Optional 1-indexed column */
  column?: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
}

export interface CompilerHealthStatus {
  ok: boolean;
  cliAvailable: boolean;
  cliVersion: string | null;
  avrCoreInstalled: boolean;
  avrCoreVersion: string | null;
  targetFqbn: string;
  errorCode?: string;
  setupHint?: string;
}

export interface CompileSketchResult {
  ok: boolean;
  fqbn?: string;
  durationMs: number;
  hex?: string;
  hexFileName?: string;
  programBytes?: number;
  maxProgramBytes?: number;
  errorCode?: string;
  message?: string;
  diagnostics: EditorDiagnostic[];
  stdout: string;
  stderr: string;
}

export interface CompiledFirmwareArtifact {
  sketchName: string;
  hexFileName: string;
  hex: string;
  byteLength: number;
  highestAddress: number;
  recordCount: number;
  programBytes?: number;
  maxProgramBytes: number;
  durationMs: number;
  compiledAtIso: string;
}

export interface SketchDocument {
  id: string;
  fileName: string;
  code: string;
  lastSavedCode: string;
  language: 'arduino-cpp';
  sourceOrigin: SketchSourceOrigin;
  updatedAtIso: string;
}

export interface SketchDraftSnapshot {
  fileName: string;
  code: string;
  lastSavedCode: string;
  sourceOrigin: SketchSourceOrigin;
  updatedAtIso: string;
}

export interface SketchValidationError {
  code: string;
  message: string;
}

export type SketchPendingAction =
  | { kind: 'new' }
  | { kind: 'reset' }
  | { kind: 'open'; fileName: string; code: string }
  | null;

const VALID_SKETCH_EXTENSIONS = ['.ino', '.pde', '.cpp', '.c', '.h'];

export function sanitizeSketchFileName(rawName: string): string {
  const base = rawName.split(/[/\\]/).pop() ?? '';
  const cleaned = base
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/^\.+/, '')
    .replace(/\.+$/, '')
    .trim();

  if (!cleaned) return 'Sketch.ino';

  const hasKnownExt = VALID_SKETCH_EXTENSIONS.some((ext) =>
    cleaned.toLowerCase().endsWith(ext),
  );
  return hasKnownExt ? cleaned : `${cleaned}.ino`;
}

export function validateSketchFileCandidate(file: {
  name: string;
  size: number;
}): { valid: true } | { valid: false; error: SketchValidationError } {
  const lower = file.name.trim().toLowerCase();
  const hasValidExt = VALID_SKETCH_EXTENSIONS.some((ext) => lower.endsWith(ext));

  if (!hasValidExt) {
    return {
      valid: false,
      error: {
        code: 'INVALID_SKETCH_TYPE',
        message: `Unsupported file "${file.name}". Open an Arduino or C/C++ source file (.ino, .pde, .cpp, .c, .h).`,
      },
    };
  }

  if (file.size > MAX_SKETCH_FILE_BYTES) {
    return {
      valid: false,
      error: {
        code: 'SKETCH_TOO_LARGE',
        message: `File "${file.name}" (${Math.round(file.size / 1024)} KB) exceeds the 256 KB sketch limit.`,
      },
    };
  }

  return { valid: true };
}

export function loadSketchDraftFromStorage(): SketchDraftSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(SKETCH_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SketchDraftSnapshot>;
    if (
      typeof parsed.code !== 'string' ||
      typeof parsed.fileName !== 'string' ||
      typeof parsed.lastSavedCode !== 'string'
    ) {
      return null;
    }
    return {
      fileName: sanitizeSketchFileName(parsed.fileName),
      code: parsed.code,
      lastSavedCode: parsed.lastSavedCode,
      sourceOrigin:
        parsed.sourceOrigin === 'opened-file' ? 'opened-file' : 'restored-draft',
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string'
          ? parsed.updatedAtIso
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveSketchDraftToStorage(snapshot: SketchDraftSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SKETCH_DRAFT_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / privacy-mode errors cleanly
  }
}

export function clearSketchDraftFromStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(SKETCH_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors cleanly
  }
}
