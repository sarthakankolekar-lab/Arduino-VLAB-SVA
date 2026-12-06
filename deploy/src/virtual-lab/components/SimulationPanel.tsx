import { useState } from 'react';
import {
  CaretRight,
  Cpu,
  Flame,
  Info,
  Pulse,
  SlidersHorizontal,
  Thermometer,
  Warning,
  WarningOctagon,
  X,
} from '@phosphor-icons/react';
import type { PlacedComponent } from '../types';
import {
  DEFAULT_DHT11_SETTINGS,
  DEFAULT_FLAME_SETTINGS,
  DEFAULT_ULTRASONIC_SETTINGS,
} from '../simulation/ComponentModels';
import type {
  ArduinoPinMode,
  ComponentRuntimeState,
  SimulationState,
} from '../simulation/SimulationTypes';

type SimTabId = 'pins' | 'sensors' | 'parts' | 'checks';

interface SimulationPanelProps {
  simState: SimulationState;
  components: PlacedComponent[];
  onSetPinMode: (pinId: string, mode: ArduinoPinMode) => void;
  onTogglePinDigital: (pinId: string) => void;
  onSetPinPwm: (pinId: string, value: number) => void;
  onSetPinAnalog: (pinId: string, value: number) => void;
  onSetButtonPressed: (componentId: string, pressed: boolean) => void;
  onSetUltrasonic: (
    componentId: string,
    patch: { distanceCm?: number; minCm?: number; maxCm?: number },
  ) => void;
  onSetFlame: (
    componentId: string,
    patch: { flameDetected?: boolean; analogLevel?: number },
  ) => void;
  onSetDht11: (
    componentId: string,
    patch: { temperatureC?: number; humidityPct?: number },
  ) => void;
}

