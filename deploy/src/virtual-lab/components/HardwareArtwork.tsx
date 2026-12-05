import { useId } from 'react';
import {
  BB_COL_START,
  BB_RAIL_ROWS,
  BB_STRIP_ROWS,
  COMPONENT_CATALOG,
  GRID_PITCH,
} from '../catalog';
import type { ComponentRuntimeState, LedRuntimeState, BuzzerRuntimeState, ButtonRuntimeState, UltrasonicRuntimeState, FlameRuntimeState, DHT11RuntimeState } from '../simulation/SimulationTypes';
import type { ComponentTypeId, ResistorOhms } from '../types';

interface HardwareArtworkProps {
  typeId: ComponentTypeId;
  variant?: ResistorOhms;
  /** Render lightweight mode inside small toolbar thumbnails if needed */
  isThumbnail?: boolean;
  /** Live behavioral simulation state when running/paused */
  simRuntime?: ComponentRuntimeState;
}

const LED_PALETTES: Record<
  'led-red' | 'led-green' | 'led-blue' | 'led-yellow',
  { rim: string; mid: string; core: string; glow: string }
> = {
  'led-red': {
    rim: '#991B1B',
    mid: '#EF4444',
    core: '#FCA5A5',
    glow: 'rgba(239, 68, 68, 0.32)',
  },
  'led-green': {
    rim: '#166534',
    mid: '#22C55E',
    core: '#BBF7D0',
    glow: 'rgba(34, 197, 94, 0.3)',
  },
  'led-blue': {
    rim: '#1E40AF',
    mid: '#3B82F6',
    core: '#BFDBFE',
    glow: 'rgba(59, 130, 246, 0.34)',
  },
  'led-yellow': {
    rim: '#A16207',
    mid: '#FACC15',
    core: '#FEF08A',
    glow: 'rgba(250, 204, 21, 0.3)',
  },
};

const RESISTOR_BANDS: Record<ResistorOhms, [string, string, string, string]> = {
  '220': ['#DC2626', '#DC2626', '#78350F', '#D4AF37'], // Red Red Brown Gold
  '1k': ['#78350F', '#111827', '#DC2626', '#D4AF37'],  // Brown Black Red Gold
  '10k': ['#78350F', '#111827', '#EA580C', '#D4AF37'], // Brown Black Orange Gold
};

