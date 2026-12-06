import { useState } from 'react';
import {
  ArrowCounterClockwise,
  Cpu,
  Flask,
  Pause,
  Play,
  SkipForward,
  SpeakerHigh,
  SpeakerSlash,
  WarningOctagon,
} from '@phosphor-icons/react';
import { PRESET_LIST } from '../simulation/SimulationState';
import type {
  SimulationPresetDefinition,
  SimulationPresetId,
  SimulationStatus,
} from '../simulation/SimulationTypes';

interface SimulationToolbarProps {
  status: SimulationStatus;
  backendKind: 'behavioral' | 'avr';
  elapsedMs: number;
  activePresetId: SimulationPresetId | null;
  presetBannerText: string | null;
  audioMuted: boolean;
  hasBenchCircuit: boolean;
  hasUnsavedUserCircuit: boolean;
  activeFirmwareName: string | null;
  activeSketchName: string;
  isSimulationUnlocked: boolean;
  isVerificationStale: boolean;
  isFirmwareDrawerOpen: boolean;
  onToggleFirmwareDrawer: () => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStep: () => void;
  onReset: () => void;
  onToggleMute: () => void;
  onLoadPreset: (preset: SimulationPresetDefinition) => void;
}

const STATUS_BADGE: Record<
  SimulationStatus,
  { label: string; dot: string; pill: string }
> = {
  stopped: {
    label: 'Stopped',
    dot: 'bg-slate-400',
    pill: 'border-[rgba(148,163,184,0.28)] bg-[rgba(15,23,42,0.72)] text-slate-300',
  },
  running: {
    label: 'Running',
    dot: 'bg-[#38BDF8] animate-pulse shadow-[0_0_8px_#38BDF8]',
    pill: 'border-[rgba(56,189,248,0.45)] bg-[rgba(14,116,144,0.25)] text-[#BAE6FD]',
  },
  paused: {
    label: 'Paused',
    dot: 'bg-amber-400',
    pill: 'border-amber-400/40 bg-amber-950/35 text-amber-200',
  },
  error: {
    label: 'Error',
    dot: 'bg-red-500 shadow-[0_0_8px_#EF4444]',
    pill: 'border-red-500/50 bg-red-950/45 text-red-200',
  },
};

