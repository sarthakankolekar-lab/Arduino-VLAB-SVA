import { Warning } from '@phosphor-icons/react';
import type { SketchPendingAction } from '../../simulation/avr/SketchTypes';

interface SketchUnsavedPromptProps {
  pendingAction: SketchPendingAction;
  currentFileName: string;
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
  onCancel: () => void;
}

export function SketchUnsavedPrompt({
  pendingAction,
  currentFileName,
  onSaveAndContinue,
  onDiscardAndContinue,
  onCancel,
}: SketchUnsavedPromptProps) {
  if (!pendingAction) return null;

  const actionLabel =
    pendingAction.kind === 'new'
      ? 'create a new blank sketch'
      : pendingAction.kind === 'reset'
        ? 'reset to the starter template'
        : `open "${pendingAction.fileName}"`;

  return (
    <div
      role="alertdialog"
      aria-label="Unsaved sketch changes confirmation"
      data-sketch-unsaved-prompt="true"
      className="space-y-2 rounded-lg border border-amber-400/40 bg-amber-950/45 p-2.5 text-[11px] text-amber-100"
    >
      <div className="flex items-start gap-2">
        <Warning size={15} weight="fill" className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
        <p className="leading-snug">
          <strong>{currentFileName}</strong> has unsaved edits. Save before you {actionLabel}?
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          data-sketch-confirm-cancel="true"
          onClick={onCancel}
          className="rounded border border-amber-300/30 px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-900/40"
        >
          Cancel
        </button>
        <button
          type="button"
          data-sketch-confirm-discard="true"
          onClick={onDiscardAndContinue}
          className="rounded border border-red-400/35 bg-red-950/40 px-2 py-1 text-[10px] font-semibold text-red-200 hover:bg-red-900/50"
        >
          Discard Changes
        </button>
        <button
          type="button"
          data-sketch-confirm-save="true"
          onClick={onSaveAndContinue}
          className="rounded bg-[var(--accent-primary)] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#1D4ED8]"
        >
          Save &amp; Continue
        </button>
      </div>
    </div>
  );
}