function BreadboardArt({ isThumbnail }: { isThumbnail?: boolean }) {
  const uid = useId();
  const def = COMPONENT_CATALOG.breadboard;
  const hw = def.width / 2;
  const hh = def.height / 2;

  const railCols: number[] = [];
  for (let g = 0; g < 5; g++) {
    for (let s = 0; s < 5; s++) {
      railCols.push(BB_COL_START + (2 + g * 6 + s) * GRID_PITCH);
    }
  }

  const stripCols: number[] = [];
  for (let c = 0; c < 30; c++) {
    stripCols.push(BB_COL_START + c * GRID_PITCH);
  }

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bb-body-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F1EFE8" />
          <stop offset="50%" stopColor="#E4E1D8" />
          <stop offset="100%" stopColor="#D2CEC2" />
        </linearGradient>
        <linearGradient id={`bb-ravine-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#B8B3A6" />
          <stop offset="40%" stopColor="#D4D0C5" />
          <stop offset="100%" stopColor="#DCD9CE" />
        </linearGradient>
      </defs>

      {/* Outer ABS housing with molded 3D bevel */}
      <rect
        x={-hw}
        y={-hh}
        width={def.width}
        height={def.height}
        rx="8"
        fill={`url(#bb-body-${uid})`}
        stroke="#B0ABA0"
        strokeWidth="1.2"
      />
      <rect
        x={-hw + 2}
        y={-hh + 2}
        width={def.width - 4}
        height={def.height - 4}
        rx="6"
        fill="none"
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="1"
      />

      {/* Power rail red/blue silkscreen lines */}
      <line x1={-hw + 14} y1={-104} x2={hw - 14} y2={-104} stroke="#DC2626" strokeWidth="1.4" strokeOpacity="0.85" />
      <line x1={-hw + 14} y1={-76} x2={hw - 14} y2={-76} stroke="#2563EB" strokeWidth="1.4" strokeOpacity="0.85" />
      <line x1={-hw + 14} y1={76} x2={hw - 14} y2={76} stroke="#DC2626" strokeWidth="1.4" strokeOpacity="0.85" />
      <line x1={-hw + 14} y1={104} x2={hw - 14} y2={104} stroke="#2563EB" strokeWidth="1.4" strokeOpacity="0.85" />

      {/* Rail polarity symbols */}
      {!isThumbnail && (
        <g fontFamily="var(--font-mono)" fontSize="8" fontWeight="700">
          <text x={-hw + 8} y={-93} fill="#DC2626">+</text>
          <text x={-hw + 8} y={-81} fill="#2563EB">−</text>
          <text x={-hw + 8} y={87} fill="#DC2626">+</text>
          <text x={-hw + 8} y={99} fill="#2563EB">−</text>
          <text x={hw - 13} y={-93} fill="#DC2626">+</text>
          <text x={hw - 13} y={-81} fill="#2563EB">−</text>
          <text x={hw - 13} y={87} fill="#DC2626">+</text>
          <text x={hw - 13} y={99} fill="#2563EB">−</text>
        </g>
      )}

      {/* Center DIP ravine groove */}
      <rect
        x={-hw + 10}
        y={-6}
        width={def.width - 20}
        height={12}
        rx="2"
        fill={`url(#bb-ravine-${uid})`}
        stroke="rgba(0,0,0,0.12)"
        strokeWidth="0.6"
      />

      {/* Row & column silkscreen labels */}
      {!isThumbnail && (
        <>
          <g fontFamily="var(--font-mono)" fontSize="6.5" fill="#6B675E" textAnchor="middle">
            {BB_STRIP_ROWS.map((r) => (
              <g key={r.row}>
                <text x={-hw + 7} y={r.ly + 2.2}>{r.row}</text>
                <text x={hw - 7} y={r.ly + 2.2}>{r.row}</text>
              </g>
            ))}
          </g>
          <g fontFamily="var(--font-mono)" fontSize="6.5" fill="#6B675E" textAnchor="middle">
            {[1, 5, 10, 15, 20, 25, 30].map((colNum) => {
              const cx = BB_COL_START + (colNum - 1) * GRID_PITCH;
              return (
                <g key={colNum}>
                  <text x={cx} y={-68}>{colNum}</text>
                  <text x={cx} y={73}>{colNum}</text>
                </g>
              );
            })}
          </g>
        </>
      )}

      {/* Power rail sockets */}
      <g>
        {BB_RAIL_ROWS.map((rail) =>
          railCols.map((cx, i) => (
            <g key={`${rail.id}-${i}`} transform={`translate(${cx}, ${rail.ly})`}>
              <rect x="-3.1" y="-3.1" width="6.2" height="6.2" rx="1" fill="#C2BEB3" />
              <rect x="-2.2" y="-2.2" width="4.4" height="4.4" rx="0.6" fill="#171A21" />
              {!isThumbnail && <rect x="-1" y="-1" width="2" height="0.9" fill="#525866" />}
            </g>
          )),
        )}
      </g>

      {/* Main terminal strip sockets (30 cols x 10 rows) */}
      <g>
        {BB_STRIP_ROWS.map((sr) =>
          stripCols.map((cx, i) => (
            <g key={`${sr.row}-${i}`} transform={`translate(${cx}, ${sr.ly})`}>
              <rect x="-3.1" y="-3.1" width="6.2" height="6.2" rx="1" fill="#C2BEB3" />
              <rect x="-2.2" y="-2.2" width="4.4" height="4.4" rx="0.6" fill="#171A21" />
              {!isThumbnail && <rect x="-1" y="-1" width="2" height="0.9" fill="#525866" />}
            </g>
          )),
        )}
      </g>
    </svg>
  );
}

function LedArt({
  typeId,
  simState,
}: {
  typeId: 'led-red' | 'led-green' | 'led-blue' | 'led-yellow';
  simState?: LedRuntimeState;
}) {
  const uid = useId();
  const pal = LED_PALETTES[typeId];
  const def = COMPONENT_CATALOG[typeId];
  const hw = def.width / 2;
  const hh = def.height / 2;
  const isOn = Boolean(simState?.isOn && simState.brightness > 0);
  const brightness = simState?.brightness ?? 0;

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`led-dome-${uid}`} cx="36%" cy="32%" r="68%">
          <stop offset="0%" stopColor={pal.core} stopOpacity="0.98" />
          <stop offset="48%" stopColor={pal.mid} stopOpacity="0.94" />
          <stop offset="100%" stopColor={pal.rim} stopOpacity="0.98" />
        </radialGradient>
        <radialGradient id={`led-halo-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={pal.core} stopOpacity={0.95 * brightness} />
          <stop offset="42%" stopColor={pal.mid} stopOpacity={0.62 * brightness} />
          <stop offset="100%" stopColor={pal.mid} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`led-pin-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="50%" stopColor="#F1F5F9" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
      </defs>

      {/* Active Emission Halo when illuminated */}
      {isOn && (
        <circle
          data-sim-led-glow="true"
          cx="0"
          cy="-4"
          r={16 + brightness * 18}
          fill={`url(#led-halo-${uid})`}
        />
      )}

      {/* Metallic leads down to pins at (-6, 16) and (+6, 16) */}
      <path d="M-4.5,6 L-6,16" stroke={`url(#led-pin-${uid})`} strokeWidth="2.3" strokeLinecap="round" />
      <path d="M4.5,6 L6,16" stroke={`url(#led-pin-${uid})`} strokeWidth="2.3" strokeLinecap="round" />
      <circle cx="-6" cy="16" r="1.8" fill="#E2E8F0" stroke="#475569" strokeWidth="0.6" />
      <circle cx="6" cy="16" r="1.8" fill="#E2E8F0" stroke="#475569" strokeWidth="0.6" />

      {/* Outer epoxy collar rim with flat cathode edge on right */}
      <path
        d="M 11.5,-7 A 13,13 0 1,0 11.5,5 L 11.5,-7 Z"
        transform="translate(0, -4)"
        fill={isOn ? pal.mid : pal.rim}
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="0.8"
      />

      {/* 3D Epoxy Dome */}
      <circle cx="0" cy="-4" r="10.8" fill={`url(#led-dome-${uid})`} />

      {/* Bright Internal Die Core Bloom when ON */}
      {isOn && (
        <circle
          cx="0"
          cy="-4"
          r={5.5 + brightness * 3.5}
          fill="#FFFFFF"
          fillOpacity={0.28 + brightness * 0.52}
        />
      )}

      {/* Internal metallic anvil & cathode flag hint */}
      <rect x="-5.5" y="-6.5" width="4" height="5" rx="0.8" fill="rgba(255,255,255,0.28)" />
      <rect x="1.5" y="-6.5" width="4.5" height="5" rx="0.8" fill="rgba(15,23,42,0.28)" />

      {/* Glossy dome specular crescent */}
      <ellipse
        cx="-3.4"
        cy="-7.5"
        rx="4"
        ry="2.2"
        transform="rotate(-28 -3.4 -7.5)"
        fill="rgba(255,255,255,0.62)"
      />
    </svg>
  );
}

