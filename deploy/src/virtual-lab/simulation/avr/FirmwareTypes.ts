export const MAX_HEX_FILE_BYTES = 256 * 1024; // 256 KB upper guard for Intel HEX text files

export type FirmwareSourceKind = 'hex-upload' | 'compiled-sketch';

export interface FirmwareLoadMetadata {
  name: string;
  source: FirmwareSourceKind;
}

export interface LoadedFirmwareMeta {
  id: string;
  name: string;
  source: FirmwareSourceKind;
  byteLength: number;
  highestAddress: number;
  recordCount: number;
  loadedAtIso: string;
}

export interface FirmwareErrorInfo {
  code: string;
  message: string;
  lineNumber?: number;
}

export interface FirmwareUiState {
  isDrawerOpen: boolean;
  isLoading: boolean;
  activeFirmware: LoadedFirmwareMeta | null;
  error: FirmwareErrorInfo | null;
}

const VALID_HEX_EXTENSIONS = ['.hex', '.ihex'];

export function validateHexFileCandidate(file: {
  name: string;
  size: number;
}): { valid: true } | { valid: false; error: FirmwareErrorInfo } {
  const lower = file.name.trim().toLowerCase();
  const hasValidExt = VALID_HEX_EXTENSIONS.some((ext) => lower.endsWith(ext));

  if (!hasValidExt) {
    return {
      valid: false,
      error: {
        code: 'INVALID_FILE_TYPE',
        message: `Unsupported file "${file.name}". Select a compiled Intel HEX (.hex or .ihex) file.`,
      },
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: {
        code: 'EMPTY_INPUT',
        message: `File "${file.name}" is empty (0 bytes).`,
      },
    };
  }

  if (file.size > MAX_HEX_FILE_BYTES) {
    return {
      valid: false,
      error: {
        code: 'FILE_TOO_LARGE',
        message: `File "${file.name}" (${Math.round(file.size / 1024)} KB) exceeds the 256 KB Intel HEX upload limit.`,
      },
    };
  }

  return { valid: true };
}
