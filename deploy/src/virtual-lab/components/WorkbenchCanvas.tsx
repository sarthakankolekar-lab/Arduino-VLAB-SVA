import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowClockwise,
  CornersOut,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
} from '@phosphor-icons/react';
import { COMPONENT_CATALOG, GRID_PITCH, WIRE_COLORS } from '../catalog';
import {
  formatBusGroupLabel,
  makePinKey,
  type CircuitAnalysis,
  type ElectricalNet,
} from '../connectivity';
import {
  findBreadboardSnap,
  findNearestPin,
  getRotatedBounds,
  getWorldPins,
  resolveEndpointPin,
  screenToWorld,
  snapToGrid,
} from '../geometry';
import { isValidWireConnection } from '../store';
import type {
  ArduinoPinMode,
  SimulationState,
} from '../simulation/SimulationTypes';
import type {
  BreadboardSnapResult,
  DraftWire,
  PlacedComponent,
  ViewportState,
  Wire,
  WireEndpoint,
  WirePoint,
  WorldPin,
} from '../types';
import { CircuitInspectorPanel } from './CircuitInspectorPanel';
import { HardwareArtwork } from './HardwareArtwork';
import { SimulationPanel } from './SimulationPanel';
import { WireOverlay } from './WireOverlay';

interface WorkbenchCanvasProps {
  canvasRef: React.RefObject<HTMLDivElement | null>;
  components: PlacedComponent[];
  wires: Wire[];
  analysis: CircuitAnalysis;
  simState: SimulationState;
  inspectorNetId: string | null;
  isInspectorOpen?: boolean;
  onInspectorOpenChange?: (open: boolean) => void;
  selectedIds: string[];
  selectedWireId: string | null;
  draftWire: DraftWire | null;
  viewport: ViewportState;
  gridSnap: boolean;
  externalGhostActive: boolean;
  externalSnapPreview?: BreadboardSnapResult | null;
  onHighlightInspectorNet: (netId: string | null) => void;
  onPauseSimulation: () => void;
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
  onSelectComponent: (id: string | null, additive?: boolean) => void;
  onSelectWire: (wireId: string | null) => void;
  onBeginDragSnapshot: () => void;
  onMoveComponents: (updates: Array<{ id: string; x: number; y: number }>) => void;
  onRotateSelected: () => void;
  onStartDraftWire: (from: WireEndpoint, cursorWorld: WirePoint) => void;
  onMoveDraftCursor: (cursorWorld: WirePoint) => void;
  onAddDraftWaypoint: (point: WirePoint) => void;
  onCompleteDraftWire: (to: WireEndpoint) => void;
  onCancelDraftWire: () => void;
  onInsertWaypoint: (wireId: string, index: number, point: WirePoint) => void;
  onMoveWaypoint: (wireId: string, index: number, point: WirePoint) => void;
  onRemoveWaypoint: (wireId: string, index: number) => void;
  onSetViewport: (viewport: Partial<ViewportState>) => void;
  onZoomAtPoint: (nextZoom: number, pivotX: number, pivotY: number) => void;
}