function ResistorArt({ variant = '220' }: { variant?: ResistorOhms }) {
  const uid = useId();
  const def = COMPONENT_CATALOG.resistor;
  const hw = def.width / 2;
  const hh = def.height / 2;
  const bands = RESISTOR_BANDS[variant];

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`res-lead-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="50%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id={`res-body-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F3DFB9" />
          <stop offset="32%" stopColor="#DFBF8B" />
          <stop offset="78%" stopColor="#B89056" />
          <stop offset="100%" stopColor="#856333" />
        </linearGradient>
      </defs>

      {/* Tinned wire leads spanning -24 to +24 */}
      <rect x="-25" y="-1.4" width="50" height="2.8" rx="1.4" fill={`url(#res-lead-${uid})`} />
      <circle cx="-24" cy="0" r="2.1" fill="#E2E8F0" stroke="#475569" strokeWidth="0.6" />
      <circle cx="24" cy="0" r="2.1" fill="#E2E8F0" stroke="#475569" strokeWidth="0.6" />

      {/* Molded dog-bone ceramic body */}
      <path
        d="M -16,-5.8 C -14,-7.4 -11,-7.4 -9,-5.8 L 9,-5.8 C 11,-7.4 14,-7.4 16,-5.8 L 16,5.8 C 14,7.4 11,7.4 9,5.8 L -9,5.8 C -11,7.4 -14,7.4 -16,5.8 Z"
        fill={`url(#res-body-${uid})`}
        stroke="#6B4E26"
        strokeWidth="0.7"
      />

      {/* 4-Band Color Code Stripes */}
      <rect x="-11.5" y="-5.8" width="2.8" height="11.6" fill={bands[0]} />
      <rect x="-6.2" y="-5.6" width="2.6" height="11.2" fill={bands[1]} />
      <rect x="-1" y="-5.6" width="2.6" height="11.2" fill={bands[2]} />
      <rect x="7.5" y="-5.8" width="2.8" height="11.6" fill={bands[3]} />

      {/* Top cylindrical specular glaze */}
      <rect x="-14" y="-4.3" width="28" height="1.5" rx="0.75" fill="rgba(255,255,255,0.34)" />
    </svg>
  );
}

