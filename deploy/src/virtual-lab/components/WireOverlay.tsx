import { WIRE_COLORS } from '../catalog';
import { buildJumperWirePath, resolveEndpointPin } from '../geometry';
import type { DraftWire, PlacedComponent, Wire, WirePoint, WorldPin } from '../types';

interface HoveredWireInfo {
  wireId: string;
  label: string;
  x: number;
  y: number;
}

interface WireOverlayProps {
  components: PlacedComponent[];
  wires: Wire[];
  selectedWireId: string | null;
  draftWire: DraftWire | null;
  hoveredPin: WorldPin | null;
  hoveredPinIsValidTarget?: boolean;
  isHoveringPin: boolean;
  hoveredWireId: string | null;
  isWiring: boolean;
  highlightedWireIds?: Set<string>;
  shortWireIds?: Set<string>;
  onSelectWire: (wireId: string) => void;
  onHoverWire: (info: HoveredWireInfo | null) => void;
  onBeginWaypointDrag: (wireId: string, index: number, e: React.PointerEvent<SVGCircleElement>) => void;
  onInsertAndDragWaypoint: (
    wireId: string,
    index: number,
    point: WirePoint,
    e: React.PointerEvent<SVGGElement>,
  ) => void;
  onRemoveWaypoint: (wireId: string, index: number) => void;
}

function getShortComponentName(comp: PlacedComponent | undefined): string {
  if (!comp) return '';
  switch (comp.typeId) {
    case 'arduino-uno':
      return 'UNO';
    case 'breadboard':
      return 'BB';
    case 'ultrasonic':
      return 'HC-SR04';
    case 'flame-sensor':
      return 'Flame';
    case 'temp-sensor':
      return 'DHT11';
    case 'buzzer':
      return 'Buzzer';
    case 'push-button':
      return 'Button';
    case 'mosfet':
      return 'MOSFET';
    case 'resistor':
      return `${comp.variant ?? '220'}Ω`;
    default:
      return comp.typeId.replace('led-', '').toUpperCase() + ' LED';
  }
}

