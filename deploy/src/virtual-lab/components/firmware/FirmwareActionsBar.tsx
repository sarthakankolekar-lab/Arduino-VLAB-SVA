import { ArrowCounterClockwise, Eject } from '@phosphor-icons/react';

interface FirmwareActionsBarProps {
  hasFirmware: boolean;
  isLoading: boolean;
  onResetMcu: () => void;
  onUnloadFirmware: () => void;
}

export function FirmwareActionsBar({
  hasFirmware,
  isLoading,
  onResetMcu,
  onUnloadFirmware,
}: FirmwareActionsBarProps) {
  return (
    <div className="grid grid-cols-2 gap-2 border-t border-[rgba(186,230,253,0.1)] pt-2.5">
      <button
        type="button"
        data-firmware-reset-btn="true"
        disabled={!hasFirmware || isLoading}
        onClick={onResetMcu}
        title="Restart loaded AVR firmware without deleting circuit or HEX"
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[rgba(186,230,253,0.16)] bg-[rgba(16,36,61,0.55)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-main)] transition-colors hover:border-[rgba(56,189,248,0.4)] hover:bg-[rgba(16,36,61,0.8)] disabled:cursor-not-allowed disabled:opacity-35"
      >
        <ArrowCounterClockwise size={13} aria-hidden="true" />
        <span>Reset MCU</span>
      </button>

      <button
        type="button"
        data-firmware-unload-btn="true"
        disabled={!hasFirmware || isLoading}
        onClick={onUnloadFirmware}
        title="Unload firmware and return to Behavioral simulation mode"
        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 bg-red-950/25 px-2.5 py-1.5 text-[11px] font-medium text-red-200 transition-colors hover:border-red-400/50 hover:bg-red-950/45 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Eject size={13} aria-hidden="true" />
        <span>Unload</span>
      </button>
    </div>
  );
}