function PushButtonArt({ simState }: { simState?: ButtonRuntimeState }) {
  const uid = useId();
  const def = COMPONENT_CATALOG['push-button'];
  const hw = def.width / 2;
  const hh = def.height / 2;
  const pressed = Boolean(simState?.pressed);

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`btn-steel-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="50%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <radialGradient id={`btn-cap-${uid}`} cx="38%" cy="34%" r="68%">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="55%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#090D16" />
        </radialGradient>
      </defs>

      {/* 4 Gull-wing pins at (±12, ±12) */}
      {[
        [-12, -12],
        [12, -12],
        [-12, 12],
        [12, 12],
      ].map(([px, py], i) => (
        <g key={i}>
          <rect
            x={px < 0 ? px - 2 : px - 3}
            y={py - 2}
            width="5"
            height="4"
            rx="1"
            fill="#CBD5E1"
            stroke="#475569"
            strokeWidth="0.6"
          />
          <circle cx={px} cy={py} r="1.4" fill="#F8FAFC" />
        </g>
      ))}

      {/* Molded black switch housing */}
      <rect x="-15" y="-15" width="30" height="30" rx="3.5" fill="#181C24" stroke="#090C12" strokeWidth="1" />

      {/* Brushed steel retaining plate */}
      <rect x="-13.5" y="-13.5" width="27" height="27" rx="2.5" fill={`url(#btn-steel-${uid})`} />
      <rect x="-12.5" y="-12.5" width="25" height="25" rx="2" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.8" />

      {/* 4 corner rivets */}
      {[
        [-9.5, -9.5],
        [9.5, -9.5],
        [-9.5, 9.5],
        [9.5, 9.5],
      ].map(([rx, ry], i) => (
        <circle key={i} cx={rx} cy={ry} r="1.8" fill="#334155" stroke="#E2E8F0" strokeWidth="0.5" />
      ))}

      {/* Recessed collar & elevated plunger cap */}
      <circle cx="0" cy="0" r="9.2" fill="#0F172A" />
      <g
        data-sim-button-plunger={pressed ? 'pressed' : 'released'}
        style={{
          transform: pressed ? 'scale(0.88)' : 'scale(1)',
          transformOrigin: 'center center',
          transition: 'transform 70ms ease-out',
        }}
      >
        <circle
          cx="0"
          cy="0"
          r="7.8"
          fill={`url(#btn-cap-${uid})`}
          stroke={pressed ? '#38BDF8' : 'rgba(255,255,255,0.14)'}
          strokeWidth={pressed ? '1.3' : '0.7'}
        />
        <circle
          cx="0"
          cy="0"
          r="5.4"
          fill="none"
          stroke={pressed ? 'rgba(56,189,248,0.45)' : 'rgba(255,255,255,0.08)'}
          strokeWidth="0.8"
        />
      </g>
    </svg>
  );
}

