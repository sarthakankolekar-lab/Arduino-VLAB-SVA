import type {
  ComponentTypeId,
  PlacedComponent,
  ResistorOhms,
  ViewportState,
  Wire,
  WireColorId,
  WireEndpoint,
  WirePoint,
} from './types';
import { COMPONENT_CATALOG, GRID_PITCH } from './catalog';
import { findBreadboardSnap, snapToGrid } from './geometry';

export interface LabSnapshot {
  components: PlacedComponent[];
  wires: Wire[];
}

export interface LabState {
  components: PlacedComponent[];
  wires: Wire[];
  selectedIds: string[];
  selectedWireId: string | null;
  activeWireColor: WireColorId;
  viewport: ViewportState;
  gridSnap: boolean;
  past: LabSnapshot[];
  future: LabSnapshot[];
}

const MAX_HISTORY = 50;

export const INITIAL_LAB_STATE: LabState = {
  components: [],
  wires: [],
  selectedIds: [],
  selectedWireId: null,
  activeWireColor: 'red',
  viewport: { panX: 0, panY: 0, zoom: 1 },
  gridSnap: true,
  past: [],
  future: [],
};

let idCounter = 1;
export function createEntityId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

function pushHistory(
  state: LabState,
  nextComponents: PlacedComponent[],
  nextWires: Wire[] = state.wires,
): Pick<LabState, 'components' | 'wires' | 'past' | 'future'> {
  const nextPast = [
    ...state.past.slice(-(MAX_HISTORY - 1)),
    { components: state.components, wires: state.wires },
  ];
  return {
    components: nextComponents,
    wires: nextWires,
    past: nextPast,
    future: [],
  };
}

function sameEndpoint(a: WireEndpoint, b: WireEndpoint): boolean {
  return a.componentId === b.componentId && a.pinId === b.pinId;
}

export function isValidWireConnection(
  from: WireEndpoint,
  to: WireEndpoint,
  wires: Wire[],
): boolean {
  if (sameEndpoint(from, to)) return false;
  const duplicate = wires.some(
    (w) =>
      (sameEndpoint(w.from, from) && sameEndpoint(w.to, to)) ||
      (sameEndpoint(w.from, to) && sameEndpoint(w.to, from)),
  );
  return !duplicate;
}

export type LabAction =
  | {
      type: 'ADD_COMPONENT';
      typeId: ComponentTypeId;
      x: number;
      y: number;
      rotation?: number;
      variant?: ResistorOhms;
    }
  | { type: 'SELECT_COMPONENT'; id: string | null; additive?: boolean }
  | { type: 'SELECT_ALL' }
  | { type: 'BEGIN_DRAG_SNAPSHOT' }
  | {
      type: 'MOVE_COMPONENTS';
      updates: Array<{ id: string; x: number; y: number }>;
    }
  | { type: 'ROTATE_SELECTED'; deltaDeg?: number }
  | { type: 'DUPLICATE_SELECTED' }
  | { type: 'DELETE_SELECTED' }
  | { type: 'SET_RESISTOR_VARIANT'; id: string; variant: ResistorOhms }
  | { type: 'SET_LED_COLOR'; id: string; nextTypeId: ComponentTypeId }
  | { type: 'NUDGE_SELECTED'; dx: number; dy: number }
  | { type: 'SET_ACTIVE_WIRE_COLOR'; color: WireColorId }
  | {
      type: 'ADD_WIRE';
      from: WireEndpoint;
      to: WireEndpoint;
      color?: WireColorId;
      waypoints?: WirePoint[];
    }
  | { type: 'SELECT_WIRE'; id: string | null }
  | { type: 'RECOLOR_WIRE'; id: string; color: WireColorId }
  | { type: 'INSERT_WIRE_WAYPOINT'; wireId: string; index: number; point: WirePoint }
  | { type: 'MOVE_WIRE_WAYPOINT'; wireId: string; index: number; point: WirePoint }
  | { type: 'REMOVE_WIRE_WAYPOINT'; wireId: string; index: number }
  | { type: 'SET_VIEWPORT'; viewport: Partial<ViewportState> }
  | { type: 'ZOOM_AT_POINT'; nextZoom: number; pivotX: number; pivotY: number }
  | { type: 'TOGGLE_GRID_SNAP' }
  | { type: 'CLEAR_ALL' }
  | {
      type: 'LOAD_PRESET_CIRCUIT';
      components: PlacedComponent[];
      wires: Wire[];
    }
  | { type: 'UNDO' }
  | { type: 'REDO' };