export function SimulationToolbar({
  status,
  backendKind,
  elapsedMs,
  activePresetId,
  presetBannerText,
  audioMuted,
  hasBenchCircuit,
  hasUnsavedUserCircuit,
  activeFirmwareName,
  activeSketchName,
  isSimulationUnlocked,
  isVerificationStale,
  isFirmwareDrawerOpen,
  onToggleFirmwareDrawer,
  onStart,
  onPause,
  onResume,
  onStep,
  onReset,
  onToggleMute,
  onLoadPreset,
}: SimulationToolbarProps) {
  const [pendingPreset, setPendingPreset] =
    useState<SimulationPresetDefinition | null>(null);

  const badge = STATUS_BADGE[status];
  const isAvrMode = backendKind === 'avr';
  const hasLoadedFirmware = activeFirmwareName !== null;

  const handlePresetClick = (preset: SimulationPresetDefinition) => {
    if ((hasUnsavedUserCircuit && hasBenchCircuit) || hasLoadedFirmware || isAvrMode) {
      setPendingPreset(preset);
      return;
    }
    setPendingPreset(null);
    onLoadPreset(preset);
  };

  return (
    <div
      aria-label="Simulation controls and demonstration presets"
      className="lab-toolbar-glass relative z-25 shrink-0 select-none border-b border-[rgba(186,230,253,0.1)]"
    >
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 px-3 py-1.5 sm:px-5">
        {/* Left: Playback Controls & Status */}
        <div className="flex flex-wrap items-center gap-1.5">
          {status === 'stopped' ? (
            <button
              type="button"
              data-sim-start="true"
              disabled={!hasBenchCircuit || !isSimulationUnlocked}
              onClick={onStart}
              title={
                !hasBenchCircuit
                  ? 'Place components or load a starter template first'
                  : !isSimulationUnlocked
                    ? isVerificationStale
                      ? 'Circuit or sketch changed — click Verify & Compile to unlock simulation'
                      : 'Open Code & Verify and click Verify & Compile to unlock simulation'
                    : 'Start AVR Firmware Execution (ATmega328P @ 16 MHz)'
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play size={13} weight="fill" aria-hidden="true" />
              <span>{isSimulationUnlocked ? 'Run AVR' : 'Start (Locked)'}</span>
            </button>
          ) : status === 'running' ? (
            <button
              type="button"
              data-sim-pause="true"
              onClick={onPause}
              title="Pause Simulation (unlocks layout editing)"
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-400/45 bg-amber-500/20 px-2.5 py-1 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/30"
            >
              <Pause size={13} weight="fill" aria-hidden="true" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              data-sim-resume="true"
              disabled={status === 'error'}
              onClick={onResume}
              title={
                status === 'error'
                  ? isAvrMode
                    ? 'Fix circuit fault or reset AVR MCU before resuming'
                    : 'Fix short circuit before resuming'
                  : isAvrMode
                    ? 'Resume AVR Firmware Execution'
                    : 'Resume Simulation'
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play size={13} weight="fill" aria-hidden="true" />
              <span>Resume</span>
            </button>
          )}

          <button
            type="button"
            data-sim-step="true"
            disabled={!hasBenchCircuit || !isSimulationUnlocked || status === 'running' || status === 'error'}
            onClick={onStep}
            title={
              !isSimulationUnlocked
                ? 'Verify & Compile your circuit and sketch first'
                : 'Advance AVR CPU by 1 ms (16,000 cycles @ 16 MHz)'
            }
            className="inline-flex items-center gap-1 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1 text-xs font-medium text-[var(--text-main)] transition-colors hover:border-[rgba(56,189,248,0.4)] hover:bg-[rgba(16,36,61,0.75)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <SkipForward size={13} aria-hidden="true" />
            <span>Step</span>
          </button>

          <button
            type="button"
            data-sim-reset="true"
            disabled={status === 'stopped' && elapsedMs === 0}
            onClick={onReset}
            title="Stop & Reset pin states and counters"
            className="inline-flex items-center gap-1 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-main)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowCounterClockwise size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>

          {/* Status Indicator */}
          <div
            data-sim-status={status}
            className={`ml-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.pill}`}
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            <span className={`h-2 w-2 rounded-full ${badge.dot}`} aria-hidden="true" />
            <span>{badge.label}</span>
            {elapsedMs > 0 && (
              <span className="opacity-75">· {(elapsedMs / 1000).toFixed(1)}s</span>
            )}
          </div>

          <button
            type="button"
            data-sim-mute="true"
            onClick={onToggleMute}
            aria-pressed={!audioMuted}
            title={
              audioMuted
                ? 'Unmute Buzzer Audio (muted by default)'
                : 'Mute Buzzer Audio'
            }
            className={[
              'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
              audioMuted
                ? 'border-[rgba(186,230,253,0.12)] text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                : 'border-[rgba(56,189,248,0.4)] bg-[rgba(56,189,248,0.14)] text-[var(--accent-light)]',
            ].join(' ')}
          >
            {audioMuted ? (
              <SpeakerSlash size={13} aria-hidden="true" />
            ) : (
              <SpeakerHigh size={13} aria-hidden="true" />
            )}
            <span className="hidden xl:inline">{audioMuted ? 'Muted' : 'Sound ON'}</span>
          </button>

          {/* Compact Code & Verify Drawer Trigger Pill */}
          <button
            type="button"
            data-firmware-drawer-toggle="true"
            aria-expanded={isFirmwareDrawerOpen}
            onClick={onToggleFirmwareDrawer}
            title={
              isSimulationUnlocked && hasLoadedFirmware
                ? `Verified & loaded (${activeSketchName})`
                : 'Open Arduino Code & Verify drawer to write code, verify wiring, and compile'
            }
            className={[
              'ml-0.5 inline-flex max-w-[215px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
              isFirmwareDrawerOpen
                ? 'border-[#38BDF8] bg-[rgba(56,189,248,0.18)] text-[var(--accent-light)] shadow-[0_0_12px_rgba(56,189,248,0.2)]'
                : isSimulationUnlocked && hasLoadedFirmware
                  ? 'border-[rgba(56,189,248,0.38)] bg-[rgba(16,36,61,0.72)] text-[var(--text-main)] hover:border-[#38BDF8]'
                  : 'border-[rgba(186,230,253,0.16)] bg-[rgba(15,23,42,0.65)] text-[var(--text-secondary)] hover:border-[rgba(56,189,248,0.35)] hover:text-[var(--text-main)]',
            ].join(' ')}
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                isSimulationUnlocked && hasLoadedFirmware
                  ? status === 'error'
                    ? 'bg-red-400'
                    : status === 'running'
                      ? 'bg-emerald-400 animate-pulse'
                      : 'bg-emerald-400'
                  : isVerificationStale
                    ? 'bg-amber-400'
                    : 'bg-slate-500'
              }`}
              aria-hidden="true"
            />
            <Cpu size={13} className="shrink-0 text-[var(--accent-interactive)]" aria-hidden="true" />
            <span className="truncate">
              {isSimulationUnlocked && hasLoadedFirmware
                ? `Ready · ${activeSketchName}`
                : isVerificationStale
                  ? `Needs Verify · ${activeSketchName}`
                  : `Code & Verify`}
            </span>
          </button>
        </div>

        {/* Right: Editable Starter Templates (circuit + .ino sketch) */}
        <div className="lab-tray-scroll flex max-w-full items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <span
            className="hidden md:inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            <Flask size={12} className="text-[var(--accent-interactive)]" aria-hidden="true" />
            Templates:
          </span>
          {PRESET_LIST.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-sim-preset={preset.id}
                onClick={() => handlePresetClick(preset)}
                title={`${preset.name} — ${preset.description}`}
                className={[
                  'rounded-md border px-2 py-1 text-[11px] font-medium transition-colors',
                  active
                    ? 'border-[rgba(56,189,248,0.5)] bg-[rgba(56,189,248,0.16)] text-[var(--accent-light)]'
                    : 'border-[rgba(186,230,253,0.12)] bg-[rgba(16,36,61,0.35)] text-[var(--text-secondary)] hover:border-[rgba(56,189,248,0.35)] hover:text-[var(--text-main)]',
                ].join(' ')}
              >
                {preset.shortName}
              </button>
            );
          })}
        </div>
      </div>

      {/* Explicit Behavioral Demo Disclaimer OR Safe Preset Replace Confirmation */}
      {pendingPreset && (
        <div
          data-preset-confirm="true"
          className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-400/30 bg-amber-950/40 px-4 py-1.5 text-xs text-amber-100"
        >
          <span className="flex items-center gap-1.5">
            <WarningOctagon size={14} className="shrink-0 text-amber-300" aria-hidden="true" />
            Load starter template <strong>{pendingPreset.name}</strong>?{' '}
            This loads its circuit and editable Arduino sketch (requires Verify &amp; Compile before running).
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-confirm-load-preset="true"
              onClick={() => {
                onLoadPreset(pendingPreset);
                setPendingPreset(null);
              }}
              className="rounded bg-[var(--accent-primary)] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Load Template
            </button>
            <button
              type="button"
              onClick={() => setPendingPreset(null)}
              className="rounded border border-amber-300/30 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-900/40"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {!pendingPreset && activePresetId && presetBannerText && (
        <div
          data-preset-banner="true"
          className="flex items-center justify-between gap-2 border-t border-[rgba(56,189,248,0.16)] bg-[rgba(10,24,42,0.85)] px-4 py-1 text-[11px] text-[var(--accent-light)]"
        >
          <span>{presetBannerText}</span>
          <span
            className="hidden sm:inline rounded border border-[rgba(56,189,248,0.28)] px-1.5 py-0.2 text-[10px] opacity-85"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {isSimulationUnlocked ? 'ATmega328P @ 16 MHz' : 'Template · Verify & Compile to Run'}
          </span>
        </div>
      )}
    </div>
  );
}