function BuzzerArt({ simState }: { simState?: BuzzerRuntimeState }) {
  const uid = useId();
  const def = COMPONENT_CATALOG.buzzer;
  const hw = def.width / 2;
  const hh = def.height / 2;
  const isActive = Boolean(simState?.isActive);

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className={`block overflow-visible ${isActive ? 'lab-buzzer-active' : ''}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`buz-shell-${uid}`} cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#383F4B" />
          <stop offset="55%" stopColor="#1B2028" />
          <stop offset="100%" stopColor="#0C0F14" />
        </radialGradient>
        <radialGradient id={`buz-brass-${uid}`} cx="45%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#B45309" />
        </radialGradient>
      </defs>

      {/* Bottom pins at (-12, 22) and (+12, 22) */}
      <rect x="-13.4" y="14" width="2.8" height="10" rx="1" fill="#CBD5E1" />
      <rect x="10.6" y="14" width="2.8" height="10" rx="1" fill="#CBD5E1" />
      <circle cx="-12" cy="22" r="1.8" fill="#E2E8F0" stroke="#475569" strokeWidth="0.6" />
      <circle cx="12" cy="22" r="1.8" fill="#E2E8F0" stroke="#475569" strokeWidth="0.6" />

      {/* Cylindrical housing */}
      {isActive && (
        <g data-sim-buzzer-waves="true">
          <circle
            cx="0"
            cy="-2"
            r="26"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="1.6"
            className="lab-ring-wave"
          />
          <circle
            cx="0"
            cy="-2"
            r="25"
            fill="none"
            stroke="#BAE6FD"
            strokeWidth="1"
            opacity="0.55"
          />
        </g>
      )}
      <circle cx="0" cy="-2" r="24" fill={`url(#buz-shell-${uid})`} stroke={isActive ? '#38BDF8' : 'rgba(255,255,255,0.14)'} strokeWidth={isActive ? '1.4' : '1'} />
      <circle cx="0" cy="-2" r="20.5" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />

      {/* Acoustic sound aperture revealing brass piezo element */}
      <circle cx="0" cy="-2" r="6.2" fill="#05070A" stroke="rgba(255,255,255,0.12)" strokeWidth="0.8" />
      <circle cx="0" cy="-2" r="4.2" fill={`url(#buz-brass-${uid})`} opacity="0.85" />

      {/* Polarity + silkscreen */}
      <text
        x="-11.5"
        y="-9"
        fill="#E2E8F0"
        fontFamily="var(--font-mono)"
        fontSize="8.5"
        fontWeight="700"
      >
        +
      </text>
    </svg>
  );
}

function UltrasonicArt({ simState }: { simState?: UltrasonicRuntimeState }) {
  const uid = useId();
  const def = COMPONENT_CATALOG.ultrasonic;
  const hw = def.width / 2;
  const hh = def.height / 2;
  const powered = Boolean(simState?.isPowered);

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`us-pcb-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1268AD" />
          <stop offset="50%" stopColor="#0C4F8A" />
          <stop offset="100%" stopColor="#083864" />
        </linearGradient>
        <radialGradient id={`us-can-${uid}`} cx="35%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="55%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#475569" />
        </radialGradient>
        <radialGradient id={`us-mesh-${uid}`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#05080F" />
        </radialGradient>
        <linearGradient id={`us-gold-${uid}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>

      {/* Blue PCB */}
      <rect x={-hw + 4} y={-hh + 4} width={def.width - 8} height={def.height - 18} rx="6" fill={`url(#us-pcb-${uid})`} stroke="#38BDF8" strokeOpacity="0.28" strokeWidth="1" />

      {/* Corner mounting holes */}
      {[
        [-hw + 14, -hh + 14],
        [hw - 14, -hh + 14],
        [-hw + 14, hh - 24],
        [hw - 14, hh - 24],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="4.5" fill="#080B10" stroke="#D4AF37" strokeWidth="1.3" />
      ))}

      {/* 4.000 MHz Metal Crystal Oscillator */}
      <rect x="-14" y="-44" width="28" height="11" rx="5.5" fill="#CBD5E1" stroke="#475569" strokeWidth="0.9" />
      <rect x="-10" y="-42" width="20" height="3" rx="1.5" fill="rgba(255,255,255,0.55)" />

      {/* Left (T) and Right (R) Ultrasonic Transducer Cans */}
      {[-54, 54].map((cx, idx) => (
        <g key={idx} transform={`translate(${cx}, -4)`}>
          {powered && (
            <circle
              cx="0"
              cy="0"
              r="38"
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.45"
              strokeWidth="1.2"
              className="lab-ring-wave"
            />
          )}
          <circle cx="0" cy="0" r="36" fill={`url(#us-can-${uid})`} stroke="#334155" strokeWidth="1.2" />
          <circle cx="0" cy="0" r="32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
          <circle cx="0" cy="0" r="27" fill={`url(#us-mesh-${uid})`} stroke="#64748B" strokeWidth="1.2" />
          {/* Acoustic mesh concentric rings & center cone */}
          <circle cx="0" cy="0" r="20" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="0.8" strokeDasharray="2 2" />
          <circle cx="0" cy="0" r="12" fill="none" stroke="rgba(148,163,184,0.24)" strokeWidth="0.8" />
          <circle cx="0" cy="0" r="5" fill="#1E293B" stroke="#475569" strokeWidth="0.8" />
        </g>
      ))}

      {/* Silkscreen labels */}
      <g fill="#E2E8F0" fontFamily="var(--font-mono)" fontWeight="600" textAnchor="middle">
        <text x="-94" y="28" fontSize="8">T</text>
        <text x="94" y="28" fontSize="8">R</text>
        <text x="0" y="21" fontSize="8.5" letterSpacing="0.06em">HC-SR04</text>
      </g>

      {/* Bottom 4-Pin Header Shroud & Gold Pins at x = -18, -6, 6, 18, y = 48 */}
      <rect x="-25" y="34" width="50" height="8" rx="1.5" fill="#111827" stroke="#334155" strokeWidth="0.8" />
      {[-18, -6, 6, 18].map((px, i) => (
        <rect key={i} x={px - 1.5} y="41" width="3" height="10" rx="0.8" fill={`url(#us-gold-${uid})`} />
      ))}

      <g fill="#E2E8F0" fontFamily="var(--font-mono)" fontSize="4.8" textAnchor="start">
        <text x="-18" y="32" transform="rotate(-90 -18 32)">VCC</text>
        <text x="-6" y="32" transform="rotate(-90 -6 32)">TRIG</text>
        <text x="6" y="32" transform="rotate(-90 6 32)">ECHO</text>
        <text x="18" y="32" transform="rotate(-90 18 32)">GND</text>
      </g>
    </svg>
  );
}

