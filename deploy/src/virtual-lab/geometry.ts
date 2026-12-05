import { COMPONENT_CATALOG, GRID_PITCH } from './catalog';
import type {
  BreadboardSnapResult,
  ComponentDefinition,
  PlacedComponent,
  ViewportState,
  WireEndpoint,
  WirePoint,
  WorldPin,
} from './types';

export function snapToGrid(value: number, gridSize = GRID_PITCH): number {
  return Math.round(value / gridSize) * gridSize;
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  viewport: ViewportState,
): { x: number; y: number } {
  return {
    x: (clientX - rect.left - viewport.panX) / viewport.zoom,
    y: (clientY - rect.top - viewport.panY) / viewport.zoom,
  };
}

export function rotateLocalPoint(
  lx: number,
  ly: number,
  rotationDeg: number,
): { dx: number; dy: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    dx: lx * cos - ly * sin,
    dy: lx * sin + ly * cos,
  };
}

export function getWorldPins(
  component: Pick<PlacedComponent, 'id' | 'x' | 'y' | 'rotation'>,
  definition: ComponentDefinition,
): WorldPin[] {
  return definition.pins.map((pin) => {
    const { dx, dy } = rotateLocalPoint(pin.lx, pin.ly, component.rotation);
    return {
      componentId: component.id,
      pinId: pin.id,
      label: pin.label,
      kind: pin.kind,
      wx: component.x + dx,
      wy: component.y + dy,
      busGroup: pin.busGroup,
    };
  });
}

export function resolveEndpointPin(
  endpoint: WireEndpoint,
  components: PlacedComponent[],
): WorldPin | null {
  const comp = components.find((c) => c.id === endpoint.componentId);
  if (!comp) return null;
  const def = COMPONENT_CATALOG[comp.typeId];
  const pinDef = def.pins.find((p) => p.id === endpoint.pinId);
  if (!pinDef) return null;
  const { dx, dy } = rotateLocalPoint(pinDef.lx, pinDef.ly, comp.rotation);
  return {
    componentId: comp.id,
    pinId: pinDef.id,
    label: pinDef.label,
    kind: pinDef.kind,
    wx: comp.x + dx,
    wy: comp.y + dy,
    busGroup: pinDef.busGroup,
  };
}

/**
 * Finds the nearest pin across all placed components within `maxRadius` world px.
 * Prioritizes non-breadboard pins if a THT component is seated directly on a breadboard hole
 * so users easily wire to the inserted LED/resistor pin OR to empty breadboard holes.
 */
export function findNearestPin(
  wx: number,
  wy: number,
  components: PlacedComponent[],
  maxRadius = 5.4,
): WorldPin | null {
  let best: { pin: WorldPin; dist: number; isBoardHole: boolean } | null = null;

  for (const comp of components) {
    const def = COMPONENT_CATALOG[comp.typeId];
    // Quick AABB bounding check with margin to skip distant components fast
    const bounds = getRotatedBounds(def, comp.rotation);
    if (
      Math.abs(wx - comp.x) > bounds.width / 2 + maxRadius + 8 ||
      Math.abs(wy - comp.y) > bounds.height / 2 + maxRadius + 8
    ) {
      continue;
    }

    const isBoardHole = comp.typeId === 'breadboard';
    const pins = getWorldPins(comp, def);
    for (const pin of pins) {
      const dist = Math.hypot(wx - pin.wx, wy - pin.wy);
      if (dist <= maxRadius) {
        if (
          !best ||
          // Prefer component leads over underlying breadboard holes when closely stacked
          (best.isBoardHole && !isBoardHole && dist <= maxRadius) ||
          (best.isBoardHole === isBoardHole && dist < best.dist)
        ) {
          best = { pin, dist, isBoardHole };
        }
      }
    }
  }

  return best?.pin ?? null;
}

/**
 * Builds a smooth 2.5D jumper wire SVG path:
 * - 2 points (direct pin-to-pin): natural flexible cubic Bézier arch/sag.
 * - 3+ points (with bends/waypoints): smooth rounded-corner polyline passing cleanly around bends.
 */