function clampZoom(z: number): number {
  return Math.min(2.4, Math.max(0.35, Number(z.toFixed(3))));
}

export function labReducer(state: LabState, action: LabAction): LabState {
  switch (action.type) {
    case 'ADD_COMPONENT': {
      const def = COMPONENT_CATALOG[action.typeId];
      const id = createEntityId(action.typeId);
      const rotation = action.rotation ?? 0;

      const x = state.gridSnap ? snapToGrid(action.x, GRID_PITCH) : action.x;
      const y = state.gridSnap ? snapToGrid(action.y, GRID_PITCH) : action.y;

      const candidate: PlacedComponent = {
        id,
        typeId: action.typeId,
        x,
        y,
        rotation,
        ...(action.typeId === 'resistor' ? { variant: action.variant ?? '220' } : {}),
      };

      if (state.gridSnap && def.snapsToBreadboard) {
        const bbSnap = findBreadboardSnap(candidate, state.components);
        if (bbSnap?.isValid) {
          candidate.x = bbSnap.x;
          candidate.y = bbSnap.y;
        }
      }

      const nextComponents = [...state.components, candidate];
      return {
        ...state,
        ...pushHistory(state, nextComponents, state.wires),
        selectedIds: [id],
        selectedWireId: null,
      };
    }

    case 'SELECT_COMPONENT': {
      if (action.id === null) {
        if (state.selectedIds.length === 0 && state.selectedWireId === null) return state;
        return { ...state, selectedIds: [], selectedWireId: null };
      }
      if (action.additive) {
        const exists = state.selectedIds.includes(action.id);
        return {
          ...state,
          selectedIds: exists
            ? state.selectedIds.filter((s) => s !== action.id)
            : [...state.selectedIds, action.id],
          selectedWireId: null,
        };
      }
      return { ...state, selectedIds: [action.id], selectedWireId: null };
    }

    case 'SELECT_ALL': {
      return {
        ...state,
        selectedIds: state.components.map((c) => c.id),
        selectedWireId: null,
      };
    }

    case 'BEGIN_DRAG_SNAPSHOT': {
      const nextPast = [
        ...state.past.slice(-(MAX_HISTORY - 1)),
        { components: state.components, wires: state.wires },
      ];
      return {
        ...state,
        past: nextPast,
        future: [],
      };
    }

    case 'MOVE_COMPONENTS': {
      if (action.updates.length === 0) return state;
      const map = new Map(action.updates.map((u) => [u.id, u]));
      return {
        ...state,
        components: state.components.map((c) => {
          const upd = map.get(c.id);
          return upd ? { ...c, x: upd.x, y: upd.y } : c;
        }),
      };
    }

    case 'ROTATE_SELECTED': {
      if (state.selectedIds.length === 0) return state;
      const delta = action.deltaDeg ?? 90;
      const selectedSet = new Set(state.selectedIds);
      const nextComponents = state.components.map((c) => {
        if (!selectedSet.has(c.id)) return c;
        const nextRot = (((c.rotation + delta) % 360) + 360) % 360;
        const rotated = { ...c, rotation: nextRot };
        if (state.gridSnap && COMPONENT_CATALOG[c.typeId].snapsToBreadboard) {
          const bbSnap = findBreadboardSnap(rotated, state.components);
          if (bbSnap) {
            rotated.x = bbSnap.x;
            rotated.y = bbSnap.y;
          }
        }
        return rotated;
      });
      return {
        ...state,
        ...pushHistory(state, nextComponents, state.wires),
      };
    }

    case 'DUPLICATE_SELECTED': {
      if (state.selectedIds.length === 0) return state;
      const selectedSet = new Set(state.selectedIds);
      const idRemap = new Map<string, string>();
      const clones: PlacedComponent[] = [];
      const offset = GRID_PITCH * 2;

      for (const comp of state.components) {
        if (!selectedSet.has(comp.id)) continue;
        const newId = createEntityId(comp.typeId);
        idRemap.set(comp.id, newId);
        clones.push({
          ...comp,
          id: newId,
          x: comp.x + offset,
          y: comp.y + offset,
        });
      }
      if (clones.length === 0) return state;

      // Also duplicate any wires whose both endpoints belong to the duplicated selection
      const clonedWires: Wire[] = [];
      for (const wire of state.wires) {
        const mappedFrom = idRemap.get(wire.from.componentId);
        const mappedTo = idRemap.get(wire.to.componentId);
        if (mappedFrom && mappedTo) {
          clonedWires.push({
            ...wire,
            id: createEntityId('wire'),
            from: { componentId: mappedFrom, pinId: wire.from.pinId },
            to: { componentId: mappedTo, pinId: wire.to.pinId },
            waypoints: wire.waypoints.map((wp) => ({ x: wp.x + offset, y: wp.y + offset })),
          });
        }
      }

      return {
        ...state,
        ...pushHistory(state, [...state.components, ...clones], [...state.wires, ...clonedWires]),
        selectedIds: clones.map((c) => c.id),
        selectedWireId: null,
      };
    }

    case 'DELETE_SELECTED': {
      if (state.selectedWireId) {
        const nextWires = state.wires.filter((w) => w.id !== state.selectedWireId);
        return {
          ...state,
          ...pushHistory(state, state.components, nextWires),
          selectedWireId: null,
        };
      }

      if (state.selectedIds.length === 0) return state;
      const selectedSet = new Set(state.selectedIds);
      const nextComponents = state.components.filter((c) => !selectedSet.has(c.id));
      const nextWires = state.wires.filter(
        (w) => !selectedSet.has(w.from.componentId) && !selectedSet.has(w.to.componentId),
      );
      return {
        ...state,
        ...pushHistory(state, nextComponents, nextWires),
        selectedIds: [],
      };
    }

    case 'SET_RESISTOR_VARIANT': {
      const nextComponents = state.components.map((c) =>
        c.id === action.id ? { ...c, variant: action.variant } : c,
      );
      return {
        ...state,
        ...pushHistory(state, nextComponents, state.wires),
      };
    }

    case 'SET_LED_COLOR': {
      const nextComponents = state.components.map((c) =>
        c.id === action.id ? { ...c, typeId: action.nextTypeId } : c,
      );
      return {
        ...state,
        ...pushHistory(state, nextComponents, state.wires),
      };
    }

    case 'NUDGE_SELECTED': {
      if (state.selectedIds.length === 0) return state;
      const selectedSet = new Set(state.selectedIds);
      const nextComponents = state.components.map((c) =>
        selectedSet.has(c.id) ? { ...c, x: c.x + action.dx, y: c.y + action.dy } : c,
      );
      return {
        ...state,
        ...pushHistory(state, nextComponents, state.wires),
      };
    }

    case 'SET_ACTIVE_WIRE_COLOR': {
      if (state.selectedWireId) {
        const target = state.wires.find((w) => w.id === state.selectedWireId);
        if (target && target.color !== action.color) {
          const nextWires = state.wires.map((w) =>
            w.id === state.selectedWireId ? { ...w, color: action.color } : w,
          );
          return {
            ...state,
            activeWireColor: action.color,
            ...pushHistory(state, state.components, nextWires),
          };
        }
      }
      return { ...state, activeWireColor: action.color };
    }

    case 'ADD_WIRE': {
      if (!isValidWireConnection(action.from, action.to, state.wires)) {
        return state;
      }
      const newWire: Wire = {
        id: createEntityId('wire'),
        from: action.from,
        to: action.to,
        color: action.color ?? state.activeWireColor,
        waypoints: action.waypoints ?? [],
      };
      return {
        ...state,
        ...pushHistory(state, state.components, [...state.wires, newWire]),
        selectedIds: [],
        selectedWireId: null,
      };
    }

    case 'SELECT_WIRE': {
      return {
        ...state,
        selectedWireId: action.id,
        selectedIds: [],
      };
    }

    case 'RECOLOR_WIRE': {
      const nextWires = state.wires.map((w) =>
        w.id === action.id ? { ...w, color: action.color } : w,
      );
      return {
        ...state,
        activeWireColor: action.color,
        ...pushHistory(state, state.components, nextWires),
      };
    }

    case 'INSERT_WIRE_WAYPOINT': {
      const nextWires = state.wires.map((w) => {
        if (w.id !== action.wireId) return w;
        const copy = [...w.waypoints];
        copy.splice(action.index, 0, action.point);
        return { ...w, waypoints: copy };
      });
      return {
        ...state,
        ...pushHistory(state, state.components, nextWires),
      };
    }

    case 'MOVE_WIRE_WAYPOINT': {
      return {
        ...state,
        wires: state.wires.map((w) => {
          if (w.id !== action.wireId) return w;
          const copy = [...w.waypoints];
          if (action.index >= 0 && action.index < copy.length) {
            copy[action.index] = action.point;
          }
          return { ...w, waypoints: copy };
        }),
      };
    }

    case 'REMOVE_WIRE_WAYPOINT': {
      const nextWires = state.wires.map((w) => {
        if (w.id !== action.wireId) return w;
        return {
          ...w,
          waypoints: w.waypoints.filter((_, i) => i !== action.index),
        };
      });
      return {
        ...state,
        ...pushHistory(state, state.components, nextWires),
      };
    }

    case 'SET_VIEWPORT': {
      const nextZoom =
        action.viewport.zoom !== undefined
          ? clampZoom(action.viewport.zoom)
          : state.viewport.zoom;
      return {
        ...state,
        viewport: {
          panX: action.viewport.panX ?? state.viewport.panX,
          panY: action.viewport.panY ?? state.viewport.panY,
          zoom: nextZoom,
        },
      };
    }

    case 'ZOOM_AT_POINT': {
      const clamped = clampZoom(action.nextZoom);
      if (clamped === state.viewport.zoom) return state;
      const worldX = (action.pivotX - state.viewport.panX) / state.viewport.zoom;
      const worldY = (action.pivotY - state.viewport.panY) / state.viewport.zoom;
      return {
        ...state,
        viewport: {
          zoom: clamped,
          panX: action.pivotX - worldX * clamped,
          panY: action.pivotY - worldY * clamped,
        },
      };
    }

    case 'TOGGLE_GRID_SNAP': {
      return { ...state, gridSnap: !state.gridSnap };
    }

    case 'CLEAR_ALL': {
      if (state.components.length === 0 && state.wires.length === 0) return state;
      return {
        ...state,
        ...pushHistory(state, [], []),
        selectedIds: [],
        selectedWireId: null,
      };
    }

    case 'LOAD_PRESET_CIRCUIT': {
      const clonedComponents = action.components.map((c) => ({ ...c }));
      const clonedWires = action.wires.map((w) => ({
        ...w,
        from: { ...w.from },
        to: { ...w.to },
        waypoints: w.waypoints.map((p) => ({ ...p })),
      }));
      const nextHistory =
        state.components.length > 0 || state.wires.length > 0
          ? pushHistory(state, clonedComponents, clonedWires)
          : {
              components: clonedComponents,
              wires: clonedWires,
              past: state.past,
              future: [],
            };
      return {
        ...state,
        ...nextHistory,
        selectedIds: [],
        selectedWireId: null,
      };
    }

    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        ...state,
        components: previous.components,
        wires: previous.wires,
        selectedIds: [],
        selectedWireId: null,
        past: state.past.slice(0, -1),
        future: [
          { components: state.components, wires: state.wires },
          ...state.future.slice(0, MAX_HISTORY - 1),
        ],
      };
    }

    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        ...state,
        components: next.components,
        wires: next.wires,
        selectedIds: [],
        selectedWireId: null,
        past: [
          ...state.past.slice(-(MAX_HISTORY - 1)),
          { components: state.components, wires: state.wires },
        ],
        future: state.future.slice(1),
      };
    }

    default:
      return state;
  }
}