function FlameSensorArt({ simState }: { simState?: FlameRuntimeState }) {
  const uid = useId();
  const def = COMPONENT_CATALOG['flame-sensor'];
  const hw = def.width / 2;
  const hh = def.height / 2;
  const flameOn = Boolean(simState?.flameDetected);

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`fl-pcb-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#12325A" />
          <stop offset="100%" stopColor="#091A32" />
        </linearGradient>
        <radialGradient id={`fl-ir-${uid}`} cx="32%" cy="35%" r="68%">
          <stop offset="0%" stopColor="#475569" />
          <stop offset="45%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#030508" />
        </radialGradient>
        <linearGradient id={`fl-gold-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>

      {/* PCB Body */}
      <rect x={-hw + 24} y={-hh + 4} width={def.width - 36} height={def.height - 8} rx="5" fill={`url(#fl-pcb-${uid})`} stroke="rgba(56,189,248,0.28)" strokeWidth="1" />

      {/* Mounting Hole */}
      <circle cx="14" cy="0" r="5.5" fill="#080B10" stroke="#D4AF37" strokeWidth="1.5" />

      {/* Black IR Receiver Photodiode protruding left */}
      <line x1="-60" y1="-5" x2="-48" y2="-5" stroke="#CBD5E1" strokeWidth="2.2" />
      <line x1="-60" y1="5" x2="-48" y2="5" stroke="#CBD5E1" strokeWidth="2.2" />
      <rect x="-80" y="-11" width="22" height="22" rx="11" fill={`url(#fl-ir-${uid})`} stroke={flameOn ? '#F97316' : 'rgba(255,255,255,0.16)'} strokeWidth={flameOn ? '1.6' : '0.9'} />
      {flameOn && (
        <circle cx="-69" cy="0" r="14" fill="rgba(249,115,22,0.28)" />
      )}
      <ellipse cx="-73" cy="-5" rx="4.5" ry="2.2" transform="rotate(-25 -73 -5)" fill="rgba(255,255,255,0.42)" />

      {/* Blue Trimmer Potentiometer */}
      <rect x="-26" y="-26" width="24" height="24" rx="2" fill="#0284C7" stroke="#0369A1" strokeWidth="1" />
      <circle cx="-18" cy="-18" r="4.2" fill="#FACC15" stroke="#854D0E" strokeWidth="0.7" />
      <line x1="-20.5" y1="-18" x2="-15.5" y2="-18" stroke="#713F12" strokeWidth="1.1" />

      {/* LM393 Comparator IC */}
      <rect x="-22" y="8" width="18" height="16" rx="1.5" fill="#111827" stroke="#334155" strokeWidth="0.8" />
      {[-19, -15, -11, -7].map((px, i) => (
        <g key={i}>
          <rect x={px} y="5.5" width="2" height="3" fill="#CBD5E1" />
          <rect x={px} y="23.5" width="2" height="3" fill="#CBD5E1" />
        </g>
      ))}

      {/* Silkscreen */}
      <text x="16" y="-20" fill="#E2E8F0" fontFamily="var(--font-mono)" fontSize="7" fontWeight="600" textAnchor="middle">
        FLAME
      </text>

      {/* Right-side 4-pin header (AO, GND, VCC, DO at x=76) */}
      <rect x="61" y="-24" width="8" height="48" rx="1.5" fill="#111827" stroke="#334155" strokeWidth="0.8" />
      {[-18, -6, 6, 18].map((py, i) => (
        <rect key={i} x="68" y={py - 1.5} width="10" height="3" rx="0.8" fill={`url(#fl-gold-${uid})`} />
      ))}

      <g fill="#E2E8F0" fontFamily="var(--font-mono)" fontSize="6" textAnchor="end">
        <text x="59" y="-16">AO</text>
        <text x="59" y="-4">GND</text>
        <text x="59" y="8">VCC</text>
        <text x="59" y="20">DO</text>
      </g>
    </svg>
  );
}