export function buildJumperWirePath(points: WirePoint[]): string {
  if (points.length < 2) return '';

  if (points.length === 2) {
    const [p0, p1] = points;
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;

    // Subtle natural jumper cable drape
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const sag = Math.min(46, Math.max(12, dist * 0.18));
    const offsetX = absDy > absDx * 1.4 ? (dx >= 0 ? sag * 0.7 : -sag * 0.7) : 0;
    const offsetY = absDy > absDx * 1.4 ? 0 : sag * 0.85;

    const c1x = p0.x + dx * 0.25 + offsetX;
    const c1y = p0.y + dy * 0.25 + offsetY;
    const c2x = p0.x + dx * 0.75 + offsetX;
    const c2y = p0.y + dy * 0.75 + offsetY;

    return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  // Smooth Catmull-Rom -> Cubic Bezier spline passing cleanly through every waypoint
  const parts: string[] = [`M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    parts.push(
      `C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`,
    );
  }

  return parts.join(' ');
}

export function findBreadboardSnap(
  candidate: Pick<PlacedComponent, 'id' | 'typeId' | 'x' | 'y' | 'rotation'>,
  allComponents: PlacedComponent[],
): BreadboardSnapResult | null {
  const def = COMPONENT_CATALOG[candidate.typeId];
  if (!def.snapsToBreadboard || def.pins.length === 0) return null;

  const breadboards = allComponents.filter((c) => c.typeId === 'breadboard');
  if (breadboards.length === 0) return null;

  const bbDef = COMPONENT_CATALOG.breadboard;
  const compPins = getWorldPins(candidate, def);
  const anchorPin = compPins[0];

  let bestDelta: { dx: number; dy: number; dist: number; bb: PlacedComponent } | null = null;

  for (const bb of breadboards) {
    // Only engage magnetic breadboard snap when component is over or near the breadboard
    const bbBounds = getRotatedBounds(bbDef, bb.rotation);
    if (
      Math.abs(candidate.x - bb.x) > bbBounds.width / 2 + 28 ||
      Math.abs(candidate.y - bb.y) > bbBounds.height / 2 + 28
    ) {
      continue;
    }

    const bbHoles = getWorldPins(bb, bbDef);
    for (const hole of bbHoles) {
      const dx = hole.wx - anchorPin.wx;
      const dy = hole.wy - anchorPin.wy;
      const dist = Math.hypot(dx, dy);
      if (dist <= 20 && (!bestDelta || dist < bestDelta.dist)) {
        bestDelta = { dx, dy, dist, bb };
      }
    }
  }

  if (!bestDelta) return null;

  const snappedX = candidate.x + bestDelta.dx;
  const snappedY = candidate.y + bestDelta.dy;

  const snappedPins = getWorldPins(
    { id: candidate.id, x: snappedX, y: snappedY, rotation: candidate.rotation },
    def,
  );
  const bbHoles = getWorldPins(bestDelta.bb, bbDef);

  const matchedHoles: Array<{ wx: number; wy: number; pinId: string }> = [];
  for (const sp of snappedPins) {
    for (const h of bbHoles) {
      if (Math.hypot(sp.wx - h.wx, sp.wy - h.wy) <= 2.5) {
        matchedHoles.push({ wx: h.wx, wy: h.wy, pinId: h.pinId });
        break;
      }
    }
  }

  if (matchedHoles.length === 0) return null;

  // Check 1: Every terminal must align to a valid breadboard hole (none hanging off-board or in center trench)
  if (matchedHoles.length < snappedPins.length) {
    return {
      x: snappedX,
      y: snappedY,
      snappedHoles: matchedHoles.map(({ wx, wy }) => ({ wx, wy })),
      isValid: false,
      reason: 'All terminals must sit on valid breadboard holes',
      breadboardId: bestDelta.bb.id,
    };
  }

  // Check 2: Prevent overlapping terminals with any other breadboard-seated component
  for (const other of allComponents) {
    if (other.id === candidate.id || other.typeId === 'breadboard' || other.typeId === 'arduino-uno') {
      continue;
    }
    const otherPins = getWorldPins(other, COMPONENT_CATALOG[other.typeId]);
    for (const sp of snappedPins) {
      for (const op of otherPins) {
        if (Math.hypot(sp.wx - op.wx, sp.wy - op.wy) <= 2.5) {
          return {
            x: snappedX,
            y: snappedY,
            snappedHoles: matchedHoles.map(({ wx, wy }) => ({ wx, wy })),
            isValid: false,
            reason: 'Overlaps another component terminal',
            breadboardId: bestDelta.bb.id,
          };
        }
      }
    }
  }

  return {
    x: snappedX,
    y: snappedY,
    snappedHoles: matchedHoles.map(({ wx, wy }) => ({ wx, wy })),
    isValid: true,
    breadboardId: bestDelta.bb.id,
  };
}

export function getRotatedBounds(definition: ComponentDefinition, rotation: number) {
  const norm = ((rotation % 360) + 360) % 360;
  if (norm === 90 || norm === 270) {
    return { width: definition.height, height: definition.width };
  }
  return { width: definition.width, height: definition.height };
}
