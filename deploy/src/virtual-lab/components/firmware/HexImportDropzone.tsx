import { useState, type ChangeEvent, type DragEvent, type RefObject } from 'react';
import { UploadSimple, WarningOctagon, X } from '@phosphor-icons/react';
import {
  validateHexFileCandidate,
  type FirmwareErrorInfo,
} from '../../simulation/avr/FirmwareTypes';

interface HexImportDropzoneProps {
  inputRef: RefObject<HTMLInputElement | null>;
  isLoading: boolean;
  hasActiveFirmware: boolean;
  error: FirmwareErrorInfo | null;
  onImportHex: (hexText: string, fileName: string) => void | Promise<void>;
  onValidationError: (error: FirmwareErrorInfo) => void;
  onClearError: () => void;
}

export function HexImportDropzone({
  inputRef,
  isLoading,
  hasActiveFirmware,
  error,
  onImportHex,
  onValidationError,
  onClearError,
}: HexImportDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  const processFile = async (file: File | undefined) => {
    if (!file) return;
    const check = validateHexFileCandidate({ name: file.name, size: file.size });
    if (!check.valid) {
      onValidationError(check.error);
      return;
    }

    try {
      const text = await file.text();
      await onImportHex(text, file.name);
    } catch (err) {
      onValidationError({
        code: 'READ_FAILED',
        message: err instanceof Error ? err.message : `Failed to read "${file.name}".`,
      });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so selecting the identical file again still triggers onChange
    e.target.value = '';
    void processFile(file);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLoading) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isLoading) return;
    const file = e.dataTransfer.files?.[0];
    void processFile(file);
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef}
        type="file"
        accept=".hex,.ihex"
        data-firmware-file-input="true"
        className="sr-only"
        aria-label="Import Intel HEX firmware file"
        onChange={handleFileChange}
      />

      <div
        data-firmware-dropzone="true"
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={[
          'rounded-xl border border-dashed p-4 text-center transition-colors',
          isDragging
            ? 'border-[#38BDF8] bg-[rgba(56,189,248,0.12)]'
            : 'border-[rgba(186,230,253,0.22)] bg-[rgba(7,17,31,0.5)] hover:border-[rgba(56,189,248,0.45)]',
        ].join(' ')}
      >
        <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-lg border border-[rgba(56,189,248,0.25)] bg-[rgba(16,36,61,0.72)] text-[var(--accent-interactive)]">
          <UploadSimple size={18} aria-hidden="true" />
        </div>
        <p className="text-xs font-medium text-[var(--text-main)]">
          {isLoading
            ? 'Loading firmware into ATmega328P…'
            : hasActiveFirmware
              ? 'Drop a new .hex file to replace firmware'
              : 'Drop a compiled .hex file here'}
        </p>
        <p
          className="mt-1 text-[10px] text-[var(--text-secondary)]"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          Intel HEX (.hex / .ihex) · max 256 KB
        </p>
        <button
          type="button"
          data-firmware-browse-dropzone="true"
          disabled={isLoading}
          onClick={() => inputRef.current?.click()}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-[rgba(56,189,248,0.38)] bg-[rgba(16,36,61,0.75)] px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-light)] transition-colors hover:border-[#38BDF8] hover:bg-[rgba(56,189,248,0.16)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <UploadSimple size={13} aria-hidden="true" />
          <span>{hasActiveFirmware ? 'Choose Replacement .hex' : 'Browse .hex File'}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          data-firmware-error="true"
          className="rounded-lg border border-red-500/45 bg-red-950/45 px-3 py-2 text-[11px] text-red-100"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <WarningOctagon size={15} weight="fill" className="mt-0.5 shrink-0 text-red-400" aria-hidden="true" />
              <div className="space-y-0.5">
                <div
                  className="text-[10px] font-semibold uppercase tracking-wider text-red-300"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {error.code}
                  {error.lineNumber !== undefined ? ` · Line ${error.lineNumber}` : ''}
                </div>
                <p className="leading-snug text-red-100/95">{error.message}</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Dismiss firmware error"
              onClick={onClearError}
              className="rounded p-0.5 text-red-300/80 hover:bg-red-900/40 hover:text-red-100"
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
