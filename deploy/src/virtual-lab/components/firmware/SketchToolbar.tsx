import type { ChangeEvent, RefObject } from 'react';
import {
  ArrowCounterClockwise,
  Code,
  FilePlus,
  FloppyDisk,
  FolderOpen,
  MagicWand,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import {
  validateSketchFileCandidate,
  type SketchValidationError,
} from '../../simulation/avr/SketchTypes';

interface SketchToolbarProps {
  fileInputRef: RefObject<HTMLInputElement | null>;
  fileName: string;
  isDirty: boolean;
  validationError: SketchValidationError | null;
  onRequestNew: () => void;
  onRequestOpenFile: (fileName: string, code: string) => void;
  onSave: () => void;
  onSaveAs: () => void;
  onRequestResetTemplate: () => void;
  onFormatCode: () => void;
  onValidationError: (err: SketchValidationError) => void;
  onClearError: () => void;
}

export function SketchToolbar({
  fileInputRef,
  fileName,
  isDirty,
  validationError,
  onRequestNew,
  onRequestOpenFile,
  onSave,
  onSaveAs,
  onRequestResetTemplate,
  onFormatCode,
  onValidationError,
  onClearError,
}: SketchToolbarProps) {
  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset file input immediately so selecting the same .ino file repeatedly works
    e.target.value = '';
    if (!file) return;

    const check = validateSketchFileCandidate({ name: file.name, size: file.size });
    if (!check.valid) {
      onValidationError(check.error);
      return;
    }

    try {
      const text = await file.text();
      onRequestOpenFile(file.name, text);
    } catch (err) {
      onValidationError({
        code: 'SKETCH_READ_FAILED',
        message: err instanceof Error ? err.message : `Failed to open "${file.name}".`,
      });
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept=".ino,.pde,.cpp,.c,.h,text/plain"
        data-sketch-file-input="true"
        aria-label="Open Arduino sketch file"
        className="sr-only"
        onChange={(e) => void handleFileChange(e)}
      />

      {/* Filename & Unsaved Status Row */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-[rgba(186,230,253,0.12)] bg-[rgba(7,17,31,0.68)] px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <Code size={14} className="shrink-0 text-[var(--accent-interactive)]" aria-hidden="true" />
          <span
            data-sketch-filename="true"
            title={fileName}
            className="truncate text-xs font-semibold text-[var(--text-main)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {fileName}
          </span>
        </div>

        <span
          data-sketch-dirty-indicator={isDirty ? 'unsaved' : 'saved'}
          className={[
            'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium',
            isDirty
              ? 'border-amber-400/45 bg-amber-950/45 text-amber-200'
              : 'border-[rgba(148,163,184,0.22)] bg-[rgba(15,23,42,0.6)] text-[var(--text-secondary)]',
          ].join(' ')}
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          {isDirty ? '● Unsaved' : 'Saved'}
        </span>
      </div>

      {/* Action Buttons Row */}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          data-sketch-new="true"
          onClick={onRequestNew}
          title="New blank sketch"
          className="inline-flex items-center gap-1 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1 text-[11px] font-medium text-[var(--text-main)] transition-colors hover:border-[rgba(56,189,248,0.4)] hover:bg-[rgba(16,36,61,0.75)]"
        >
          <FilePlus size={13} aria-hidden="true" />
          <span>New</span>
        </button>

        <button
          type="button"
          data-sketch-open="true"
          onClick={() => fileInputRef.current?.click()}
          title="Open .ino or C/C++ file"
          className="inline-flex items-center gap-1 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1 text-[11px] font-medium text-[var(--text-main)] transition-colors hover:border-[rgba(56,189,248,0.4)] hover:bg-[rgba(16,36,61,0.75)]"
        >
          <FolderOpen size={13} aria-hidden="true" />
          <span>Open</span>
        </button>

        <button
          type="button"
          data-sketch-save="true"
          onClick={onSave}
          title="Save sketch draft / connected .ino file"
          className="inline-flex items-center gap-1 rounded-md border border-[rgba(56,189,248,0.3)] bg-[rgba(16,36,61,0.68)] px-2 py-1 text-[11px] font-medium text-[var(--accent-light)] transition-colors hover:border-[#38BDF8] hover:bg-[rgba(56,189,248,0.16)]"
        >
          <FloppyDisk size={13} aria-hidden="true" />
          <span>Save</span>
        </button>

        <button
          type="button"
          data-sketch-save-as="true"
          onClick={onSaveAs}
          title="Save As .ino file download"
          className="inline-flex items-center gap-1 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[rgba(56,189,248,0.4)] hover:text-[var(--text-main)]"
        >
          <span>Save As</span>
        </button>

        <button
          type="button"
          data-sketch-format="true"
          onClick={onFormatCode}
          title="Auto-indent C/C++ code"
          className="inline-flex items-center gap-1 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[rgba(56,189,248,0.4)] hover:text-[var(--text-main)]"
        >
          <MagicWand size={13} aria-hidden="true" />
          <span>Format</span>
        </button>

        <button
          type="button"
          data-sketch-reset="true"
          onClick={onRequestResetTemplate}
          title="Reset editor to starter Blink template"
          className="inline-flex items-center gap-1 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-amber-400/40 hover:text-amber-200"
        >
          <ArrowCounterClockwise size={13} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {validationError && (
        <div
          role="alert"
          data-sketch-error="true"
          className="flex items-start justify-between gap-2 rounded-lg border border-red-500/45 bg-red-950/45 px-2.5 py-1.5 text-[11px] text-red-100"
        >
          <div className="flex items-start gap-1.5">
            <WarningOctagon size={14} weight="fill" className="mt-0.5 shrink-0 text-red-400" aria-hidden="true" />
            <span>{validationError.message}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss sketch file error"
            onClick={onClearError}
            className="rounded p-0.5 text-red-300 hover:text-red-100"
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
