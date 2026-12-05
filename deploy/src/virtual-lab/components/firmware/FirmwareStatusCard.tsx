import { Cpu, FileCode, HardDrives } from '@phosphor-icons/react';
import type { SimulationStatus } from '../../simulation/SimulationTypes';
import { ATMEGA328P_FLASH_BYTES } from '../../simulation/avr/IntelHexLoader';
import type { LoadedFirmwareMeta } from '../../simulation/avr/FirmwareTypes';

interface FirmwareStatusCardProps {
  activeFirmware: LoadedFirmwareMeta | null;
  simStatus: SimulationStatus;
  avrCycles: number;
  elapsedMs: number;
}

const AVR_STATUS_STYLE: Record<
  SimulationStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  stopped: {
    label: 'Ready',
    badgeClass: 'border-[rgba(56,189,248,0.35)] bg-[rgba(56,189,248,0.12)] text-[var(--accent-light)]',
    dotClass: 'bg-[#38BDF8]',
  },
  running: {
    label: 'Running',
    badgeClass: 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200',
    dotClass: 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34D399]',
  },
  paused: {
    label: 'Paused',
    badgeClass: 'border-amber-400/40 bg-amber-950/35 text-amber-200',
    dotClass: 'bg-amber-400',
  },
  error: {
    label: 'Fault',
    badgeClass: 'border-red-500/45 bg-red-950/45 text-red-200',
    dotClass: 'bg-red-500 shadow-[0_0_8px_#EF4444]',
  },
};

export function FirmwareStatusCard({
  activeFirmware,
  simStatus,
  avrCycles,
  elapsedMs,
}: FirmwareStatusCardProps) {
  if (!activeFirmware) {
    return (
      <div
        data-firmware-empty="true"
        className="rounded-xl border border-[rgba(186,230,253,0.12)] bg-[rgba(7,17,31,0.62)] p-3"
      >
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 rounded-lg border border-[rgba(148,163,184,0.22)] bg-[rgba(15,23,42,0.72)] p-1.5 text-[var(--text-secondary)]">
            <Cpu size={15} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[var(--text-main)]">
                No AVR firmware loaded
              </p>
              <span
                className="rounded-full border border-[rgba(148,163,184,0.25)] bg-[rgba(15,23,42,0.65)] px-2 py-0.5 text-[10px] font-medium text-slate-300"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                Behavioral
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
              Import an Intel HEX file below to run ATmega328P firmware without altering your circuit.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const avrStatus = AVR_STATUS_STYLE[simStatus];
  const flashPct = Math.min(
    100,
    Math.max(1, Math.round((activeFirmware.byteLength / ATMEGA328P_FLASH_BYTES) * 100)),
  );
  const highestHex = `0x${activeFirmware.highestAddress
    .toString(16)
    .toUpperCase()
    .padStart(4, '0')}`;

  return (
    <div
      data-firmware-loaded-card="true"
      className="space-y-2.5 rounded-xl border border-[rgba(56,189,248,0.28)] bg-[rgba(7,17,31,0.7)] p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <FileCode size={15} className="shrink-0 text-[var(--accent-interactive)]" aria-hidden="true" />
            <p
              data-firmware-name="true"
              title={activeFirmware.name}
              className="truncate text-xs font-semibold text-[var(--text-main)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {activeFirmware.name}
            </p>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span
              data-firmware-source="true"
              className="rounded border border-[rgba(56,189,248,0.28)] bg-[rgba(16,36,61,0.65)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-light)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {activeFirmware.source === 'compiled-sketch' ? 'Compiled Sketch' : 'Imported HEX'}
            </span>
            <span
              data-firmware-avr-status={simStatus}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${avrStatus.badgeClass}`}
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${avrStatus.dotClass}`} aria-hidden="true" />
              <span>{avrStatus.label}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div
          className="flex items-center justify-between text-[11px]"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
            <HardDrives size={12} className="text-[var(--accent-interactive)]" aria-hidden="true" />
            Flash Usage
          </span>
          <span data-firmware-flash-bytes="true" className="font-semibold text-[var(--text-main)]">
            {activeFirmware.byteLength.toLocaleString()} / {ATMEGA328P_FLASH_BYTES.toLocaleString()} B ({flashPct}%)
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[rgba(148,163,184,0.16)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#38BDF8] transition-all duration-300"
            style={{ width: `${flashPct}%` }}
          />
        </div>
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px] text-[var(--text-secondary)]"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          <span>{activeFirmware.recordCount} HEX records</span>
          <span>Top Addr: {highestHex}</span>
          <span>
            {avrCycles.toLocaleString()} cycles ({elapsedMs.toFixed(1)} ms)
          </span>
        </div>
      </div>
    </div>
  );
}