function TempSensorArt({ simState }: { simState?: DHT11RuntimeState }) {
  const uid = useId();
  const def = COMPONENT_CATALOG['temp-sensor'];
  const hw = def.width / 2;
  const hh = def.height / 2;
  const powered = Boolean(simState?.isPowered);

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`${-hw} ${-hh} ${def.width} ${def.height}`}
      className="block overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`dht-pcb-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#103866" />
          <stop offset="100%" stopColor="#081E38" />
        </linearGradient>
        <linearGradient id={`dht-cube-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#0369A1" />
        </linearGradient>
        <linearGradient id={`dht-gold-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>

      {/* PCB */}
      <rect x={-hw + 4} y={-hh + 4} width={def.width - 18} height={def.height - 8} rx="5" fill={`url(#dht-pcb-${uid})`} stroke="rgba(56,189,248,0.28)" strokeWidth="1" />

      {/* Mounting hole */}
      <circle cx="14" cy="-18" r="4.8" fill="#080B10" stroke="#D4AF37" strokeWidth="1.4" />

      {/* Iconic Blue DHT11 Lattice Sensor Block */}
      <rect x="-62" y="-25" width="58" height="50" rx="3.5" fill={`url(#dht-cube-${uid})`} stroke="#7DD3FC" strokeOpacity="0.45" strokeWidth="0.9" />
      {/* Perforated dark sensing grill */}
      <rect x="-54" y="-17" width="42" height="34" rx="2" fill="#082F49" />
      {[-47, -38, -29, -20].map((gx) =>
        [-11, -3, 5, 13].map((gy) => (
          <rect key={`${gx}-${gy}`} x={gx} y={gy} width="5" height="4" rx="0.8" fill="#041524" />
        )),
      )}

      {/* SMD resistor + LED */}
      <rect x="6" y="10" width="12" height="6" rx="1" fill="#1E293B" stroke="#94A3B8" strokeWidth="0.6" />
      <rect x="24" y="10" width="8" height="6" rx="1" fill={powered ? '#38BDF8' : '#EF4444'} opacity={powered ? 0.95 : 0.65} />

      <text x="18" y="2" fill="#E2E8F0" fontFamily="var(--font-mono)" fontSize="7" fontWeight="600" textAnchor="middle">
        DHT11
      </text>

      {/* 3-pin right header at x = 62, y = -12, 0, +12 */}
      <rect x="46" y="-18" width="8" height="36" rx="1.5" fill="#111827" stroke="#334155" strokeWidth="0.8" />
      {[-12, 0, 12].map((py, i) => (
        <rect key={i} x="54" y={py - 1.5} width="10" height="3" rx="0.8" fill={`url(#dht-gold-${uid})`} />
      ))}

      <g fill="#E2E8F0" fontFamily="var(--font-mono)" fontSize="5.8" textAnchor="end">
        <text x="44" y="-10">VCC</text>
        <text x="44" y="2">DAT</text>
        <text x="44" y="14">GND</text>
      </g>
    </svg>
  );
}