export function SimulationPanel({
  simState,
  components,
  onSetPinMode,
  onTogglePinDigital,
  onSetPinPwm,
  onSetPinAnalog,
  onSetButtonPressed,
  onSetUltrasonic,
  onSetFlame,
  onSetDht11,
}: SimulationPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SimTabId>('pins');

  const errorCount = simState.diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = simState.diagnostics.filter((d) => d.severity === 'warning').length;

  const pinEntries = Object.values(simState.pins);
  const digitalPins = pinEntries.filter((p) => !p.supportsAnalog);
  const analogPins = pinEntries.filter((p) => p.supportsAnalog);
  const isAvrMode = simState.backendKind === 'avr';

  const interactiveParts = components.filter(
    (c) =>
      c.typeId === 'push-button' ||
      c.typeId === 'ultrasonic' ||
      c.typeId === 'flame-sensor' ||
      c.typeId === 'temp-sensor',
  );

  const runtimeList: ComponentRuntimeState[] = Object.values(simState.componentStates);

  if (!isOpen) {
    return (
      <div
        className="absolute left-3 top-3 z-20"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-sim-panel-toggle="true"
          onClick={() => setIsOpen(true)}
          className="lab-hud-glass flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-main)] shadow-lg transition-colors hover:border-[rgba(56,189,248,0.45)] hover:bg-[rgba(16,36,61,0.92)] sm:gap-2 sm:px-3 sm:py-1.5 sm:text-xs"
        >
          <Pulse size={15} className="text-[var(--accent-interactive)]" aria-hidden="true" />
          <span>Sim Monitor</span>
          <span
            className="hidden sm:inline rounded-full bg-[rgba(56,189,248,0.16)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-light)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {runtimeList.length} Parts
          </span>
          {errorCount > 0 && (
            <span
              className="rounded-full bg-red-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-red-300"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {errorCount} Err
            </span>
          )}
          {errorCount === 0 && warnCount > 0 && (
            <span
              className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {warnCount} Warn
            </span>
          )}
          <CaretRight size={12} className="text-[var(--text-secondary)]" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Behavioral simulation monitor"
      data-sim-panel="true"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="lab-hud-glass absolute left-3 top-3 z-20 flex max-h-[calc(100%-5rem)] w-[308px] sm:w-[348px] flex-col overflow-hidden rounded-xl shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[rgba(186,230,253,0.12)] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Cpu size={16} className="text-[var(--accent-interactive)]" aria-hidden="true" />
          <h2
            className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            Simulation Monitor
          </h2>
        </div>
        <button
          type="button"
          aria-label="Collapse simulation monitor"
          onClick={() => setIsOpen(false)}
          className="rounded-md p-1 text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)]"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Simulation monitor sections"
        className="grid grid-cols-4 gap-1 border-b border-[rgba(186,230,253,0.1)] bg-[rgba(7,17,31,0.55)] p-1.5"
      >
        {(
          [
            { id: 'pins', label: 'Pins' },
            { id: 'sensors', label: `Sensors (${interactiveParts.length})` },
            { id: 'parts', label: `Parts (${runtimeList.length})` },
            {
              id: 'checks',
              label:
                errorCount + warnCount > 0
                  ? `Checks (${errorCount + warnCount})`
                  : 'Checks',
            },
          ] as Array<{ id: SimTabId; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              data-sim-tab={tab.id}
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={[
                'rounded-md px-1.5 py-1 text-[11px] font-medium transition-colors truncate',
                active
                  ? 'bg-[rgba(56,189,248,0.18)] text-[var(--accent-light)] border border-[rgba(56,189,248,0.38)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] border border-transparent',
              ].join(' ')}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="lab-tray-scroll flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {simState.backendNote && (
          <div
            className="rounded-lg border border-[rgba(56,189,248,0.22)] bg-[rgba(16,36,61,0.45)] px-2.5 py-1.5 text-[11px] text-[var(--accent-light)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {simState.backendNote}
          </div>
        )}

        {/* TAB 1: PIN MONITOR */}
        {activeTab === 'pins' && (
          <div className="space-y-3">
            <div>
              <div
                className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                Digital &amp; PWM Pins (D0–D13)
              </div>
              <div className="space-y-1.5">
                {digitalPins.map((pin) => {
                  const isHigh = pin.digitalValue === 1;
                  return (
                    <div
                      key={pin.pinId}
                      data-pin-row={pin.pinId}
                      className="rounded-lg border border-[rgba(186,230,253,0.1)] bg-[rgba(7,17,31,0.58)] px-2 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isHigh
                                ? 'bg-[#38BDF8] shadow-[0_0_7px_#38BDF8]'
                                : 'bg-slate-600'
                            }`}
                          />
                          <span
                            className="w-7 font-semibold text-[var(--text-main)]"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            {pin.label}
                          </span>
                          <select
                            aria-label={`${pin.label} mode`}
                            disabled={isAvrMode}
                            title={isAvrMode ? 'Controlled by AVR firmware' : 'Set pin mode'}
                            value={pin.mode}
                            onChange={(e) =>
                              onSetPinMode(pin.pinId, e.target.value as ArduinoPinMode)
                            }
                            className="rounded border border-[rgba(186,230,253,0.18)] bg-[#07111F] px-1 py-0.5 text-[10px] text-[var(--text-secondary)] disabled:opacity-65"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            <option value="OUTPUT">OUTPUT</option>
                            <option value="INPUT">INPUT</option>
                            <option value="INPUT_PULLUP">PULLUP</option>
                            {pin.supportsPwm && <option value="PWM">PWM</option>}
                          </select>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className="text-[10px] text-[var(--text-secondary)]"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            {pin.voltage.toFixed(1)}V
                          </span>
                          {pin.mode === 'OUTPUT' && !isAvrMode ? (
                            <button
                              type="button"
                              data-pin-toggle={pin.pinId}
                              onClick={() => onTogglePinDigital(pin.pinId)}
                              className={[
                                'min-w-[44px] rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                                isHigh
                                  ? 'bg-[#2563EB] text-white'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
                              ].join(' ')}
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {isHigh ? 'HIGH' : 'LOW'}
                            </button>
                          ) : (
                            <span
                              className={[
                                'min-w-[44px] rounded px-1.5 py-0.5 text-center text-[10px] font-semibold',
                                isHigh
                                  ? 'bg-[rgba(56,189,248,0.2)] text-[var(--accent-light)]'
                                  : 'bg-slate-800/80 text-slate-400',
                              ].join(' ')}
                              style={{ fontFamily: 'var(--font-mono)' }}
                            >
                              {isHigh ? 'HIGH' : 'LOW'}
                            </span>
                          )}
                        </div>
                      </div>

                      {pin.mode === 'PWM' && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <span
                            className="text-[10px] text-[var(--text-secondary)]"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            PWM
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={255}
                            aria-label={`${pin.label} PWM value`}
                            value={pin.pwmValue}
                            onChange={(e) =>
                              onSetPinPwm(pin.pinId, Number(e.target.value))
                            }
                            className="h-1 flex-1 accent-[#38BDF8]"
                          />
                          <span
                            className="w-8 text-right text-[10px] text-[var(--accent-light)]"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            {pin.pwmValue}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div
                className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                Analog Pins (A0–A5 · 0–1023)
              </div>
              <div className="space-y-1.5">
                {analogPins.map((pin) => (
                  <div
                    key={pin.pinId}
                    data-pin-row={pin.pinId}
                    className="rounded-lg border border-[rgba(186,230,253,0.1)] bg-[rgba(7,17,31,0.58)] px-2 py-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-semibold text-[var(--text-main)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {pin.label}
                      </span>
                      <select
                        aria-label={`${pin.label} mode`}
                        value={pin.mode}
                        onChange={(e) =>
                          onSetPinMode(pin.pinId, e.target.value as ArduinoPinMode)
                        }
                        className="rounded border border-[rgba(186,230,253,0.18)] bg-[#07111F] px-1 py-0.5 text-[10px] text-[var(--text-secondary)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        <option value="INPUT">ANALOG IN</option>
                        <option value="OUTPUT">DIGITAL OUT</option>
                      </select>
                      <span
                        className="text-[10px] font-semibold text-[var(--accent-light)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {pin.analogValue}
                      </span>
                    </div>
                    {pin.mode === 'INPUT' && (
                      <input
                        type="range"
                        min={0}
                        max={1023}
                        aria-label={`${pin.label} analog reading`}
                        value={pin.analogValue}
                        onChange={(e) =>
                          onSetPinAnalog(pin.pinId, Number(e.target.value))
                        }
                        className="mt-1 h-1 w-full accent-[#38BDF8]"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SENSOR & ACTUATOR CONTROLS */}
        {activeTab === 'sensors' && (
          <div className="space-y-2.5">
            {interactiveParts.length === 0 ? (
              <p className="rounded-lg border border-[rgba(186,230,253,0.1)] bg-[rgba(7,17,31,0.5)] px-3 py-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                Place a Push Button, HC-SR04 Ultrasonic Sensor, KY-026 Flame Sensor, or DHT11 to
                adjust live behavioral inputs.
              </p>
            ) : (
              interactiveParts.map((comp) => {
                const rt = simState.componentStates[comp.id];

                if (comp.typeId === 'push-button') {
                  const pressed = Boolean(simState.inputs.pressedButtons[comp.id]);
                  return (
                    <div
                      key={comp.id}
                      className="rounded-lg border border-[rgba(186,230,253,0.14)] bg-[rgba(7,17,31,0.58)] p-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--text-main)]">
                          {rt?.name ?? 'Push Button'}
                        </span>
                        <button
                          type="button"
                          data-sim-button-control={comp.id}
                          onPointerDown={() => onSetButtonPressed(comp.id, true)}
                          onPointerUp={() => onSetButtonPressed(comp.id, false)}
                          onPointerLeave={() => {
                            if (pressed) onSetButtonPressed(comp.id, false);
                          }}
                          onClick={() => {
                            // Supports keyboard Enter/Space click accessibility & quick test click
                            if (!pressed) onSetButtonPressed(comp.id, true);
                          }}
                          className={[
                            'rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors',
                            pressed
                              ? 'border-[#38BDF8] bg-[#2563EB] text-white'
                              : 'border-[rgba(56,189,248,0.3)] bg-[rgba(16,36,61,0.6)] text-[var(--accent-light)] hover:bg-[rgba(56,189,248,0.16)]',
                          ].join(' ')}
                        >
                          {pressed ? 'Pressed (Hold)' : 'Hold to Press'}
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                        {rt?.statusText ?? 'Momentary switch'}
                      </p>
                    </div>
                  );
                }

                if (comp.typeId === 'ultrasonic') {
                  const s =
                    simState.inputs.ultrasonicById[comp.id] ??
                    DEFAULT_ULTRASONIC_SETTINGS;
                  return (
                    <div
                      key={comp.id}
                      className="space-y-2 rounded-lg border border-[rgba(186,230,253,0.14)] bg-[rgba(7,17,31,0.58)] p-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
                          <SlidersHorizontal size={13} className="text-[#38BDF8]" />
                          {rt?.name ?? 'HC-SR04 Ultrasonic'}
                        </span>
                        <span
                          className="font-semibold text-[var(--accent-light)]"
                          style={{ fontFamily: 'var(--font-mono)' }}
                        >
                          {s.distanceCm} cm
                        </span>
                      </div>
                      <input
                        type="range"
                        data-sim-ultrasonic-slider={comp.id}
                        min={s.minCm}
                        max={s.maxCm}
                        aria-label="Ultrasonic distance in centimeters"
                        value={s.distanceCm}
                        onChange={(e) =>
                          onSetUltrasonic(comp.id, {
                            distanceCm: Number(e.target.value),
                          })
                        }
                        className="h-1.5 w-full accent-[#38BDF8]"
                      />
                      <div
                        className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-secondary)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        <label className="flex items-center gap-1">
                          Min:
                          <input
                            type="number"
                            min={2}
                            max={100}
                            value={s.minCm}
                            onChange={(e) =>
                              onSetUltrasonic(comp.id, { minCm: Number(e.target.value) })
                            }
                            className="w-12 rounded border border-[rgba(186,230,253,0.2)] bg-[#07111F] px-1 text-center text-[var(--text-main)]"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          Max:
                          <input
                            type="number"
                            min={20}
                            max={500}
                            value={s.maxCm}
                            onChange={(e) =>
                              onSetUltrasonic(comp.id, { maxCm: Number(e.target.value) })
                            }
                            className="w-14 rounded border border-[rgba(186,230,253,0.2)] bg-[#07111F] px-1 text-center text-[var(--text-main)]"
                          />
                        </label>
                      </div>
                    </div>
                  );
                }

                if (comp.typeId === 'flame-sensor') {
                  const f = simState.inputs.flameById[comp.id] ?? DEFAULT_FLAME_SETTINGS;
                  return (
                    <div
                      key={comp.id}
                      className="space-y-2 rounded-lg border border-[rgba(186,230,253,0.14)] bg-[rgba(7,17,31,0.58)] p-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
                          <Flame size={13} className="text-amber-400" />
                          {rt?.name ?? 'Flame KY-026'}
                        </span>
                        <button
                          type="button"
                          data-sim-flame-toggle={comp.id}
                          onClick={() =>
                            onSetFlame(comp.id, { flameDetected: !f.flameDetected })
                          }
                          className={[
                            'rounded px-2 py-0.5 text-[11px] font-semibold transition-colors',
                            f.flameDetected
                              ? 'bg-orange-600 text-white'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
                          ].join(' ')}
                        >
                          {f.flameDetected ? 'Flame Active' : 'No Flame'}
                        </button>
                      </div>
                      <p
                        className="text-[10px] text-[var(--text-secondary)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {rt?.statusText}
                      </p>
                    </div>
                  );
                }

                // DHT11
                const d = simState.inputs.dht11ById[comp.id] ?? DEFAULT_DHT11_SETTINGS;
                return (
                  <div
                    key={comp.id}
                    className="space-y-2 rounded-lg border border-[rgba(186,230,253,0.14)] bg-[rgba(7,17,31,0.58)] p-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
                        <Thermometer size={13} className="text-[#38BDF8]" />
                        {rt?.name ?? 'DHT11 Sensor'}
                      </span>
                      <span
                        className="text-[11px] text-[var(--accent-light)]"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {d.temperatureC}°C · {d.humidityPct}%
                      </span>
                    </div>
                    <label className="block text-[10px] text-[var(--text-secondary)]">
                      Temperature ({d.temperatureC}°C)
                      <input
                        type="range"
                        data-sim-dht-temp={comp.id}
                        min={0}
                        max={50}
                        value={d.temperatureC}
                        onChange={(e) =>
                          onSetDht11(comp.id, { temperatureC: Number(e.target.value) })
                        }
                        className="mt-0.5 h-1 w-full accent-[#38BDF8]"
                      />
                    </label>
                    <label className="block text-[10px] text-[var(--text-secondary)]">
                      Humidity ({d.humidityPct}%)
                      <input
                        type="range"
                        data-sim-dht-humidity={comp.id}
                        min={20}
                        max={90}
                        value={d.humidityPct}
                        onChange={(e) =>
                          onSetDht11(comp.id, { humidityPct: Number(e.target.value) })
                        }
                        className="mt-0.5 h-1 w-full accent-[#38BDF8]"
                      />
                    </label>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 3: COMPONENT STATUS */}
        {activeTab === 'parts' && (
          <div className="space-y-2">
            {runtimeList.length === 0 ? (
              <p className="rounded-lg border border-[rgba(186,230,253,0.1)] bg-[rgba(7,17,31,0.5)] px-3 py-3 text-[11px] text-[var(--text-secondary)]">
                No output or passive parts placed on the workbench yet.
              </p>
            ) : (
              runtimeList.map((st) => (
                <div
                  key={st.componentId}
                  data-sim-part-card={st.type}
                  className="rounded-lg border border-[rgba(186,230,253,0.12)] bg-[rgba(7,17,31,0.58)] p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-main)]">{st.name}</span>
                    <span
                      className="text-[10px] text-[var(--accent-light)]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {st.statusText}
                    </span>
                  </div>
                  {st.type === 'led' && (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-[#38BDF8] transition-all"
                        style={{ width: `${Math.round(st.brightness * 100)}%` }}
                      />
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: DIAGNOSTICS */}
        {activeTab === 'checks' && (
          <div className="space-y-2">
            {simState.diagnostics.length === 0 ? (
              <p className="rounded-lg border border-[rgba(56,189,248,0.2)] bg-[rgba(16,36,61,0.35)] px-3 py-3 text-[11px] text-[var(--accent-light)]">
                No electrical or simulation warnings detected.
              </p>
            ) : (
              simState.diagnostics.map((d) => {
                const isErr = d.severity === 'error';
                const isWarn = d.severity === 'warning';
                return (
                  <div
                    key={d.id}
                    data-sim-diagnostic={d.code}
                    className={[
                      'rounded-lg border px-2.5 py-2',
                      isErr
                        ? 'border-red-500/45 bg-red-950/45 text-red-100'
                        : isWarn
                          ? 'border-amber-500/35 bg-amber-950/35 text-amber-100'
                          : 'border-[rgba(56,189,248,0.25)] bg-[rgba(16,36,61,0.45)] text-[var(--accent-light)]',
                    ].join(' ')}
                  >
                    <div className="flex items-start gap-2">
                      {isErr ? (
                        <WarningOctagon size={14} weight="fill" className="mt-0.5 shrink-0 text-red-400" />
                      ) : isWarn ? (
                        <Warning size={14} weight="fill" className="mt-0.5 shrink-0 text-amber-400" />
                      ) : (
                        <Info size={14} className="mt-0.5 shrink-0 text-[#38BDF8]" />
                      )}
                      <div>
                        <p className="font-semibold">{d.title}</p>
                        <p className="mt-0.5 text-[11px] opacity-85">{d.message}</p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