export function WireOverlay({
  components,
  wires,
  selectedWireId,
  draftWire,
  hoveredPin,
  hoveredPinIsValidTarget = true,
  isHoveringPin,
  hoveredWireId,
  isWiring,
  highlightedWireIds,
  shortWireIds,
  onSelectWire,
  onHoverWire,
  onBeginWaypointDrag,
  onInsertAndDragWaypoint,
  onRemoveWaypoint,
}: WireOverlayProps) {
  const draftStart = draftWire ? resolveEndpointPin(draftWire.from, components) : null;
  const draftEnd: WirePoint | null = draftWire
    ? hoveredPin
      ? { x: hoveredPin.wx, y: hoveredPin.wy }
      : draftWire.cursorWorld
    : null;

  const draftPoints: WirePoint[] =
    draftWire && draftStart && draftEnd
      ? [{ x: draftStart.wx, y: draftStart.wy }, ...draftWire.waypoints, draftEnd]
      : [];

  return (
    <svg
      width="1"
      height="1"
      viewBox="0 0 1 1"
      className="pointer-events-none absolute left-0 top-0 overflow-visible"
      aria-label="Jumper wires layer"
    >
      {/* Existing Committed Jumper Wires */}
      {wires.map((wire) => {
        const fromPin = resolveEndpointPin(wire.from, components);
        const toPin = resolveEndpointPin(wire.to, components);
        if (!fromPin || !toPin) return null;

        const points: WirePoint[] = [
          { x: fromPin.wx, y: fromPin.wy },
          ...wire.waypoints,
          { x: toPin.wx, y: toPin.wy },
        ];
        const pathData = buildJumperWirePath(points);
        const palette = WIRE_COLORS[wire.color];
        const isSelected = wire.id === selectedWireId;
        const isHovered = wire.id === hoveredWireId;
        const isNetHighlighted = highlightedWireIds?.has(wire.id) ?? false;
        const isShort = shortWireIds?.has(wire.id) ?? false;
        const auraStroke = isShort ? '#EF4444' : '#38BDF8';
        const showAura = isSelected || isHovered || isNetHighlighted || isShort;

        const fromComp = components.find((c) => c.id === wire.from.componentId);
        const toComp = components.find((c) => c.id === wire.to.componentId);
        const midPoint = points[Math.floor(points.length / 2)];
        const tooltipX =
          points.length === 2
            ? (fromPin.wx + toPin.wx) / 2
            : midPoint.x;
        const tooltipY =
          points.length === 2
            ? (fromPin.wy + toPin.wy) / 2
            : midPoint.y;

        const wireLabel = `${getShortComponentName(fromComp)}:${fromPin.label} → ${getShortComponentName(toComp)}:${toPin.label}`;

        return (
          <g key={wire.id} data-wire-id={wire.id} data-wire-color={wire.color}>
            {/* 1. Grounded Cast Shadow */}
            <path
              d={pathData}
              fill="none"
              stroke="rgba(2, 6, 12, 0.56)"
              strokeWidth="5.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="translate(1.4, 3.4)"
            />

            {/* 2. Selection / Hover / Electrical Net Aura */}
            {showAura && (
              <path
                d={pathData}
                fill="none"
                stroke={auraStroke}
                strokeOpacity={
                  isSelected ? 0.5 : isShort ? 0.44 : isNetHighlighted ? 0.36 : 0.24
                }
                strokeWidth={
                  isSelected ? '9.5' : isNetHighlighted || isShort ? '8.5' : '8'
                }
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* 3. PVC Cable Insulation */}
            <path
              d={pathData}
              fill="none"
              stroke={palette.jacket}
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* 4. Subtle Cylindrical Top Highlight */}
            <path
              d={pathData}
              fill="none"
              stroke={palette.highlight}
              strokeOpacity="0.34"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              transform="translate(0, -0.5)"
            />

            {/* 5. Endpoint DuPont Boots & Metallic Pin Tips */}
            {[fromPin, toPin].map((endPin, idx) => (
              <g key={idx} transform={`translate(${endPin.wx}, ${endPin.wy})`}>
                <circle
                  r="3.6"
                  fill="#0B111C"
                  stroke={palette.jacket}
                  strokeWidth="1.2"
                />
                <circle r="1.55" fill="#E2E8F0" />
              </g>
            ))}

            {/* 6. Wide Hit Target (disabled over pins and during active wiring) */}
            <path
              d={pathData}
              fill="none"
              stroke="transparent"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={
                isWiring || isHoveringPin
                  ? 'pointer-events-none'
                  : 'pointer-events-auto cursor-pointer'
              }
              onPointerDown={(e) => {
                if (isWiring || e.button !== 0) return;
                e.stopPropagation();
                onSelectWire(wire.id);
              }}
              onPointerEnter={() => {
                if (!isWiring) {
                  onHoverWire({
                    wireId: wire.id,
                    label: wireLabel,
                    x: tooltipX,
                    y: tooltipY,
                  });
                }
              }}
              onPointerLeave={() => onHoverWire(null)}
            />

            {/* 7. Selected Wire Waypoint & Midpoint Editing Handles */}
            {isSelected && !isWiring && (
              <g>
                {/* Segment midpoint "+" insertion handles */}
                {points.slice(0, -1).map((pA, segIdx) => {
                  const pB = points[segIdx + 1];
                  const mx = (pA.x + pB.x) / 2;
                  const my = (pA.y + pB.y) / 2;
                  if (Math.hypot(pB.x - pA.x, pB.y - pA.y) < 28) return null;

                  return (
                    <g
                      key={`mid-${segIdx}`}
                      transform={`translate(${mx}, ${my})`}
                      className="pointer-events-auto cursor-copy"
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onInsertAndDragWaypoint(wire.id, segIdx, { x: mx, y: my }, e);
                      }}
                    >
                      <circle
                        r="4.5"
                        fill="rgba(7, 17, 31, 0.9)"
                        stroke="rgba(186, 230, 253, 0.72)"
                        strokeWidth="1.1"
                      />
                      <path
                        d="M-2,0 H2 M0,-2 V2"
                        stroke="#BAE6FD"
                        strokeWidth="1.1"
                        strokeLinecap="round"
                      />
                    </g>
                  );
                })}

                {/* Existing draggable waypoint handles */}
                {wire.waypoints.map((wp, wpIdx) => (
                  <circle
                    key={`wp-${wpIdx}`}
                    data-waypoint-index={wpIdx}
                    cx={wp.x}
                    cy={wp.y}
                    r="5"
                    fill="#07111F"
                    stroke="#38BDF8"
                    strokeWidth="2"
                    className="pointer-events-auto cursor-grab active:cursor-grabbing"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      if (e.detail >= 2) {
                        onRemoveWaypoint(wire.id, wpIdx);
                        return;
                      }
                      onBeginWaypointDrag(wire.id, wpIdx, e);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onRemoveWaypoint(wire.id, wpIdx);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onRemoveWaypoint(wire.id, wpIdx);
                    }}
                  />
                ))}
              </g>
            )}
          </g>
        );
      })}

      {/* Live Draft Jumper Wire Preview */}
      {draftWire && draftPoints.length >= 2 && (
        <g data-draft-wire="true">
          {(() => {
            const palette = WIRE_COLORS[draftWire.color];
            const d = buildJumperWirePath(draftPoints);
            return (
              <>
                <path
                  d={d}
                  fill="none"
                  stroke="rgba(2, 6, 12, 0.45)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform="translate(1.4, 3.2)"
                />
                <path
                  d={d}
                  fill="none"
                  stroke="#38BDF8"
                  strokeOpacity="0.28"
                  strokeWidth="8.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={palette.jacket}
                  strokeOpacity="0.92"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={palette.highlight}
                  strokeOpacity="0.32"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform="translate(0, -0.5)"
                />
                {draftStart && (
                  <g transform={`translate(${draftStart.wx}, ${draftStart.wy})`}>
                    <circle r="4.2" fill="#0B111C" stroke="#38BDF8" strokeWidth="1.5" />
                    <circle r="1.8" fill="#BAE6FD" />
                  </g>
                )}
                {draftWire.waypoints.map((wp, i) => (
                  <circle
                    key={i}
                    cx={wp.x}
                    cy={wp.y}
                    r="3.8"
                    fill="#07111F"
                    stroke="#38BDF8"
                    strokeWidth="1.6"
                  />
                ))}
                {hoveredPin && (
                  <g transform={`translate(${hoveredPin.wx}, ${hoveredPin.wy})`}>
                    <circle
                      r="7.2"
                      fill="none"
                      stroke={hoveredPinIsValidTarget ? '#34D399' : '#EF4444'}
                      strokeWidth="1.5"
                      strokeDasharray="2.5 2"
                    />
                    <circle
                      r="3.2"
                      fill={hoveredPinIsValidTarget ? '#34D399' : '#EF4444'}
                      fillOpacity="0.35"
                    />
                  </g>
                )}
              </>
            );
          })()}
        </g>
      )}

      {/* Idle Terminal Hover Indicator */}
      {!draftWire && hoveredPin && (
        <g data-pin-hover-ring="true" transform={`translate(${hoveredPin.wx}, ${hoveredPin.wy})`}>
          <circle r="6.2" fill="rgba(56, 189, 248, 0.14)" stroke="#38BDF8" strokeWidth="1.3" />
          <circle r="2.1" fill="#BAE6FD" />
        </g>
      )}
    </svg>
  );
}