export function WorkbenchCanvas({
  canvasRef,
  components,
  wires,
  analysis,
  simState,
  inspectorNetId,
  isInspectorOpen,
  onInspectorOpenChange,
  selectedIds,
  selectedWireId,
  draftWire,
  viewport,
  gridSnap,
  externalGhostActive,
  externalSnapPreview = null,
  onHighlightInspectorNet,
  onPauseSimulation,
  onSetPinMode,
  onTogglePinDigital,
  onSetPinPwm,
  onSetPinAnalog,
  onSetButtonPressed,
  onSetUltrasonic,
  onSetFlame,
  onSetDht11,
  onSelectComponent,
  onSelectWire,
  onBeginDragSnapshot,
  onMoveComponents,
  onRotateSelected,
  onStartDraftWire,
  onMoveDraftCursor,
  onAddDraftWaypoint,
  onCompleteDraftWire,
  onCancelDraftWire,
  onInsertWaypoint,
  onMoveWaypoint,
  onRemoveWaypoint,
  onSetViewport,
  onZoomAtPoint,
}: WorkbenchCanvasProps) {
  const [hoveredPin, setHoveredPin] = useState<WorldPin | null>(null);
  const [hoveredWire, setHoveredWire] = useState<{
    wireId: string;
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const [snapPreview, setSnapPreview] = useState<{
    holes: Array<{ wx: number; wy: number }>;
    isValid: boolean;
    reason?: string;
  } | null>(null);
  const lastSnapValidRef = useRef(true);
  const [isPanning, setIsPanning] = useState(false);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const isWiring = draftWire !== null;

  const sortedComponents = useMemo(() => {
    return [...components].sort((a, b) => {
      const za = COMPONENT_CATALOG[a.typeId].zOrder;
      const zb = COMPONENT_CATALOG[b.typeId].zOrder;
      if (za !== zb) return za - zb;
      const sa = selectedSet.has(a.id) ? 1 : 0;
      const sb = selectedSet.has(b.id) ? 1 : 0;
      return sa - sb;
    });
  }, [components, selectedSet]);

  const dragStateRef = useRef<{
    mode: 'pan' | 'move' | 'waypoint';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
    hasMoved: boolean;
    snapshotTaken: boolean;
    initialPositions: Array<{ id: string; x: number; y: number }>;
    waypointTarget?: { wireId: string; index: number };
  } | null>(null);

  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const pivotX = e.clientX - rect.left;
      const pivotY = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      onZoomAtPoint(viewportRef.current.zoom * factor, pivotX, pivotY);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [canvasRef, onZoomAtPoint]);

  const getWorldFromPointer = (clientX: number, clientY: number): WirePoint | null => {
    const el = canvasRef.current;
    if (!el) return null;
    return screenToWorld(clientX, clientY, el.getBoundingClientRect(), viewport);
  };

  const isSimRunning = simState.status === 'running';
  const isSimActive = simState.status !== 'stopped';

  const handlePinInteraction = (pin: WorldPin, worldPt: WirePoint) => {
    if (isSimRunning) return;
    if (!draftWire) {
      onStartDraftWire({ componentId: pin.componentId, pinId: pin.pinId }, worldPt);
      return;
    }
    const targetEndpoint: WireEndpoint = {
      componentId: pin.componentId,
      pinId: pin.pinId,
    };
    if (isValidWireConnection(draftWire.from, targetEndpoint, wires)) {
      onCompleteDraftWire(targetEndpoint);
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Right-click cancels active wire drawing
    if (dragStateRef.current) return;
    if (e.button === 2) {
      if (draftWire) {
        e.preventDefault();
        e.stopPropagation();
        onCancelDraftWire();
      }
      return;
    }

    const worldPt = getWorldFromPointer(e.clientX, e.clientY);

    // While wiring: left-clicking a pin completes; clicking empty space adds a bend/waypoint
    if (draftWire && e.button === 0 && worldPt) {
      if (isSimRunning) {
        onCancelDraftWire();
        return;
      }
      const hitRadius = Math.max(4.6, Math.min(10.5, (draftWire ? 11 : 9) / viewport.zoom));
      const pin = findNearestPin(worldPt.x, worldPt.y, components, hitRadius);
      if (pin) {
        handlePinInteraction(pin, worldPt);
      } else {
        const pt =
          gridSnap && !e.altKey
            ? { x: snapToGrid(worldPt.x, GRID_PITCH), y: snapToGrid(worldPt.y, GRID_PITCH) }
            : worldPt;
        onAddDraftWaypoint(pt);
      }
      return;
    }

    // Middle-mouse pan works anywhere; left-click empty space checks pin first then pans
    if (e.button === 0 && worldPt && !isSimRunning) {
      const touchScale = e.pointerType === 'touch' ? 14 : 9;
      const pinHitRadius = Math.max(4.6, Math.min(12.5, touchScale / viewport.zoom));
      const pin = findNearestPin(worldPt.x, worldPt.y, components, pinHitRadius);
      if (pin) {
        handlePinInteraction(pin, worldPt);
        return;
      }
    }

    if (e.target !== e.currentTarget && e.button !== 1) return;
    if (e.button !== 0 && e.button !== 1) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture unsupported
    }
    setIsPanning(true);
    dragStateRef.current = {
      mode: 'pan',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
      hasMoved: false,
      snapshotTaken: false,
      initialPositions: [],
    };
  };

  const handleComponentPointerDown = (
    comp: PlacedComponent,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (dragStateRef.current) return;
    if (e.button === 2) {
      if (draftWire) {
        e.preventDefault();
        e.stopPropagation();
        onCancelDraftWire();
      }
      return;
    }
    if (e.button === 1) return; // Allow middle-mouse pan
    if (e.button !== 0) return;

    const worldPt = getWorldFromPointer(e.clientX, e.clientY);
    if (worldPt && !isSimRunning) {
      const hitRadius = Math.max(4.6, Math.min(10.5, (draftWire ? 11 : 9) / viewport.zoom));
      const pin = findNearestPin(worldPt.x, worldPt.y, components, hitRadius);
      if (pin) {
        e.stopPropagation();
        handlePinInteraction(pin, worldPt);
        return;
      }

      // If wiring and user clicked a non-pin region on a component, treat as waypoint
      if (draftWire) {
        e.stopPropagation();
        const pt =
          gridSnap && !e.altKey
            ? { x: snapToGrid(worldPt.x, GRID_PITCH), y: snapToGrid(worldPt.y, GRID_PITCH) }
            : worldPt;
        onAddDraftWaypoint(pt);
        return;
      }
    }

    e.stopPropagation();

    const additive = e.shiftKey;
    let activeIds: string[];

    if (additive) {
      onSelectComponent(comp.id, true);
      activeIds = selectedSet.has(comp.id)
        ? selectedIds.filter((id) => id !== comp.id)
        : [...selectedIds, comp.id];
    } else if (selectedSet.has(comp.id)) {
      activeIds = selectedIds;
    } else {
      onSelectComponent(comp.id, false);
      activeIds = [comp.id];
    }

    // Lock dragging while simulation is running so users can pan/inspect safely
    if (isSimRunning) return;

    const activeSet = new Set(activeIds);
    const initialPositions = components
      .filter((c) => activeSet.has(c.id))
      .map((c) => ({ id: c.id, x: c.x, y: c.y }));

    canvasRef.current?.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'move',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
      hasMoved: false,
      snapshotTaken: false,
      initialPositions,
    };
  };

  const handleBeginWaypointDrag = (
    wireId: string,
    index: number,
    e: React.PointerEvent<SVGCircleElement>,
  ) => {
    if (isSimRunning) return;
    dragStateRef.current = {
      mode: 'waypoint',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
      hasMoved: false,
      snapshotTaken: false,
      initialPositions: [],
      waypointTarget: { wireId, index },
    };
  };

  const handleInsertAndDragWaypoint = (
    wireId: string,
    index: number,
    point: WirePoint,
    e: React.PointerEvent<SVGGElement>,
  ) => {
    if (isSimRunning) return;
    onInsertWaypoint(wireId, index, point);
    canvasRef.current?.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode: 'waypoint',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
      hasMoved: true,
      snapshotTaken: true, // INSERT_WIRE_WAYPOINT already recorded history
      initialPositions: [],
      waypointTarget: { wireId, index },
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const worldPt = getWorldFromPointer(e.clientX, e.clientY);
    const drag = dragStateRef.current;

    // Live pin hover detection & draft-wire preview when not dragging a component/panning
    if (!drag && worldPt) {
      if (draftWire) {
        onMoveDraftCursor(worldPt);
      }
      const radius = Math.max(4.6, Math.min(10.5, (draftWire ? 11 : 9) / viewport.zoom));
      const nearest = findNearestPin(worldPt.x, worldPt.y, components, radius);
      setHoveredPin(nearest);
      return;
    }

    if (!drag) return;
    if (drag.pointerId !== e.pointerId) return;

    const dxScreen = e.clientX - drag.startClientX;
    const dyScreen = e.clientY - drag.startClientY;
    if (!drag.hasMoved && Math.hypot(dxScreen, dyScreen) > 2.5) {
      drag.hasMoved = true;
    }
    if (!drag.hasMoved) return;

    if (drag.mode === 'pan') {
      onSetViewport({
        panX: drag.startPanX + dxScreen,
        panY: drag.startPanY + dyScreen,
      });
      return;
    }

    if (drag.mode === 'waypoint' && drag.waypointTarget && worldPt) {
      if (!drag.snapshotTaken) {
        drag.snapshotTaken = true;
        onBeginDragSnapshot();
        try {
          canvasRef.current?.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if already captured
        }
      }
      const snappedPt =
        gridSnap && !e.altKey
          ? { x: snapToGrid(worldPt.x, GRID_PITCH), y: snapToGrid(worldPt.y, GRID_PITCH) }
          : worldPt;
      onMoveWaypoint(drag.waypointTarget.wireId, drag.waypointTarget.index, snappedPt);
      return;
    }

    if (drag.mode === 'move') {
      if (!drag.snapshotTaken) {
        drag.snapshotTaken = true;
        onBeginDragSnapshot();
      }

      const dxWorld = dxScreen / viewport.zoom;
      const dyWorld = dyScreen / viewport.zoom;

      if (drag.initialPositions.length === 1) {
        const init = drag.initialPositions[0];
        const comp = components.find((c) => c.id === init.id);
        if (comp) {
          const rawX = init.x + dxWorld;
          const rawY = init.y + dyWorld;

          let nextX = gridSnap && !e.altKey ? snapToGrid(rawX, GRID_PITCH) : rawX;
          let nextY = gridSnap && !e.altKey ? snapToGrid(rawY, GRID_PITCH) : rawY;

          if (gridSnap && !e.altKey && COMPONENT_CATALOG[comp.typeId].snapsToBreadboard) {
            const bbSnap = findBreadboardSnap({ ...comp, x: rawX, y: rawY }, components);
            if (bbSnap) {
              nextX = bbSnap.x;
              nextY = bbSnap.y;
              setSnapPreview({
                holes: bbSnap.snappedHoles,
                isValid: bbSnap.isValid,
                reason: bbSnap.reason,
              });
              lastSnapValidRef.current = bbSnap.isValid;
            } else {
              setSnapPreview(null);
              lastSnapValidRef.current = true;
            }
          } else {
            setSnapPreview(null);
            lastSnapValidRef.current = true;
          }

          onMoveComponents([{ id: init.id, x: nextX, y: nextY }]);
        }
        return;
      }

      setSnapPreview(null);
      lastSnapValidRef.current = true;
      const stepDx = gridSnap && !e.altKey ? snapToGrid(dxWorld, GRID_PITCH) : dxWorld;
      const stepDy = gridSnap && !e.altKey ? snapToGrid(dyWorld, GRID_PITCH) : dyWorld;
      onMoveComponents(
        drag.initialPositions.map((p) => ({
          id: p.id,
          x: p.x + stepDx,
          y: p.y + stepDy,
        })),
      );
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (drag.mode === 'pan' && !drag.hasMoved) {
      onSelectComponent(null);
    }

    if (drag.mode === 'move' && !lastSnapValidRef.current) {
      onMoveComponents(drag.initialPositions);
    }

    dragStateRef.current = null;
    setIsPanning(false);
    setSnapPreview(null);
    lastSnapValidRef.current = true;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleCanvasPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    if (drag.mode === 'move' && drag.hasMoved) {
      onMoveComponents(drag.initialPositions);
    }

    dragStateRef.current = null;
    setIsPanning(false);
    setSnapPreview(null);
    lastSnapValidRef.current = true;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleFitView = () => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();

    if (components.length === 0) {
      onSetViewport({ panX: rect.width / 2, panY: rect.height / 2, zoom: 1 });
      return;
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const c of components) {
      const def = COMPONENT_CATALOG[c.typeId];
      const { width, height } = getRotatedBounds(def, c.rotation);
      minX = Math.min(minX, c.x - width / 2);
      maxX = Math.max(maxX, c.x + width / 2);
      minY = Math.min(minY, c.y - height / 2);
      maxY = Math.max(maxY, c.y + height / 2);
    }

    const pad = 72;
    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(120, maxY - minY);
    const fitZoom = Math.min(
      1.35,
      Math.max(
        0.4,
        Math.min((rect.width - pad * 2) / contentW, (rect.height - pad * 2) / contentH),
      ),
    );
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    onSetViewport({
      zoom: Number(fitZoom.toFixed(2)),
      panX: rect.width / 2 - centerX * fitZoom,
      panY: rect.height / 2 - centerY * fitZoom,
    });
  };

  const handleStepZoom = (factor: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    onZoomAtPoint(viewport.zoom * factor, rect.width / 2, rect.height / 2);
  };

  const handleResetZoom = () => {
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    onZoomAtPoint(1, rect.width / 2, rect.height / 2);
  };

  const minorStep = GRID_PITCH * viewport.zoom;
  const majorStep = GRID_PITCH * 5 * viewport.zoom;
  const showMinor = viewport.zoom >= 0.55;

  const gridBgImage = showMinor
    ? [
        'linear-gradient(to right, rgba(186, 230, 253, 0.032) 1px, transparent 1px)',
        'linear-gradient(to bottom, rgba(186, 230, 253, 0.032) 1px, transparent 1px)',
        'linear-gradient(to right, rgba(56, 189, 248, 0.075) 1px, transparent 1px)',
        'linear-gradient(to bottom, rgba(56, 189, 248, 0.075) 1px, transparent 1px)',
      ].join(', ')
    : [
        'linear-gradient(to right, rgba(56, 189, 248, 0.075) 1px, transparent 1px)',
        'linear-gradient(to bottom, rgba(56, 189, 248, 0.075) 1px, transparent 1px)',
      ].join(', ');

  const gridBgSize = showMinor
    ? `${minorStep}px ${minorStep}px, ${minorStep}px ${minorStep}px, ${majorStep}px ${majorStep}px, ${majorStep}px ${majorStep}px`
    : `${majorStep}px ${majorStep}px, ${majorStep}px ${majorStep}px`;

  const gridBgPos = `${viewport.panX}px ${viewport.panY}px`;

  const selectedWireObj = selectedWireId
    ? wires.find((w) => w.id === selectedWireId) ?? null
    : null;

  const selectedLabel = selectedWireObj
    ? (() => {
        const fp = resolveEndpointPin(selectedWireObj.from, components);
        const tp = resolveEndpointPin(selectedWireObj.to, components);
        const colorName = WIRE_COLORS[selectedWireObj.color].label;
        return `${colorName} Wire (${fp?.label ?? '?'} → ${tp?.label ?? '?'})`;
      })()
    : selectedIds.length === 1
      ? COMPONENT_CATALOG[
          components.find((c) => c.id === selectedIds[0])?.typeId ?? 'arduino-uno'
        ].name
      : selectedIds.length > 1
        ? `${selectedIds.length} items`
        : 'None';

  const hoveredPinIsValidTarget =
    !draftWire ||
    !hoveredPin ||
    isValidWireConnection(
      draftWire.from,
      { componentId: hoveredPin.componentId, pinId: hoveredPin.pinId },
      wires,
    );

  // Index all breadboard hole coordinates by `bbId::holeId` and by `bbId::busGroup`
  const breadboardPinIndex = useMemo(() => {
    const byKey = new Map<string, WorldPin>();
    const byBus = new Map<string, WorldPin[]>();
    for (const comp of components) {
      if (comp.typeId !== 'breadboard') continue;
      for (const pin of getWorldPins(comp, COMPONENT_CATALOG[comp.typeId])) {
        byKey.set(makePinKey(comp.id, pin.pinId), pin);
        if (pin.busGroup) {
          const busKey = `${comp.id}::${pin.busGroup}`;
          const list = byBus.get(busKey);
          if (list) list.push(pin);
          else byBus.set(busKey, [pin]);
        }
      }
    }
    return { byKey, byBus };
  }, [components]);

  const netById = useMemo(() => {
    const map = new Map<string, ElectricalNet>();
    for (const net of analysis.nets) map.set(net.id, net);
    return map;
  }, [analysis.nets]);

  const shortWireIds = useMemo(() => {
    const set = new Set<string>();
    for (const net of analysis.nets) {
      if (net.classification === 'short') {
        for (const wid of net.wireIds) set.add(wid);
      }
    }
    return set;
  }, [analysis.nets]);

  const hoveredPinNet = hoveredPin
    ? netById.get(analysis.pinToNetId[makePinKey(hoveredPin.componentId, hoveredPin.pinId)]) ??
      null
    : null;

  const hoveredWireNet = hoveredWire
    ? netById.get(analysis.wireToNetId[hoveredWire.wireId]) ?? null
    : null;

  const selectedWireNet = selectedWireId
    ? netById.get(analysis.wireToNetId[selectedWireId]) ?? null
    : null;

  const inspectorNet = inspectorNetId ? netById.get(inspectorNetId) ?? null : null;

  // Priority: hovered pin net -> hovered wire net -> selected wire net -> inspector-selected net
  const activeNet =
    hoveredPinNet ?? hoveredWireNet ?? selectedWireNet ?? inspectorNet;

  const highlightedWireIds = useMemo(() => {
    return new Set<string>(activeNet?.wireIds ?? []);
  }, [activeNet]);

  const highlightedBreadboardHoles = useMemo(() => {
    const results: Array<{ key: string; wx: number; wy: number; isShort: boolean }> = [];
    if (activeNet) {
      const isShort = activeNet.classification === 'short';
      for (const holeKey of activeNet.breadboardHoleKeys) {
        const pin = breadboardPinIndex.byKey.get(holeKey);
        if (pin) {
          results.push({ key: holeKey, wx: pin.wx, wy: pin.wy, isShort });
        }
      }
      return results;
    }

    // Untouched breadboard hole hover: still illuminate its isolated 5-hole strip or 25-hole rail
    if (hoveredPin && hoveredPin.busGroup) {
      const busKey = `${hoveredPin.componentId}::${hoveredPin.busGroup}`;
      const holes = breadboardPinIndex.byBus.get(busKey) ?? [];
      for (const h of holes) {
        results.push({
          key: makePinKey(h.componentId, h.pinId),
          wx: h.wx,
          wy: h.wy,
          isShort: false,
        });
      }
    }
    return results;
  }, [activeNet, breadboardPinIndex, hoveredPin]);

  const highlightedConnectedPins = useMemo(() => {
    if (!activeNet) return [];
    const hoveredKey = hoveredPin
      ? makePinKey(hoveredPin.componentId, hoveredPin.pinId)
      : null;
    const isShort = activeNet.classification === 'short';
    return activeNet.pins
      .filter((p) => p.typeId !== 'breadboard' && p.key !== hoveredKey)
      .map((p) => ({ ...p, isShort }));
  }, [activeNet, hoveredPin]);

  const hoveredPinTooltipText = useMemo(() => {
    if (!hoveredPin) return '';
    if (draftWire) {
      return hoveredPinIsValidTarget
        ? hoveredPin.label
        : `${hoveredPin.label} (Unavailable)`;
    }
    if (hoveredPinNet) {
      const hoveredKey = makePinKey(hoveredPin.componentId, hoveredPin.pinId);
      const otherTargets = hoveredPinNet.pins
        .filter((p) => p.key !== hoveredKey && p.typeId !== 'breadboard')
        .map((p) => `${p.componentName} ${p.pinLabel}`);
      if (hoveredPinNet.classification === 'short') {
        return `${hoveredPin.label} · SHORT (${hoveredPinNet.name})`;
      }
      if (otherTargets.length > 0) {
        const preview = otherTargets.slice(0, 2).join(', ');
        const suffix = otherTargets.length > 2 ? ` +${otherTargets.length - 2}` : '';
        return `${hoveredPin.label} → ${preview}${suffix}`;
      }
      if (hoveredPinNet.breadboardNodes.length > 0) {
        return `${hoveredPin.label} · ${hoveredPinNet.name}`;
      }
      return `${hoveredPin.label} · ${hoveredPinNet.name}`;
    }
    if (hoveredPin.busGroup) {
      return `${hoveredPin.label} · ${formatBusGroupLabel(hoveredPin.busGroup)} · Unwired`;
    }
    return `${hoveredPin.label} · Unconnected`;
  }, [draftWire, hoveredPin, hoveredPinIsValidTarget, hoveredPinNet]);

  return (
    <div
      ref={canvasRef}
      data-workbench-canvas="true"
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerCancel}
      onPointerLeave={() => {
        setHoveredPin(null);
        setHoveredWire(null);
      }}
      onContextMenu={(e) => {
        if (draftWire) {
          e.preventDefault();
          onCancelDraftWire();
        }
      }}
      className={[
        'lab-bench-surface relative flex-1 overflow-hidden select-none touch-none',
        isPanning
          ? 'cursor-grabbing'
          : externalGhostActive
            ? 'cursor-copy'
            : isWiring || hoveredPin
              ? 'cursor-crosshair'
              : 'cursor-grab',
      ].join(' ')}
    >
      {/* Scaled & Panned Engineering Pitch Grid Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: gridBgImage,
          backgroundSize: gridBgSize,
          backgroundPosition: gridBgPos,
        }}
      />

      {/* World Coordinate Layer */}
      <div
        className="pointer-events-none absolute left-0 top-0 origin-top-left will-change-transform"
        style={{
          transform: `translate3d(${viewport.panX}px, ${viewport.panY}px, 0) scale(${viewport.zoom})`,
        }}
      >
        {/* Origin Crosshair Marker */}
        <div
          aria-hidden="true"
          className="absolute -left-2 -top-2 h-4 w-4 rounded-full border border-[rgba(56,189,248,0.16)]"
        />

        {/* Placed Hardware Components */}
        {sortedComponents.map((comp) => {
          const def = COMPONENT_CATALOG[comp.typeId];
          const isSelected = selectedSet.has(comp.id);
          const showPins = isSelected && comp.typeId !== 'breadboard';
          const runtime = simState.componentStates[comp.id];

          return (
            <div
              key={comp.id}
              data-component-id={comp.id}
              data-component-type={comp.typeId}
              onPointerDown={(e) => handleComponentPointerDown(comp, e)}
              className={[
                'lab-component-node pointer-events-auto absolute',
                isWiring || hoveredPin
                  ? 'cursor-crosshair'
                  : isSimRunning
                    ? 'cursor-default'
                    : 'cursor-move',
              ].join(' ')}
              style={{
                width: def.width,
                height: def.height,
                left: comp.x - def.width / 2,
                top: comp.y - def.height / 2,
                transform: `rotate(${comp.rotation}deg)`,
                transformOrigin: 'center center',
                filter: isSelected
                  ? 'drop-shadow(0 12px 22px rgba(2, 6, 12, 0.85)) drop-shadow(0 0 12px rgba(56, 189, 248, 0.3))'
                  : 'drop-shadow(0 8px 14px rgba(2, 6, 12, 0.72))',
              }}
            >
              <HardwareArtwork
                typeId={comp.typeId}
                variant={comp.variant}
                simRuntime={isSimActive ? runtime : undefined}
              />

              {/* Interactive Tactile Push-Button Cap when Simulation is Active */}
              {comp.typeId === 'push-button' && isSimActive && (
                <button
                  type="button"
                  data-bench-button-cap={comp.id}
                  aria-label="Press tactile push button"
                  title="Hold to press push button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSetButtonPressed(comp.id, true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    onSetButtonPressed(comp.id, false);
                  }}
                  onPointerCancel={() => onSetButtonPressed(comp.id, false)}
                  onPointerLeave={() => {
                    if (simState.inputs.pressedButtons[comp.id]) {
                      onSetButtonPressed(comp.id, false);
                    }
                  }}
                  className="absolute left-1/2 top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
                />
              )}

              {/* Live Arduino Pin HIGH/LOW Indicators on the UNO PCB */}
              {comp.typeId === 'arduino-uno' && isSimActive && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  {def.pins.map((p) => {
                    const io = simState.pins[p.id];
                    if (!io) return null;
                    const showDot =
                      io.digitalValue === 1 || io.mode === 'PWM' || io.mode === 'OUTPUT';
                    if (!showDot) return null;
                    const px = def.width / 2 + p.lx;
                    const py = def.height / 2 + p.ly;
                    return (
                      <span
                        key={p.id}
                        data-uno-pin-led={p.id}
                        data-pin-high={io.digitalValue === 1 ? 'true' : 'false'}
                        className={[
                          'absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full',
                          io.digitalValue === 1
                            ? 'bg-[#38BDF8] shadow-[0_0_6px_#38BDF8]'
                            : 'bg-slate-600/80',
                        ].join(' ')}
                        style={{ left: px, top: py }}
                      />
                    );
                  })}
                </div>
              )}

              {/* Compact On-Bench Sensor Readout Badge during Active Simulation */}
              {isSimActive &&
                runtime &&
                (runtime.type === 'ultrasonic' ||
                  runtime.type === 'flame-sensor' ||
                  runtime.type === 'temp-sensor') && (
                  <div
                    data-bench-sensor-badge={comp.id}
                    className="pointer-events-none absolute left-1/2 -top-6 -translate-x-1/2 whitespace-nowrap rounded-md border border-[rgba(56,189,248,0.38)] bg-[rgba(7,17,31,0.92)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-light)] shadow-md"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {runtime.type === 'ultrasonic'
                      ? `${runtime.distanceCm} cm`
                      : runtime.type === 'flame-sensor'
                        ? runtime.flameDetected
                          ? 'FLAME'
                          : 'CLEAR'
                        : `${runtime.temperatureC}°C · ${runtime.humidityPct}%`}
                  </div>
                )}

              {/* Selection Frame */}
              {isSelected && (
                <div
                  className="pointer-events-none absolute -inset-1.5 rounded-lg border border-[rgba(56,189,248,0.75)] bg-[rgba(56,189,248,0.03)]"
                  style={{ boxShadow: '0 0 0 1px rgba(7,17,31,0.5)' }}
                >
                  <span className="absolute -left-1 -top-1 h-2 w-2 rounded-xs bg-[var(--accent-light)]" />
                  <span className="absolute -right-1 -top-1 h-2 w-2 rounded-xs bg-[var(--accent-light)]" />
                  <span className="absolute -bottom-1 -left-1 h-2 w-2 rounded-xs bg-[var(--accent-light)]" />
                  <span className="absolute -bottom-1 -right-1 h-2 w-2 rounded-xs bg-[var(--accent-light)]" />
                </div>
              )}

              {/* Component Pin Visual Markers when selected */}
              {showPins &&
                def.pins.map((pin) => {
                  const px = def.width / 2 + pin.lx;
                  const py = def.height / 2 + pin.ly;
                  return (
                    <div
                      key={pin.id}
                      aria-hidden="true"
                      className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--accent-light)] bg-[rgba(56,189,248,0.28)]"
                      style={{ left: px, top: py }}
                    />
                  );
                })}
            </div>
          );
        })}

        {/* Electrical Net Breadboard Hole Highlights */}
        {highlightedBreadboardHoles.map((hole) => (
          <div
            key={`net-hole-${hole.key}`}
            data-connected-hole="true"
            aria-hidden="true"
            className={[
              'pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border',
              hole.isShort
                ? 'border-red-400 bg-[rgba(239,68,68,0.34)] shadow-[0_0_8px_rgba(239,68,68,0.8)]'
                : 'border-[#38BDF8] bg-[rgba(56,189,248,0.28)] shadow-[0_0_7px_rgba(56,189,248,0.75)]',
            ].join(' ')}
            style={{ left: hole.wx, top: hole.wy }}
          />
        ))}

        {/* Electrical Net Destination Pin Highlights */}
        {highlightedConnectedPins.map((pin) => (
          <div
            key={`net-pin-${pin.key}`}
            data-connected-pin="true"
            aria-hidden="true"
            className={[
              'pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2',
              pin.isShort
                ? 'border-red-400 bg-[rgba(239,68,68,0.28)] shadow-[0_0_10px_rgba(239,68,68,0.85)]'
                : 'border-[#38BDF8] bg-[rgba(56,189,248,0.22)] shadow-[0_0_10px_rgba(56,189,248,0.8)]',
            ].join(' ')}
            style={{ left: pin.wx, top: pin.wy }}
          />
        ))}

        {/* 2.5D Jumper Wires Layer (rendered cleanly above components) */}
        <WireOverlay
          components={components}
          wires={wires}
          selectedWireId={selectedWireId}
          draftWire={draftWire}
          hoveredPin={hoveredPinIsValidTarget ? hoveredPin : null}
          hoveredPinIsValidTarget={hoveredPinIsValidTarget}
          isHoveringPin={hoveredPin !== null}
          hoveredWireId={hoveredWire?.wireId ?? null}
          isWiring={isWiring}
          highlightedWireIds={highlightedWireIds}
          shortWireIds={shortWireIds}
          onSelectWire={(wireId) => onSelectWire(wireId)}
          onHoverWire={setHoveredWire}
          onBeginWaypointDrag={handleBeginWaypointDrag}
          onInsertAndDragWaypoint={handleInsertAndDragWaypoint}
          onRemoveWaypoint={onRemoveWaypoint}
        />

        {/* Floating Rotate Badge above single selected component */}
        {selectedIds.length === 1 &&
          (() => {
            const comp = components.find((c) => c.id === selectedIds[0]);
            if (!comp) return null;
            const def = COMPONENT_CATALOG[comp.typeId];
            const { height } = getRotatedBounds(def, comp.rotation);
            return (
              <div
                className="pointer-events-auto absolute flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-[rgba(56,189,248,0.38)] bg-[rgba(7,17,31,0.92)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-light)] shadow-lg"
                style={{
                  left: comp.x,
                  top: comp.y - height / 2 - 28,
                  transform: `translateX(-50%) scale(${1 / Math.max(viewport.zoom, 0.7)})`,
                  transformOrigin: 'center bottom',
                }}
                onPointerDown={(e) => e.stopPropagation()}
              >
                <span className="whitespace-nowrap">{def.shortName}</span>
                {comp.variant && (
                  <span
                    className="text-[10px] text-[var(--accent-interactive)]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {comp.variant}Ω
                  </span>
                )}
                <span
                  className="text-[10px] text-[var(--text-secondary)]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {comp.rotation}°
                </span>
                <button
                  type="button"
                  title="Rotate 90° (R)"
                  aria-label="Rotate 90 degrees"
                  onClick={onRotateSelected}
                  className="ml-0.5 rounded-full p-0.5 text-[var(--accent-interactive)] transition-colors hover:bg-[rgba(56,189,248,0.18)] hover:text-white"
                >
                  <ArrowClockwise size={12} />
                </button>
              </div>
            );
          })()}

        {/* Breadboard Tie-Point Live Magnetic Snap Preview Rings */}
        {(() => {
          const activePreview = externalSnapPreview
            ? {
                holes: externalSnapPreview.snappedHoles,
                isValid: externalSnapPreview.isValid,
                reason: externalSnapPreview.reason,
              }
            : snapPreview;
          if (!activePreview) return null;
          return (
            <>
              {activePreview.holes.map((hole, idx) => (
                <div
                  key={idx}
                  data-breadboard-snap-ring={activePreview.isValid ? 'valid' : 'invalid'}
                  aria-hidden="true"
                  className={[
                    'pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors',
                    activePreview.isValid
                      ? 'border-[#38BDF8] bg-[rgba(56,189,248,0.26)] shadow-[0_0_10px_#38BDF8]'
                      : 'border-red-400 bg-[rgba(239,68,68,0.28)] shadow-[0_0_10px_#EF4444]',
                  ].join(' ')}
                  style={{ left: hole.wx, top: hole.wy }}
                />
              ))}
              {!activePreview.isValid && activePreview.holes[0] && (
                <div
                  data-breadboard-snap-error="true"
                  className="pointer-events-none absolute -translate-x-1/2 rounded-md border border-red-400/60 bg-red-950/90 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-red-200 shadow-lg"
                  style={{
                    left: activePreview.holes[0].wx,
                    top: activePreview.holes[0].wy - 22,
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {activePreview.reason ?? 'Invalid breadboard placement'}
                </div>
              )}
            </>
          );
        })()}

        {/* Magnetic Pin Target Reticle + Pin Label Tooltip */}
        {hoveredPin && (
          <>
            <div
              aria-hidden="true"
              className={[
                'pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform',
                hoveredPinIsValidTarget
                  ? 'border-[#38BDF8] bg-[rgba(56,189,248,0.25)] shadow-[0_0_10px_#38BDF8]'
                  : 'border-red-400 bg-[rgba(239,68,68,0.24)]',
              ].join(' ')}
              style={{ left: hoveredPin.wx, top: hoveredPin.wy }}
            />
            <div
              data-pin-tooltip="true"
              className={[
                'pointer-events-none absolute -translate-x-1/2 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap shadow-md',
                !hoveredPinIsValidTarget || hoveredPinNet?.classification === 'short'
                  ? 'border-red-400/60 bg-[rgba(24,10,14,0.95)] text-red-200'
                  : 'border-[rgba(56,189,248,0.45)] bg-[rgba(7,17,31,0.95)] text-[var(--accent-light)]',
              ].join(' ')}
              style={{
                left: hoveredPin.wx,
                top: hoveredPin.wy - 22,
                fontFamily: 'var(--font-mono)',
              }}
            >
              {hoveredPinTooltipText}
            </div>
          </>
        )}

        {/* Existing Wire Hover Tooltip */}
        {hoveredWire && !hoveredPin && !draftWire && (
          <div
            data-wire-tooltip="true"
            className={[
              'pointer-events-none absolute -translate-x-1/2 rounded-md border px-2.5 py-0.5 text-[10px] font-medium whitespace-nowrap shadow-lg',
              hoveredWireNet?.classification === 'short'
                ? 'border-red-400/60 bg-[rgba(24,10,14,0.95)] text-red-200'
                : 'border-[rgba(56,189,248,0.42)] bg-[rgba(7,17,31,0.95)] text-[var(--accent-light)]',
            ].join(' ')}
            style={{
              left: hoveredWire.x,
              top: hoveredWire.y - 22,
              fontFamily: 'var(--font-mono)',
            }}
          >
            {hoveredWireNet
              ? `${hoveredWire.label} · [${hoveredWireNet.name}]`
              : hoveredWire.label}
          </div>
        )}
      </div>

      {/* Running Lock Notice OR Active Wiring Hint Banner */}
      {isSimRunning ? (
        <div
          data-sim-running-banner="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="lab-hud-glass absolute left-1/2 top-12 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-medium text-[var(--accent-light)] shadow-lg sm:top-3"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          <span>Simulation running · Pause to edit wiring</span>
          <button
            type="button"
            onClick={onPauseSimulation}
            className="rounded-full bg-[rgba(56,189,248,0.2)] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[rgba(56,189,248,0.35)]"
          >
            Pause
          </button>
        </div>
      ) : (
        draftWire && (
          <div
            className="lab-hud-glass pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full px-3.5 py-1 text-[11px] font-medium text-[var(--accent-light)] shadow-lg"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            Click destination pin to connect · Click bench to add bend · Esc / Right-click to cancel
          </div>
        )
      )}

      {/* Terminal Hover & Snap Precision Badge */}
      {hoveredPin &&
        (() => {
          const comp = components.find((c) => c.id === hoveredPin.componentId);
          const compName = comp ? COMPONENT_CATALOG[comp.typeId].shortName : '';
          const sx = hoveredPin.wx * viewport.zoom + viewport.panX;
          const sy = hoveredPin.wy * viewport.zoom + viewport.panY;
          return (
            <div
              data-pin-hover-badge="true"
              className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-md border border-[rgba(56,189,248,0.45)] bg-[rgba(7,15,28,0.92)] px-2 py-0.5 text-[10px] font-medium text-[#EAF4FF] shadow-lg backdrop-blur-sm"
              style={{
                left: `${sx}px`,
                top: `${sy - 12}px`,
                fontFamily: 'var(--font-mono)',
              }}
            >
              <span className="text-[#38BDF8]">{compName}</span>
              <span className="mx-1 text-slate-400">·</span>
              <span>{hoveredPin.label}</span>
              {draftWire && (
                <span
                  className={`ml-1.5 ${
                    hoveredPinIsValidTarget ? 'text-emerald-300' : 'text-red-300'
                  }`}
                >
                  {hoveredPinIsValidTarget ? '• Snap' : '• Invalid'}
                </span>
              )}
            </div>
          );
        })()}

      {/* Empty Bench Guidance */}
      {components.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4">
          <div className="max-w-md rounded-2xl border border-[rgba(186,230,253,0.12)] bg-[rgba(10,18,32,0.72)] px-6 py-5 text-center backdrop-blur-md">
            <p
              className="text-sm font-semibold tracking-tight text-[var(--text-main)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              2D Hardware Workbench Ready
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              Drag or click components above to place them, then click any pin to route colored jumper wires.
            </p>
            <div
              className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[var(--accent-light)]/80"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              <span>Click Pin: Wire</span>
              <span>·</span>
              <span>Scroll: Zoom</span>
              <span>·</span>
              <span>R: Rotate</span>
              <span>·</span>
              <span>Del: Remove</span>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Left Telemetry Status Pill */}
      <div
        className="lab-hud-glass pointer-events-none absolute bottom-3.5 left-3.5 hidden sm:flex items-center gap-3 rounded-lg px-3 py-1.5 text-[11px] text-[var(--text-secondary)]"
        style={{ fontFamily: 'var(--font-mono)' }}
      >
        <span>
          Parts: <strong className="text-[var(--text-main)]">{components.length}</strong>
        </span>
        <span aria-hidden="true" className="h-3 w-px bg-[rgba(186,230,253,0.16)]" />
        <span>
          Wires: <strong className="text-[var(--text-main)]">{wires.length}</strong>
        </span>
        <span aria-hidden="true" className="h-3 w-px bg-[rgba(186,230,253,0.16)]" />
        <span>
          Selected: <strong className="text-[var(--accent-light)]">{selectedLabel}</strong>
        </span>
        <span aria-hidden="true" className="h-3 w-px bg-[rgba(186,230,253,0.16)]" />
        <span>{gridSnap ? 'Snap: 2.54mm' : 'Snap: Free'}</span>
      </div>

      {/* Bottom-Right Viewport Zoom & Fit Controls */}
      <div
        className="lab-hud-glass absolute bottom-3.5 right-3.5 flex items-center gap-0.5 rounded-lg p-1"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => handleStepZoom(1 / 1.18)}
          title="Zoom Out"
          aria-label="Zoom out"
          className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)]"
        >
          <MagnifyingGlassMinus size={15} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleResetZoom}
          title="Reset Zoom to 100%"
          className="min-w-[48px] rounded-md px-2 py-1 text-center text-xs font-medium text-[var(--text-main)] transition-colors hover:bg-[rgba(186,230,253,0.08)]"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          {Math.round(viewport.zoom * 100)}%
        </button>

        <button
          type="button"
          onClick={() => handleStepZoom(1.18)}
          title="Zoom In"
          aria-label="Zoom in"
          className="rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)]"
        >
          <MagnifyingGlassPlus size={15} aria-hidden="true" />
        </button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[rgba(186,230,253,0.14)]" />

        <button
          type="button"
          onClick={handleFitView}
          title="Fit Workspace to View"
          aria-label="Fit workspace to view"
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--accent-light)] transition-colors hover:bg-[rgba(56,189,248,0.14)]"
        >
          <CornersOut size={14} aria-hidden="true" />
          <span className="hidden sm:inline">Fit</span>
        </button>
      </div>

      {/* Collapsible Behavioral Simulation Monitor (Top-Left) */}
      <SimulationPanel
        simState={simState}
        components={components}
        onSetPinMode={onSetPinMode}
        onTogglePinDigital={onTogglePinDigital}
        onSetPinPwm={onSetPinPwm}
        onSetPinAnalog={onSetPinAnalog}
        onSetButtonPressed={onSetButtonPressed}
        onSetUltrasonic={onSetUltrasonic}
        onSetFlame={onSetFlame}
        onSetDht11={onSetDht11}
      />

      {/* Collapsible Circuit Net & Topology Inspector (Top-Right) */}
      <CircuitInspectorPanel
        analysis={analysis}
        activeNetId={activeNet?.id ?? null}
        isOpen={isInspectorOpen}
        onOpenChange={onInspectorOpenChange}
        onHighlightNet={onHighlightInspectorNet}
        onSelectWireFromNet={(wireId) => onSelectWire(wireId)}
      />
    </div>
  );
}

export { screenToWorld };
