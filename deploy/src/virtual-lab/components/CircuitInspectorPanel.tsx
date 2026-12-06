import { useState } from 'react';
import {
  CaretDown,
  CaretRight,
  Circuitry,
  Info,
  Warning,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import type { CircuitAnalysis, ElectricalNet, NetClassification } from '../connectivity';

interface CircuitInspectorPanelProps {
  analysis: CircuitAnalysis;
  activeNetId: string | null;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onHighlightNet: (netId: string | null) => void;
  onSelectWireFromNet: (wireId: string) => void;
}

const NET_BADGE_COLORS: Record<NetClassification, string> = {
  short: 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.85)]',
  'power-5v': 'bg-red-400',
  'power-3v3': 'bg-amber-400',
  'power-vin': 'bg-orange-400',
  ground: 'bg-slate-400',
  signal: 'bg-[#38BDF8]',
  breadboard: 'bg-[#BAE6FD]',
};

export function CircuitInspectorPanel({
  analysis,
  activeNetId,
  isOpen: controlledOpen,
  onOpenChange,
  onHighlightNet,
  onSelectWireFromNet,
}: CircuitInspectorPanelProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isOpen = controlledOpen ?? uncontrolledOpen;
  const setIsOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setUncontrolledOpen(next);
    }
  };
  const [showUnconnected, setShowUnconnected] = useState(false);

  const errorCount = analysis.diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = analysis.diagnostics.filter((d) => d.severity === 'warning').length;

  const handleNetClick = (net: ElectricalNet) => {
    if (activeNetId === net.id) {
      onHighlightNet(null);
      return;
    }
    onHighlightNet(net.id);
    if (net.wireIds.length === 1) {
      onSelectWireFromNet(net.wireIds[0]);
    }
  };

  if (!isOpen) {
    return (
      <div
        className="absolute right-3 top-3 z-20"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-inspector-toggle="true"
          onClick={() => setIsOpen(true)}
          className="lab-hud-glass flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-main)] shadow-lg transition-colors hover:border-[rgba(56,189,248,0.45)] hover:bg-[rgba(16,36,61,0.92)] sm:gap-2 sm:px-3 sm:py-1.5 sm:text-xs"
        >
          <Circuitry size={15} className="text-[var(--accent-interactive)]" aria-hidden="true" />
          <span>Inspector</span>
          <span
            className="hidden sm:inline rounded bg-[rgba(56,189,248,0.14)] px-1.5 py-0.5 text-[10px] text-[var(--accent-light)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {analysis.nets.length} {analysis.nets.length === 1 ? 'Net' : 'Nets'}
          </span>
          {errorCount > 0 && (
            <span
              data-inspector-error-badge="true"
              className="flex items-center gap-1 rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-red-300"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              <WarningOctagon size={12} weight="fill" aria-hidden="true" />
              {errorCount}
            </span>
          )}
          {errorCount === 0 && warningCount > 0 && (
            <span
              className="flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              <Warning size={12} weight="fill" aria-hidden="true" />
              {warningCount}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Circuit inspection panel"
      data-inspector-panel="true"
      onPointerDown={(e) => e.stopPropagation()}
      className="lab-hud-glass absolute right-3 top-3 z-20 flex max-h-[calc(100%-5rem)] w-[290px] sm:w-[324px] flex-col overflow-hidden rounded-xl shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[rgba(186,230,253,0.12)] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Circuitry size={16} className="text-[var(--accent-interactive)]" aria-hidden="true" />
          <h2
            className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Circuit Inspector
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="text-[10px] text-[var(--text-secondary)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {analysis.nets.length} {analysis.nets.length === 1 ? 'net' : 'nets'}
          </span>
          <button
            type="button"
            data-inspector-close="true"
            aria-label="Collapse circuit inspector"
            onClick={() => {
              onHighlightNet(null);
              setIsOpen(false);
            }}
            className="rounded-md p-1 text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)]"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {/* Validation Diagnostics */}
        {analysis.diagnostics.length > 0 && (
          <div className="space-y-1.5" data-inspector-diagnostics="true">
            <div
              className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              Checks ({analysis.diagnostics.length})
            </div>
            {analysis.diagnostics.map((diag) => {
              const isErr = diag.severity === 'error';
              const isWarn = diag.severity === 'warning';
              return (
                <div
                  key={diag.id}
                  data-diagnostic-code={diag.code}
                  onMouseEnter={() => diag.netId && onHighlightNet(diag.netId)}
                  onMouseLeave={() => diag.netId && onHighlightNet(null)}
                  className={[
                    'rounded-lg border px-2.5 py-2 transition-colors',
                    isErr
                      ? 'border-red-500/45 bg-red-950/45 text-red-100'
                      : isWarn
                        ? 'border-amber-500/35 bg-amber-950/30 text-amber-100'
                        : 'border-[rgba(56,189,248,0.25)] bg-[rgba(16,36,61,0.45)] text-[var(--accent-light)]',
                  ].join(' ')}
                >
                  <div className="flex items-start gap-2">
                    {isErr ? (
                      <WarningOctagon
                        size={14}
                        weight="fill"
                        className="mt-0.5 shrink-0 text-red-400"
                        aria-hidden="true"
                      />
                    ) : isWarn ? (
                      <Warning
                        size={14}
                        weight="fill"
                        className="mt-0.5 shrink-0 text-amber-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Info
                        size={14}
                        className="mt-0.5 shrink-0 text-[var(--accent-interactive)]"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold leading-snug">{diag.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed opacity-85">
                        {diag.message}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Connected Electrical Nets */}
        <div className="space-y-1.5">
          <div
            className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            Electrical Nets ({analysis.nets.length})
          </div>

          {analysis.nets.length === 0 ? (
            <p className="rounded-lg border border-[rgba(186,230,253,0.1)] bg-[rgba(7,17,31,0.5)] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              No active connections yet. Connect pins with jumper wires or snap parts into a breadboard.
            </p>
          ) : (
            <div className="space-y-2">
              {analysis.nets.map((net) => {
                const isActive = activeNetId === net.id;
                return (
                  <button
                    key={net.id}
                    type="button"
                    data-net-id={net.id}
                    onMouseEnter={() => onHighlightNet(net.id)}
                    onMouseLeave={() => onHighlightNet(null)}
                    onClick={() => handleNetClick(net)}
                    className={[
                      'w-full rounded-lg border p-2.5 text-left transition-colors',
                      net.classification === 'short'
                        ? 'border-red-500/45 bg-red-950/30 hover:bg-red-950/50'
                        : isActive
                          ? 'border-[rgba(56,189,248,0.65)] bg-[rgba(56,189,248,0.12)]'
                          : 'border-[rgba(186,230,253,0.1)] bg-[rgba(7,17,31,0.55)] hover:border-[rgba(56,189,248,0.35)]',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${NET_BADGE_COLORS[net.classification]}`}
                        />
                        <span className="truncate font-semibold text-[var(--text-main)]">
                          {net.name}
                        </span>
                      </div>
                      <span
                        className="shrink-0 text-[10px] text-[var(--text-secondary)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {net.wireIds.length}w
                      </span>
                    </div>

                    {/* Arduino Pins */}
                    {net.arduinoPins.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {net.arduinoPins.map((pinLabel, i) => (
                          <span
                            key={i}
                            className="rounded border border-[rgba(56,189,248,0.3)] bg-[rgba(37,99,235,0.18)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--accent-light)]"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            UNO:{pinLabel}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Breadboard Rows & Rails */}
                    {net.breadboardNodes.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {net.breadboardNodes.map((bbNode) => (
                          <span
                            key={`${bbNode.breadboardId}-${bbNode.busGroup}`}
                            className="rounded border border-[rgba(186,230,253,0.16)] bg-[rgba(16,36,61,0.65)] px-1.5 py-0.5 text-[10px] text-[var(--text-main)]"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            {bbNode.label}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Participating Non-Arduino Components */}
                    {net.participatingComponents.some((c) => c.typeId !== 'arduino-uno') && (
                      <div className="mt-1.5 space-y-0.5 border-t border-[rgba(186,230,253,0.08)] pt-1.5 text-[11px] text-[var(--text-secondary)]">
                        {net.participatingComponents
                          .filter((c) => c.typeId !== 'arduino-uno')
                          .map((c) => (
                            <div key={c.componentId} className="truncate">
                              <span className="text-[var(--text-main)]">{c.name}</span>
                              <span> · {c.pinLabels.join(', ')}</span>
                            </div>
                          ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Unconnected Component Pins */}
        {analysis.unconnected.length > 0 && (
          <div className="border-t border-[rgba(186,230,253,0.1)] pt-2">
            <button
              type="button"
              onClick={() => setShowUnconnected((v) => !v)}
              className="flex w-full items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-main)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              <span>Unconnected Pins ({analysis.unconnected.length})</span>
              {showUnconnected ? (
                <CaretDown size={12} aria-hidden="true" />
              ) : (
                <CaretRight size={12} aria-hidden="true" />
              )}
            </button>

            {showUnconnected && (
              <div className="mt-2 space-y-1.5">
                {analysis.unconnected.map((u) => (
                  <div
                    key={u.componentId}
                    className="rounded-md border border-[rgba(186,230,253,0.08)] bg-[rgba(7,17,31,0.4)] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="font-medium text-[var(--text-main)]">{u.name}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                      {u.pins.map((p) => p.label).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