function MosfetArt({
  simState,
}: {
  simState?: Extract<ComponentRuntimeState, { type: 'mosfet' }>;
}) {
  const def = COMPONENT_CATALOG.mosfet;
  const conducting = Boolean(simState?.isConducting);

  return (
    <svg
      width={def.width}
      height={def.height}
      viewBox={`0 0 ${def.width} ${def.height}`}
      className="pointer-events-none select-none overflow-visible"
    >
      <defs>
        <linearGradient id="mosfet-tab" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="50%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id="mosfet-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#090F1A" />
        </linearGradient>
      </defs>

      {/* Drop shadow */}
      <rect x="11" y="6" width="32" height="47" rx="3" fill="rgba(0,0,0,0.45)" />

      {/* Metallic TO-220 heatsink tab */}
      <rect
        x="11"
        y="4"
        width="32"
        height="17"
        rx="2.5"
        fill="url(#mosfet-tab)"
        stroke="#475569"
        strokeWidth="1"
      />
      {/* Mounting hole */}
      <circle cx="27" cy="11.5" r="4.2" fill="#0B1322" stroke="#64748B" strokeWidth="1" />

      {/* Epoxy TO-220 package body */}
      <rect
        x="9"
        y="19"
        width="36"
        height="31"
        rx="2.5"
        fill="url(#mosfet-body)"
        stroke={conducting ? '#38BDF8' : '#334155'}
        strokeWidth={conducting ? '1.4' : '1'}
      />
      {/* Top chamfer bevel */}
      <line x1="11" y1="21" x2="43" y2="21" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />

      {/* Part marking */}
      <text
        x="27"
        y="31"
        textAnchor="middle"
        fill="#CBD5E1"
        fontSize="6.8"
        fontWeight="700"
        fontFamily="monospace"
      >
        IRLZ44N
      </text>
      <text
        x="27"
        y="39"
        textAnchor="middle"
        fill={conducting ? '#38BDF8' : '#64748B'}
        fontSize="5.8"
        fontWeight="600"
        fontFamily="monospace"
      >
        {conducting ? 'ON · N-CH' : 'N-CH MOS'}
      </text>

      {/* Terminal labels G / D / S */}
      <text x="15" y="47.5" textAnchor="middle" fill="#7DD3FC" fontSize="6.4" fontWeight="700" fontFamily="monospace">
        G
      </text>
      <text x="27" y="47.5" textAnchor="middle" fill="#BAE6FD" fontSize="6.4" fontWeight="700" fontFamily="monospace">
        D
      </text>
      <text x="39" y="47.5" textAnchor="middle" fill="#94A3B8" fontSize="6.4" fontWeight="700" fontFamily="monospace">
        S
      </text>

      {/* Metallic leads (Gate x=15, Drain x=27, Source x=39, terminal y=68) */}
      {[15, 27, 39].map((lx, idx) => (
        <g key={lx}>
          <rect
            x={lx - 1.5}
            y="50"
            width="3"
            height="19"
            rx="1"
            fill={idx === 0 && conducting ? '#38BDF8' : '#CBD5E1'}
            stroke="#475569"
            strokeWidth="0.6"
          />
          <circle
            cx={lx}
            cy="68"
            r="2.4"
            fill={idx === 0 ? '#38BDF8' : '#E2E8F0'}
            stroke="#0F172A"
            strokeWidth="0.8"
          />
        </g>
      ))}
    </svg>
  );
}

export function HardwareArtwork({
  typeId,
  variant,
  isThumbnail,
  simRuntime,
}: HardwareArtworkProps) {
  switch (typeId) {
    case 'arduino-uno': {
      const def = COMPONENT_CATALOG['arduino-uno'];
      return (
        <img
          src="/assets/lab/arduino-uno-r3.png"
          alt="Arduino UNO R3"
          width={def.width}
          height={def.height}
          draggable={false}
          className="pointer-events-none block select-none"
          style={{ width: def.width, height: def.height }}
        />
      );
    }
    case 'breadboard':
      return <BreadboardArt isThumbnail={isThumbnail} />;
    case 'led-red':
    case 'led-green':
    case 'led-blue':
    case 'led-yellow':
      return (
        <LedArt
          typeId={typeId}
          simState={simRuntime?.type === 'led' ? simRuntime : undefined}
        />
      );
    case 'resistor':
      return <ResistorArt variant={variant} />;
    case 'push-button':
      return (
        <PushButtonArt
          simState={simRuntime?.type === 'button' ? simRuntime : undefined}
        />
      );
    case 'mosfet':
      return (
        <MosfetArt
          simState={simRuntime?.type === 'mosfet' ? simRuntime : undefined}
        />
      );
    case 'buzzer':
      return (
        <BuzzerArt
          simState={simRuntime?.type === 'buzzer' ? simRuntime : undefined}
        />
      );
    case 'ultrasonic':
      return (
        <UltrasonicArt
          simState={simRuntime?.type === 'ultrasonic' ? simRuntime : undefined}
        />
      );
    case 'flame-sensor':
      return (
        <FlameSensorArt
          simState={simRuntime?.type === 'flame-sensor' ? simRuntime : undefined}
        />
      );
    case 'temp-sensor':
      return (
        <TempSensorArt
          simState={simRuntime?.type === 'temp-sensor' ? simRuntime : undefined}
        />
      );
  }
}
