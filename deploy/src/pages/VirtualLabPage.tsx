import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import '../styles/virtual-lab.css';
import { COMPONENT_CATALOG, GRID_PITCH } from '../virtual-lab/catalog';
import { analyzeCircuit } from '../virtual-lab/connectivity';
import { ComponentToolbar } from '../virtual-lab/components/ComponentToolbar';
import { FirmwareDrawer } from '../virtual-lab/components/firmware/FirmwareDrawer';
import { HardwareArtwork } from '../virtual-lab/components/HardwareArtwork';
import { findBreadboardSnap } from '../virtual-lab/geometry';
import { SimulationToolbar } from '../virtual-lab/components/SimulationToolbar';
import { screenToWorld, WorkbenchCanvas } from '../virtual-lab/components/WorkbenchCanvas';
import { stopBuzzerAudio, syncBuzzerAudio } from '../virtual-lab/simulation/BuzzerAudio';
import {
  AvrBackendAdapter,
  extractAvrInputsFromCircuit,
} from '../virtual-lab/simulation/avr/AvrBackendAdapter';
import type {
  FirmwareErrorInfo,
  FirmwareLoadMetadata,
  FirmwareUiState,
  LoadedFirmwareMeta,
} from '../virtual-lab/simulation/avr/FirmwareTypes';
import {
  verifyCircuitAndSketch,
  type CircuitVerificationResult,
} from '../virtual-lab/simulation/avr/CircuitVerifier';
import { compileArduinoSketch } from '../virtual-lab/simulation/avr/CompilerClient';
import {
  loadSketchDraftFromStorage,
  sanitizeSketchFileName,
  saveSketchDraftToStorage,
  type CompiledFirmwareArtifact,
  type CompileSketchResult,
  type EditorDiagnostic,
  type SketchDocument,
  type SketchPendingAction,
  type SketchValidationError,
} from '../virtual-lab/simulation/avr/SketchTypes';
import { createStarterSketchDocument } from '../virtual-lab/simulation/avr/editor/starterSketch';
import { IntelHexError, parseIntelHex } from '../virtual-lab/simulation/avr/IntelHexLoader';
import type { AvrLoadSummary } from '../virtual-lab/simulation/avr/AvrWorkerTypes';
import {
  analogWritePin,
  digitalWritePin,
  setAnalogInputPin,
  setPinMode,
} from '../virtual-lab/simulation/PinController';
import {
  DEFAULT_BEHAVIORAL_BACKEND,
  evaluateSimulationStep,
} from '../virtual-lab/simulation/SimulationEngine';
import type { HardwareBackendAdapter } from '../virtual-lab/simulation/SimulationTypes';
import {
  buildPresetPinStates,
  createDefaultInputs,
  createInitialSimulationState,
  resetSimulationState,
  SIMULATION_PRESETS,
} from '../virtual-lab/simulation/SimulationState';
import type {
  ArduinoPinMode,
  SimulationPresetDefinition,
  SimulationState,
} from '../virtual-lab/simulation/SimulationTypes';
import { INITIAL_LAB_STATE, labReducer } from '../virtual-lab/store';
import type {
  BreadboardSnapResult,
  ComponentTypeId,
  DraftWire,
  ResistorOhms,
  WireColorId,
  WireEndpoint,
  WirePoint,
} from '../virtual-lab/types';

interface DragGhost {
  typeId: ComponentTypeId;
  clientX: number;
  clientY: number;
  snappedClientX?: number;
  snappedClientY?: number;
  snapResult?: BreadboardSnapResult | null;
}

export function VirtualLabPage() {
  const [state, dispatch] = useReducer(labReducer, INITIAL_LAB_STATE);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [dragGhost, setDragGhost] = useState<DragGhost | null>(null);
  const [draftWire, setDraftWire] = useState<DraftWire | null>(null);
  const [highlightedNetId, setHighlightedNetId] = useState<string | null>(null);
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulationState(),
  );
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [firmwareState, setFirmwareState] = useState<FirmwareUiState>({
    isDrawerOpen: false,
    isLoading: false,
    activeFirmware: null,
    error: null,
  });
  const firmwareStateRef = useRef(firmwareState);
  firmwareStateRef.current = firmwareState;
  const [sketchDoc, setSketchDoc] = useState<SketchDocument>(() => {
    const draft = loadSketchDraftFromStorage();
    if (draft) {
      return {
        id: `sketch-restored-${Date.now()}`,
        fileName: draft.fileName,
        code: draft.code,
        lastSavedCode: draft.lastSavedCode,
        language: 'arduino-cpp',
        sourceOrigin: draft.sourceOrigin,
        updatedAtIso: draft.updatedAtIso,
      };
    }
    return createStarterSketchDocument();
  });
  const sketchDocRef = useRef(sketchDoc);
  sketchDocRef.current = sketchDoc;
  const [sketchDiagnostics, setSketchDiagnostics] = useState<EditorDiagnostic[]>([]);
  const [sketchValidationError, setSketchValidationError] =
    useState<SketchValidationError | null>(null);
  const [pendingSketchAction, setPendingSketchAction] =
    useState<SketchPendingAction>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  const [verificationResult, setVerificationResult] =
    useState<CircuitVerificationResult | null>(null);
  const [compileResult, setCompileResult] = useState<CompileSketchResult | null>(null);
  const [retainedArtifact, setRetainedArtifact] =
    useState<CompiledFirmwareArtifact | null>(null);
  const [verifiedSnapshotKey, setVerifiedSnapshotKey] = useState<string | null>(null);
  const [lastAttemptSnapshotKey, setLastAttemptSnapshotKey] = useState<string | null>(null);
  const compileRequestSeqRef = useRef(0);
  const currentCircuitFingerprint = useMemo(
    () => JSON.stringify({ c: state.components, w: state.wires }),
    [state.components, state.wires],
  );
  const currentSnapshotKey = `${sketchDoc.code}\n---\n${currentCircuitFingerprint}`;
  const isVerificationStale = Boolean(
    verifiedSnapshotKey !== null && verifiedSnapshotKey !== currentSnapshotKey,
  );
  const isPendingReverifyBanner = Boolean(
    isVerificationStale && lastAttemptSnapshotKey !== currentSnapshotKey,
  );
  const isSimulationUnlocked = Boolean(
    firmwareState.activeFirmware &&
      !firmwareState.error &&
      !firmwareState.isLoading &&
      verificationResult?.ok &&
      compileResult?.ok &&
      verifiedSnapshotKey !== null &&
      verifiedSnapshotKey === currentSnapshotKey,
  );
  const isSimulationUnlockedRef = useRef(isSimulationUnlocked);
  isSimulationUnlockedRef.current = isSimulationUnlocked;
  const compileStateRef = useRef({
    isCompiling: false,
    verificationResult: null as CircuitVerificationResult | null,
    compileResult: null as CompileSketchResult | null,
    retainedArtifact: null as CompiledFirmwareArtifact | null,
    isSimulationUnlocked: false,
    isVerificationStale: false,
  });
  compileStateRef.current = {
    isCompiling,
    verificationResult,
    compileResult,
    retainedArtifact,
    isSimulationUnlocked,
    isVerificationStale,
  };
  const compileAbortRef = useRef<AbortController | null>(null);
  const sketchFileHandleRef = useRef<{
    name: string;
    createWritable: () => Promise<{
      write: (data: string) => Promise<void>;
      close: () => Promise<void>;
    }>;
  } | null>(null);
  const avrAdapterRef = useRef<AvrBackendAdapter | null>(null);
  const pauseIfRunning = useCallback(() => {
    setSimState((prev) => {
      if (prev.status === 'running') {
        if (prev.backendKind === 'avr') {
          avrAdapterRef.current?.pause();
        }
        return { ...prev, status: 'paused' };
      }
      return prev;
    });
  }, []);
  const quickPlaceCountRef = useRef(0);
  const initializedCenterRef = useRef(false);

  // Center world origin (0, 0) in the workbench viewport on initial mount
  useEffect(() => {
    if (initializedCenterRef.current) return;
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      initializedCenterRef.current = true;
      dispatch({
        type: 'SET_VIEWPORT',
        viewport: { panX: rect.width / 2, panY: rect.height / 2, zoom: 1 },
      });
    }
  }, []);

  const viewportRef = useRef(state.viewport);
  viewportRef.current = state.viewport;

  const isToolbarDragging = dragGhost !== null;
  const dragGhostRef = useRef<DragGhost | null>(null);
  dragGhostRef.current = dragGhost;

  useEffect(() => {
    if (!isToolbarDragging) return;

    const prevOverscroll = document.documentElement.style.overscrollBehaviorY;
    const prevTouchAction = document.body.style.touchAction;
    document.documentElement.style.overscrollBehaviorY = 'none';
    document.body.style.touchAction = 'none';

    const computeGhostSnap = (clientX: number, clientY: number, typeId: ComponentTypeId) => {
      const el = canvasRef.current;
      if (!el) return { snapResult: null, snappedClientX: clientX, snappedClientY: clientY };
      const rect = el.getBoundingClientRect();
      const insideCanvas =
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom;
      if (!insideCanvas) return { snapResult: null, snappedClientX: clientX, snappedClientY: clientY };

      const vp = viewportRef.current;
      const world = screenToWorld(clientX, clientY, rect, vp);
      const snapResult = findBreadboardSnap(
        { id: 'toolbar-ghost', typeId, x: world.x, y: world.y, rotation: 0 },
        latestCircuitRef.current.components,
      );
      if (!snapResult) return { snapResult: null, snappedClientX: clientX, snappedClientY: clientY };

      return {
        snapResult,
        snappedClientX: rect.left + snapResult.x * vp.zoom + vp.panX,
        snappedClientY: rect.top + snapResult.y * vp.zoom + vp.panY,
      };
    };

    const handleMove = (e: PointerEvent) => {
      if (e.cancelable) e.preventDefault();
      setDragGhost((prev) => {
        if (!prev) return null;
        const snap = computeGhostSnap(e.clientX, e.clientY, prev.typeId);
        return {
          ...prev,
          clientX: e.clientX,
          clientY: e.clientY,
          ...snap,
        };
      });
    };

    const handleUp = (e: PointerEvent) => {
      const activeGhost = dragGhostRef.current;
      const el = canvasRef.current;
      if (activeGhost && el) {
        const rect = el.getBoundingClientRect();
        const insideCanvas =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom;

        if (insideCanvas) {
          const snap = computeGhostSnap(e.clientX, e.clientY, activeGhost.typeId);
          if (snap.snapResult && !snap.snapResult.isValid) {
            setDragGhost(null);
            return;
          }
          const world = screenToWorld(e.clientX, e.clientY, rect, viewportRef.current);
          dispatch({
            type: 'ADD_COMPONENT',
            typeId: activeGhost.typeId,
            x: snap.snapResult ? snap.snapResult.x : world.x,
            y: snap.snapResult ? snap.snapResult.y : world.y,
          });
        }
      }
      setDragGhost(null);
    };

    const handleCancel = () => {
      setDragGhost(null);
    };

    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    window.addEventListener('blur', handleCancel);

    return () => {
      document.documentElement.style.overscrollBehaviorY = prevOverscroll;
      document.body.style.touchAction = prevTouchAction;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
      window.removeEventListener('blur', handleCancel);
    };
  }, [isToolbarDragging]);

  // Cancel incomplete wire on global right-click without opening context menu
  useEffect(() => {
    if (!draftWire) return;
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      setDraftWire(null);
    };
    window.addEventListener('contextmenu', handleContextMenu);
    return () => window.removeEventListener('contextmenu', handleContextMenu);
  }, [draftWire]);

  // Keyboard shortcuts for components and wires
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mod = e.metaKey || e.ctrlKey;

      if (e.key === 'Escape') {
        if (dragGhost) {
          setDragGhost(null);
        } else if (draftWire) {
          setDraftWire(null);
        } else {
          dispatch({ type: 'SELECT_COMPONENT', id: null });
        }
        return;
      }

      if ((e.key === 'r' || e.key === 'R') && !mod && !draftWire) {
        e.preventDefault();
        pauseIfRunning();
        dispatch({ type: 'ROTATE_SELECTED', deltaDeg: e.shiftKey ? -90 : 90 });
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (draftWire) {
          setDraftWire(null);
          return;
        }
        e.preventDefault();
        pauseIfRunning();
        dispatch({ type: 'DELETE_SELECTED' });
        return;
      }

      if (mod && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        pauseIfRunning();
        dispatch({ type: 'DUPLICATE_SELECTED' });
        return;
      }

      if (mod && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        dispatch({ type: 'SELECT_ALL' });
        return;
      }

      if (mod && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        setDraftWire(null);
        pauseIfRunning();
        dispatch({ type: e.shiftKey ? 'REDO' : 'UNDO' });
        return;
      }

      if (mod && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        setDraftWire(null);
        pauseIfRunning();
        dispatch({ type: 'REDO' });
        return;
      }

      if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown'
      ) {
        const step = e.shiftKey ? GRID_PITCH * 2 : GRID_PITCH;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        if (state.selectedIds.length > 0) {
          e.preventDefault();
          pauseIfRunning();
          dispatch({ type: 'NUDGE_SELECTED', dx, dy });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dragGhost, draftWire, state.selectedIds.length, pauseIfRunning]);

  const handleQuickPlace = useCallback((typeId: ComponentTypeId) => {
    pauseIfRunning();
    const el = canvasRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const center = screenToWorld(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      rect,
      viewportRef.current,
    );
    const staggerIdx = quickPlaceCountRef.current % 6;
    quickPlaceCountRef.current += 1;
    const offset = (staggerIdx - 2) * GRID_PITCH * 2;
    dispatch({
      type: 'ADD_COMPONENT',
      typeId,
      x: center.x + offset,
      y: center.y + offset * 0.5,
    });
  }, []);

  const handleStartToolbarDrag = useCallback(
    (typeId: ComponentTypeId, clientX: number, clientY: number) => {
      pauseIfRunning();
      setDraftWire(null);
      setDragGhost({ typeId, clientX, clientY });
    },
    [pauseIfRunning],
  );

  const handleSelectWireColor = useCallback((color: WireColorId) => {
    dispatch({ type: 'SET_ACTIVE_WIRE_COLOR', color });
    setDraftWire((prev) => (prev ? { ...prev, color } : null));
  }, []);

  const handleStartDraftWire = useCallback(
    (from: WireEndpoint, cursorWorld: WirePoint) => {
      dispatch({ type: 'SELECT_COMPONENT', id: null });
      setDraftWire({
        from,
        color: state.activeWireColor,
        waypoints: [],
        cursorWorld,
      });
    },
    [state.activeWireColor],
  );

  const handleMoveDraftCursor = useCallback((cursorWorld: WirePoint) => {
    setDraftWire((prev) => (prev ? { ...prev, cursorWorld } : null));
  }, []);

  const handleAddDraftWaypoint = useCallback((point: WirePoint) => {
    setDraftWire((prev) =>
      prev ? { ...prev, waypoints: [...prev.waypoints, point] } : null,
    );
  }, []);

  const handleCompleteDraftWire = useCallback(
    (to: WireEndpoint) => {
      if (!draftWire) return;
      dispatch({
        type: 'ADD_WIRE',
        from: draftWire.from,
        to,
        color: draftWire.color,
        waypoints: draftWire.waypoints,
      });
      setDraftWire(null);
    },
    [draftWire],
  );

  const analysis = useMemo(
    () => analyzeCircuit(state.components, state.wires),
    [state.components, state.wires],
  );

  const latestCircuitRef = useRef({
    components: state.components,
    wires: state.wires,
    analysis,
  });
  latestCircuitRef.current = {
    components: state.components,
    wires: state.wires,
    analysis,
  };

  const getOrCreateAvrAdapter = useCallback((): AvrBackendAdapter => {
    if (!avrAdapterRef.current) {
      avrAdapterRef.current = new AvrBackendAdapter({
        mode: 'worker',
      });
    }
    const adapter = avrAdapterRef.current;
    adapter.setCallbacks({
      onAsyncUpdate: () => {
        const cur = latestCircuitRef.current;
        setSimState((prev) => {
          if (prev.backendKind !== 'avr') return prev;
          return evaluateSimulationStep(
            cur.components,
            cur.wires,
            cur.analysis,
            prev,
            false,
            adapter,
          );
        });
      },
      onRuntimeError: (message, code) => {
        setFirmwareState((prev) => ({
          ...prev,
          isLoading: false,
          error: { code: code ?? 'AVR_RUNTIME_ERROR', message },
        }));
        const cur = latestCircuitRef.current;
        setSimState((prev) => {
          if (prev.backendKind !== 'avr') return prev;
          return evaluateSimulationStep(
            cur.components,
            cur.wires,
            cur.analysis,
            { ...prev, status: 'error', backendNote: `AVR Fault: ${message}` },
            false,
            adapter,
          );
        });
      },
    });
    return adapter;
  }, []);

  const getActiveBackend = useCallback(
    (kind: 'behavioral' | 'avr'): HardwareBackendAdapter => {
      if (kind === 'avr') {
        return getOrCreateAvrAdapter();
      }
      return DEFAULT_BEHAVIORAL_BACKEND;
    },
    [getOrCreateAvrAdapter],
  );

  // Re-evaluate simulation states whenever circuit layout changes; pause AVR worker on edit to prevent stale wiring runs
  useEffect(() => {
    setSimState((prev) => {
      const stillHasPresetArduino =
        prev.activePresetId &&
        state.components.some((c) => c.id.startsWith('preset-uno-'));
      let nextStatus = prev.status;
      if (prev.backendKind === 'avr' && prev.status === 'running') {
        avrAdapterRef.current?.pause();
        nextStatus = 'paused';
      }
      const base: SimulationState = {
        ...prev,
        status: nextStatus,
        activePresetId: stillHasPresetArduino ? prev.activePresetId : null,
        presetBannerText: stillHasPresetArduino ? prev.presetBannerText : null,
      };
      return evaluateSimulationStep(
        state.components,
        state.wires,
        analysis,
        base,
        false,
        getActiveBackend(base.backendKind),
      );
    });
  }, [state.components, state.wires, analysis, getActiveBackend]);

  // Deterministic tick interval while behavioral simulation is running (AVR runs asynchronously in Web Worker)
  useEffect(() => {
    if (simState.status !== 'running' || simState.backendKind !== 'behavioral') return;
    const id = window.setInterval(() => {
      setSimState((prev) => {
        if (prev.status !== 'running' || prev.backendKind !== 'behavioral') return prev;
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          prev,
          true,
          DEFAULT_BEHAVIORAL_BACKEND,
        );
      });
    }, simState.tickIntervalMs);
    return () => window.clearInterval(id);
  }, [simState.status, simState.backendKind, simState.tickIntervalMs, state.components, state.wires, analysis]);

  // Optional piezo buzzer Web Audio (muted by default; stops on pause/stop/unmount)
  useEffect(() => {
    const activeBuzzer = Object.values(simState.componentStates).find(
      (s) => s.type === 'buzzer' && s.isActive,
    );
    syncBuzzerAudio(
      simState.status === 'running' && Boolean(activeBuzzer),
      activeBuzzer && activeBuzzer.type === 'buzzer' ? activeBuzzer.frequencyHz : 0,
      simState.audioMuted,
    );
  }, [simState.status, simState.componentStates, simState.audioMuted]);

  useEffect(() => {
    return () => {
      stopBuzzerAudio();
      avrAdapterRef.current?.dispose();
      avrAdapterRef.current = null;
    };
  }, []);

  const simStateRef = useRef(simState);
  simStateRef.current = simState;

  const handleLoadFirmware = useCallback(
    async (
      hexText: string,
      metadata: FirmwareLoadMetadata = { name: 'AVR Firmware', source: 'hex-upload' },
    ): Promise<AvrLoadSummary> => {
      stopBuzzerAudio();
      avrAdapterRef.current?.pause();
      setDraftWire(null);

      try {
        parseIntelHex(hexText);
      } catch (err) {
        const errorInfo: FirmwareErrorInfo =
          err instanceof IntelHexError
            ? { code: err.code, message: err.message, lineNumber: err.lineNumber }
            : {
                code: 'INVALID_HEX',
                message: err instanceof Error ? err.message : 'Invalid Intel HEX firmware.',
              };
        setFirmwareState((prev) => ({
          ...prev,
          isLoading: false,
          error: errorInfo,
        }));
        throw err;
      }

      setFirmwareState((prev) => ({
        ...prev,
        isLoading: true,
        error: null,
      }));

      const adapter = getOrCreateAvrAdapter();
      try {
        const summary = await adapter.loadFirmwareHex(hexText);
        const loadedMeta: LoadedFirmwareMeta = {
          id: `fw-${Date.now()}`,
          name: metadata.name,
          source: metadata.source,
          byteLength: summary.byteLength,
          highestAddress: summary.highestAddress,
          recordCount: summary.recordCount,
          loadedAtIso: new Date().toISOString(),
        };
        setFirmwareState((prev) => ({
          ...prev,
          isLoading: false,
          activeFirmware: loadedMeta,
          error: null,
        }));

        const cur = latestCircuitRef.current;
        setSimState((prev) =>
          evaluateSimulationStep(
            cur.components,
            cur.wires,
            cur.analysis,
            {
              ...prev,
              backendKind: 'avr',
              status: 'stopped',
              tickCount: 0,
              elapsedMs: 0,
              avrCycles: 0,
              activePresetId: null,
              presetBannerText: `${metadata.name} (ATmega328P @ 16 MHz)`,
              inputs: { ...prev.inputs, pressedButtons: {} },
            },
            false,
            adapter,
          ),
        );
        return summary;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load AVR firmware.';
        const superseded =
          message === 'Superseded by newer firmware load request.' ||
          message === 'Firmware load cancelled cleanly by unload.';
        if (!superseded) {
          setFirmwareState((prev) => ({
            ...prev,
            isLoading: false,
            error: {
              code: err instanceof IntelHexError ? err.code : 'AVR_LOAD_ERROR',
              message,
              lineNumber: err instanceof IntelHexError ? err.lineNumber : undefined,
            },
          }));
        }
        throw err;
      }
    },
    [getOrCreateAvrAdapter],
  );

  const handleUnloadFirmware = useCallback(() => {
    stopBuzzerAudio();
    avrAdapterRef.current?.pause();
    avrAdapterRef.current?.unloadFirmware();
    setFirmwareState((prev) => ({
      ...prev,
      isLoading: false,
      activeFirmware: null,
      error: null,
    }));
    const cur = latestCircuitRef.current;
    setSimState((prev) =>
      evaluateSimulationStep(
        cur.components,
        cur.wires,
        cur.analysis,
        {
          ...resetSimulationState(
            {
              ...prev,
              backendKind: 'behavioral',
              activePresetId: null,
              presetBannerText: null,
            },
            SIMULATION_PRESETS,
          ),
        },
        false,
        DEFAULT_BEHAVIORAL_BACKEND,
      ),
    );
  }, []);

  // Persist sketch draft cleanly to localStorage so code survives drawer close or page reload
  useEffect(() => {
    const timer = window.setTimeout(() => {
      saveSketchDraftToStorage({
        fileName: sketchDoc.fileName,
        code: sketchDoc.code,
        lastSavedCode: sketchDoc.lastSavedCode,
        sourceOrigin: sketchDoc.sourceOrigin,
        updatedAtIso: sketchDoc.updatedAtIso,
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [sketchDoc]);

  const applyPendingSketchAction = useCallback(
    (action: Exclude<SketchPendingAction, null>) => {
      sketchFileHandleRef.current = null;
      setSketchDiagnostics([]);
      setSketchValidationError(null);
      if (action.kind === 'new') {
        const blank = 'void setup() {\n  \n}\n\nvoid loop() {\n  \n}\n';
        setSketchDoc({
          id: `sketch-${Date.now()}`,
          fileName: 'Untitled.ino',
          code: blank,
          lastSavedCode: blank,
          language: 'arduino-cpp',
          sourceOrigin: 'starter',
          updatedAtIso: new Date().toISOString(),
        });
      } else if (action.kind === 'reset') {
        setSketchDoc(createStarterSketchDocument());
      } else {
        const cleanName = sanitizeSketchFileName(action.fileName);
        setSketchDoc({
          id: `sketch-${Date.now()}`,
          fileName: cleanName,
          code: action.code,
          lastSavedCode: action.code,
          language: 'arduino-cpp',
          sourceOrigin: 'opened-file',
          updatedAtIso: new Date().toISOString(),
        });
      }
    },
    [],
  );

  const downloadSketchFallback = useCallback((fileName: string, code: string) => {
    const cleanName = sanitizeSketchFileName(fileName);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = cleanName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, []);

  const handleSaveSketch = useCallback(async () => {
    const cur = sketchDocRef.current;
    const nowIso = new Date().toISOString();
    if (sketchFileHandleRef.current) {
      try {
        const writable = await sketchFileHandleRef.current.createWritable();
        await writable.write(cur.code);
        await writable.close();
      } catch {
        // Fall back to browser draft storage if handle permission lapsed
      }
    }
    const nextDoc: SketchDocument = {
      ...cur,
      lastSavedCode: cur.code,
      updatedAtIso: nowIso,
    };
    setSketchDoc(nextDoc);
    saveSketchDraftToStorage({
      fileName: nextDoc.fileName,
      code: nextDoc.code,
      lastSavedCode: nextDoc.lastSavedCode,
      sourceOrigin: nextDoc.sourceOrigin,
      updatedAtIso: nowIso,
    });
  }, []);

  const handleSaveSketchAs = useCallback(async () => {
    const cur = sketchDocRef.current;
    const cleanName = sanitizeSketchFileName(cur.fileName);
    const nowIso = new Date().toISOString();
    const picker = (
      window as unknown as {
        showSaveFilePicker?: (opts: unknown) => Promise<{
          name: string;
          createWritable: () => Promise<{
            write: (data: string) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      }
    ).showSaveFilePicker;

    let savedName = cleanName;
    if (typeof picker === 'function') {
      try {
        const handle = await picker({
          suggestedName: cleanName,
          types: [
            {
              description: 'Arduino Sketch',
              accept: { 'text/plain': ['.ino'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(cur.code);
        await writable.close();
        sketchFileHandleRef.current = handle;
        savedName = sanitizeSketchFileName(handle.name);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        downloadSketchFallback(cleanName, cur.code);
      }
    } else {
      downloadSketchFallback(cleanName, cur.code);
    }

    const nextDoc: SketchDocument = {
      ...cur,
      fileName: savedName,
      lastSavedCode: cur.code,
      updatedAtIso: nowIso,
    };
    setSketchDoc(nextDoc);
    saveSketchDraftToStorage({
      fileName: nextDoc.fileName,
      code: nextDoc.code,
      lastSavedCode: nextDoc.lastSavedCode,
      sourceOrigin: nextDoc.sourceOrigin,
      updatedAtIso: nowIso,
    });
  }, [downloadSketchFallback]);

  const handleRequestNewSketch = useCallback(() => {
    setSketchValidationError(null);
    const cur = sketchDocRef.current;
    if (cur.code !== cur.lastSavedCode) {
      setPendingSketchAction({ kind: 'new' });
      return;
    }
    applyPendingSketchAction({ kind: 'new' });
  }, [applyPendingSketchAction]);

  const handleRequestResetTemplate = useCallback(() => {
    setSketchValidationError(null);
    const cur = sketchDocRef.current;
    if (cur.code !== cur.lastSavedCode) {
      setPendingSketchAction({ kind: 'reset' });
      return;
    }
    applyPendingSketchAction({ kind: 'reset' });
  }, [applyPendingSketchAction]);

  const handleRequestOpenSketch = useCallback(
    (fileName: string, code: string) => {
      setSketchValidationError(null);
      const cur = sketchDocRef.current;
      if (cur.code !== cur.lastSavedCode) {
        setPendingSketchAction({ kind: 'open', fileName, code });
        return;
      }
      applyPendingSketchAction({ kind: 'open', fileName, code });
    },
    [applyPendingSketchAction],
  );

  const handleVerifyAndCompile = useCallback(async () => {
    compileAbortRef.current?.abort();
    const ac = new AbortController();
    compileAbortRef.current = ac;
    const mySeq = ++compileRequestSeqRef.current;

    const curSketch = sketchDocRef.current;
    const curCircuit = latestCircuitRef.current;
    const snapshotKeyAtStart = `${curSketch.code}\n---\n${JSON.stringify({
      c: curCircuit.components,
      w: curCircuit.wires,
    })}`;

    // Stage 1: Circuit Verification
    setLastAttemptSnapshotKey(snapshotKeyAtStart);
    const verif = verifyCircuitAndSketch(
      curSketch.code,
      curCircuit.components,
      curCircuit.wires,
      curCircuit.analysis,
    );
    setVerificationResult(verif);

    if (!verif.ok) {
      setCompileResult(null);
      setSketchDiagnostics(
        verif.errors
          .filter((issue) => typeof issue.line === 'number')
          .map((issue) => ({
            line: issue.line!,
            column: 1,
            severity: 'error',
            message: `${issue.title}: ${issue.message}`,
          })),
      );
      setIsCompiling(false);
      return {
        ok: false,
        errorCode: 'CIRCUIT_VERIFICATION_FAILED',
        message: verif.errors[0]?.message ?? 'Circuit verification failed.',
        durationMs: 0,
        diagnostics: [],
        stdout: '',
        stderr: '',
      } as CompileSketchResult;
    }

    // Stage 2: Hosted Arduino CLI Compilation
    setIsCompiling(true);
    setCompileResult(null);
    setSketchDiagnostics([]);

    try {
      const result = await compileArduinoSketch(
        {
          fileName: curSketch.fileName,
          code: curSketch.code,
          fqbn: 'arduino:avr:uno',
        },
        ac.signal,
      );
      if (ac.signal.aborted || compileRequestSeqRef.current !== mySeq) {
        return;
      }

      // Guard against stale async compile results if sketch or circuit changed mid-flight
      const liveCircuit = latestCircuitRef.current;
      const liveSnapshotKey = `${sketchDocRef.current.code}\n---\n${JSON.stringify({
        c: liveCircuit.components,
        w: liveCircuit.wires,
      })}`;
      if (liveSnapshotKey !== snapshotKeyAtStart) {
        setIsCompiling(false);
        return;
      }

      setCompileResult(result);
      setSketchDiagnostics(result.diagnostics ?? []);

      if (!result.ok || !result.hex) {
        setIsCompiling(false);
        return result;
      }

      const parsed = parseIntelHex(result.hex);
      const artifact: CompiledFirmwareArtifact = {
        sketchName: curSketch.fileName,
        hexFileName: result.hexFileName ?? `${curSketch.fileName}.hex`,
        hex: result.hex,
        byteLength: parsed.byteLength,
        highestAddress: parsed.highestAddress,
        recordCount: parsed.recordCount,
        programBytes: result.programBytes,
        maxProgramBytes: result.maxProgramBytes ?? 32256,
        durationMs: result.durationMs,
        compiledAtIso: new Date().toISOString(),
      };
      setRetainedArtifact(artifact);

      // Stage 3: Internal Firmware Loading into AVR Worker
      try {
        await handleLoadFirmware(result.hex, {
          name: artifact.hexFileName,
          source: 'compiled-sketch',
        });
      } catch {
        setIsCompiling(false);
        setVerifiedSnapshotKey(null);
        return result;
      }

      // Re-check staleness after async Worker load
      const afterLoadCircuit = latestCircuitRef.current;
      const afterLoadKey = `${sketchDocRef.current.code}\n---\n${JSON.stringify({
        c: afterLoadCircuit.components,
        w: afterLoadCircuit.wires,
      })}`;
      if (compileRequestSeqRef.current !== mySeq || afterLoadKey !== snapshotKeyAtStart) {
        setIsCompiling(false);
        setVerifiedSnapshotKey(null);
        return result;
      }

      // Stage 4: Unlock Simulation
      setVerifiedSnapshotKey(snapshotKeyAtStart);
      setIsCompiling(false);
      return result;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setIsCompiling(false);
      const fallback: CompileSketchResult = {
        ok: false,
        errorCode: 'COMPILE_FAILED',
        message: err instanceof Error ? err.message : 'Unexpected compilation error.',
        durationMs: 0,
        diagnostics: [],
        stdout: '',
        stderr: '',
      };
      setCompileResult(fallback);
      return fallback;
    }
  }, [handleLoadFirmware]);

  // Pause active AVR simulation immediately if circuit or code becomes stale
  useEffect(() => {
    if (isVerificationStale && simState.status === 'running') {
      avrAdapterRef.current?.pause();
      setSimState((prev) =>
        prev.status === 'running' ? { ...prev, status: 'paused' } : prev,
      );
    }
  }, [isVerificationStale, simState.status]);

  // Typed harness bridge for Phase 5B/5C AVR integration testing
  useEffect(() => {
    const api = {
      loadFirmwareHex: (hex: string, label = 'AVR Firmware') =>
        handleLoadFirmware(hex, { name: label, source: 'hex-upload' }),
      unloadFirmware: handleUnloadFirmware,
      openFirmwareDrawer: () => {
        setIsInspectorOpen(false);
        setFirmwareState((prev) => ({ ...prev, isDrawerOpen: true }));
      },
      closeFirmwareDrawer: () =>
        setFirmwareState((prev) => ({ ...prev, isDrawerOpen: false })),
      getFirmwareState: () => firmwareStateRef.current,
      getSketchState: () => ({
        doc: sketchDocRef.current,
        isDirty: sketchDocRef.current.code !== sketchDocRef.current.lastSavedCode,
        isCompiling: compileStateRef.current.isCompiling,
        verificationResult: compileStateRef.current.verificationResult,
        compileResult: compileStateRef.current.compileResult,
        retainedArtifact: compileStateRef.current.retainedArtifact,
        isSimulationUnlocked: compileStateRef.current.isSimulationUnlocked,
        isVerificationStale: compileStateRef.current.isVerificationStale,
      }),
      compileSketch: handleVerifyAndCompile,
      verifyAndCompile: handleVerifyAndCompile,
      setSketchDiagnostics,
      setBackend: (kind: 'behavioral' | 'avr') => {
        if (kind === 'behavioral') {
          avrAdapterRef.current?.pause();
        }
        const backend = getActiveBackend(kind);
        const cur = latestCircuitRef.current;
        setSimState((prev) =>
          evaluateSimulationStep(
            cur.components,
            cur.wires,
            cur.analysis,
            { ...prev, backendKind: kind, status: 'stopped', elapsedMs: 0, avrCycles: 0 },
            false,
            backend,
          ),
        );
      },
      loadCircuit: (components: typeof state.components, wires: typeof state.wires) => {
        setDraftWire(null);
        setHighlightedNetId(null);
        dispatch({ type: 'LOAD_PRESET_CIRCUIT', components, wires });
        const el = canvasRef.current;
        if (el) {
          const rect = el.getBoundingClientRect();
          dispatch({
            type: 'SET_VIEWPORT',
            viewport: {
              panX: rect.width / 2 + 12,
              panY: rect.height / 2 + 18,
              zoom: rect.width < 760 ? 0.55 : 0.95,
            },
          });
        }
      },
      getSimState: () => simStateRef.current,
    };
    (window as unknown as { __arduinoVirtualLabAvr?: typeof api }).__arduinoVirtualLabAvr = api;
    return () => {
      delete (window as unknown as { __arduinoVirtualLabAvr?: typeof api }).__arduinoVirtualLabAvr;
    };
  }, [handleLoadFirmware, handleUnloadFirmware, getActiveBackend]);

  const handleLoadPreset = useCallback((preset: SimulationPresetDefinition) => {
    stopBuzzerAudio();
    compileAbortRef.current?.abort();
    compileRequestSeqRef.current += 1;
    avrAdapterRef.current?.pause();
    avrAdapterRef.current?.unloadFirmware();
    setFirmwareState((prev) => ({
      ...prev,
      isDrawerOpen: true,
      isLoading: false,
      activeFirmware: null,
      error: null,
    }));
    setIsInspectorOpen(false);
    setVerificationResult(null);
    setCompileResult(null);
    setRetainedArtifact(null);
    setVerifiedSnapshotKey(null);
    setLastAttemptSnapshotKey(null);
    setSketchDiagnostics([]);
    if (preset.sketchCode) {
      const now = new Date().toISOString();
      setSketchDoc({
        id: `template-${preset.id}-${Date.now()}`,
        fileName: preset.sketchFileName ?? `${preset.id}.ino`,
        code: preset.sketchCode,
        lastSavedCode: preset.sketchCode,
        language: 'arduino-cpp',
        sourceOrigin: 'starter',
        updatedAtIso: now,
      });
    }
    setDraftWire(null);
    setHighlightedNetId(null);
    dispatch({
      type: 'LOAD_PRESET_CIRCUIT',
      components: preset.components,
      wires: preset.wires,
    });
    const el = canvasRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      dispatch({
        type: 'SET_VIEWPORT',
        viewport: {
          panX: rect.width / 2 + 12,
          panY: rect.height / 2 + 18,
          zoom: rect.width < 760 ? 0.55 : 0.95,
        },
      });
    }
    const presetAnalysis = analyzeCircuit(preset.components, preset.wires);
    const avr = getOrCreateAvrAdapter();
    setSimState((prev) =>
      evaluateSimulationStep(
        preset.components,
        preset.wires,
        presetAnalysis,
        {
          ...prev,
          backendKind: 'avr',
          status: 'stopped',
          tickCount: 0,
          elapsedMs: 0,
          avrCycles: 0,
          activePresetId: preset.id,
          presetBannerText: preset.disclaimer,
          pins: buildPresetPinStates(preset),
          inputs: createDefaultInputs(),
          backendNote: 'Template loaded. Click Verify & Compile to unlock simulation.',
        },
        false,
        avr,
      ),
    );
  }, [getOrCreateAvrAdapter]);

  const handleStartSim = useCallback(() => {
    if (!isSimulationUnlockedRef.current) return;
    setDraftWire(null);
    setSimState((prev) => {
      const hasShort = analysis.diagnostics.some((d) => d.code === 'short-circuit');
      const backend = getActiveBackend(prev.backendKind);
      if (prev.backendKind === 'avr') {
        const avr = backend as AvrBackendAdapter;
        if (!avr.hasLoadedFirmware()) {
          return {
            ...prev,
            status: 'error',
            backendNote: 'Load compiled .hex firmware before starting AVR execution.',
          };
        }
        if (!hasShort) {
          avr.start();
        }
      }
      return evaluateSimulationStep(
        state.components,
        state.wires,
        analysis,
        { ...prev, status: hasShort ? 'error' : 'running' },
        prev.backendKind === 'behavioral' ? !hasShort : false,
        backend,
      );
    });
  }, [state.components, state.wires, analysis, getActiveBackend]);

  const handlePauseSim = useCallback(() => {
    setSimState((prev) => {
      if (prev.status !== 'running') return prev;
      if (prev.backendKind === 'avr') {
        avrAdapterRef.current?.pause();
      }
      return { ...prev, status: 'paused' };
    });
  }, []);

  const handleResumeSim = useCallback(() => {
    setDraftWire(null);
    setSimState((prev) => {
      const hasShort = analysis.diagnostics.some((d) => d.code === 'short-circuit');
      if (prev.backendKind === 'avr' && !hasShort) {
        avrAdapterRef.current?.resume();
      }
      return { ...prev, status: hasShort ? 'error' : 'running' };
    });
  }, [analysis]);

  const handleStepSim = useCallback(() => {
    if (!isSimulationUnlockedRef.current) return;
    setDraftWire(null);
    if (simStateRef.current.backendKind === 'avr') {
      const avr = getOrCreateAvrAdapter();
      const cur = latestCircuitRef.current;
      const curSim = simStateRef.current;
      const inputs = extractAvrInputsFromCircuit(
        cur.components,
        curSim.pinSignals,
        curSim.pins,
        avr.getLatestSnapshot(),
        cur.analysis,
        curSim.inputs,
      );
      void avr.step(16_000, inputs).then(() => {
        const nextCur = latestCircuitRef.current;
        setSimState((prev) =>
          evaluateSimulationStep(
            nextCur.components,
            nextCur.wires,
            nextCur.analysis,
            { ...prev, status: prev.status === 'error' ? 'error' : 'paused' },
            false,
            avr,
          ),
        );
      });
      return;
    }

    setSimState((prev) =>
      evaluateSimulationStep(
        state.components,
        state.wires,
        analysis,
        { ...prev, status: prev.status === 'error' ? 'error' : 'paused' },
        true,
        DEFAULT_BEHAVIORAL_BACKEND,
      ),
    );
  }, [state.components, state.wires, analysis, getOrCreateAvrAdapter]);

  const handleResetSim = useCallback(() => {
    stopBuzzerAudio();
    setFirmwareState((prev) => (prev.error ? { ...prev, error: null } : prev));
    setSimState((prev) => {
      const backend = getActiveBackend(prev.backendKind);
      if (prev.backendKind === 'avr') {
        backend.reset();
      }
      const reset = resetSimulationState(prev, SIMULATION_PRESETS);
      return evaluateSimulationStep(
        state.components,
        state.wires,
        analysis,
        reset,
        false,
        backend,
      );
    });
  }, [state.components, state.wires, analysis, getActiveBackend]);

  const handleToggleMute = useCallback(() => {
    setSimState((prev) => ({ ...prev, audioMuted: !prev.audioMuted }));
  }, []);

  const handleSetPinMode = useCallback(
    (pinId: string, mode: ArduinoPinMode) => {
      setSimState((prev) => {
        if (prev.backendKind === 'avr') return prev;
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          { ...prev, pins: setPinMode(prev.pins, pinId, mode) },
          false,
        );
      });
    },
    [state.components, state.wires, analysis],
  );

  const handleTogglePinDigital = useCallback(
    (pinId: string) => {
      setSimState((prev) => {
        if (prev.backendKind === 'avr') return prev;
        const cur = prev.pins[pinId];
        if (!cur) return prev;
        const nextVal: 0 | 1 = cur.digitalValue === 1 ? 0 : 1;
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          { ...prev, pins: digitalWritePin(prev.pins, pinId, nextVal) },
          false,
        );
      });
    },
    [state.components, state.wires, analysis],
  );

  const handleSetPinPwm = useCallback(
    (pinId: string, value: number) => {
      setSimState((prev) => {
        if (prev.backendKind === 'avr') return prev;
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          { ...prev, pins: analogWritePin(prev.pins, pinId, value) },
          false,
        );
      });
    },
    [state.components, state.wires, analysis],
  );

  const handleSetPinAnalog = useCallback(
    (pinId: string, value: number) => {
      setSimState((prev) => {
        if (prev.backendKind === 'avr') return prev;
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          { ...prev, pins: setAnalogInputPin(prev.pins, pinId, value) },
          false,
        );
      });
    },
    [state.components, state.wires, analysis],
  );

  const handleSetButtonPressed = useCallback(
    (componentId: string, pressed: boolean) => {
      setSimState((prev) =>
        evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          {
            ...prev,
            inputs: {
              ...prev.inputs,
              pressedButtons: { ...prev.inputs.pressedButtons, [componentId]: pressed },
            },
          },
          false,
          getActiveBackend(prev.backendKind),
        ),
      );
    },
    [state.components, state.wires, analysis, getActiveBackend],
  );

  const handleSetUltrasonic = useCallback(
    (componentId: string, patch: { distanceCm?: number; minCm?: number; maxCm?: number }) => {
      setSimState((prev) => {
        const existing = prev.inputs.ultrasonicById[componentId] ?? {
          distanceCm: 48,
          minCm: 2,
          maxCm: 400,
        };
        const updated = { ...existing, ...patch };
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          {
            ...prev,
            inputs: {
              ...prev.inputs,
              ultrasonicById: { ...prev.inputs.ultrasonicById, [componentId]: updated },
            },
          },
          false,
          getActiveBackend(prev.backendKind),
        );
      });
    },
    [state.components, state.wires, analysis, getActiveBackend],
  );

  const handleSetFlame = useCallback(
    (componentId: string, patch: { flameDetected?: boolean; analogLevel?: number }) => {
      setSimState((prev) => {
        const existing = prev.inputs.flameById[componentId] ?? {
          flameDetected: false,
          analogLevel: 940,
        };
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          {
            ...prev,
            inputs: {
              ...prev.inputs,
              flameById: {
                ...prev.inputs.flameById,
                [componentId]: { ...existing, ...patch },
              },
            },
          },
          false,
          getActiveBackend(prev.backendKind),
        );
      });
    },
    [state.components, state.wires, analysis, getActiveBackend],
  );

  const handleSetDht11 = useCallback(
    (componentId: string, patch: { temperatureC?: number; humidityPct?: number }) => {
      setSimState((prev) => {
        const existing = prev.inputs.dht11ById[componentId] ?? {
          temperatureC: 24,
          humidityPct: 48,
        };
        return evaluateSimulationStep(
          state.components,
          state.wires,
          analysis,
          {
            ...prev,
            inputs: {
              ...prev.inputs,
              dht11ById: {
                ...prev.inputs.dht11ById,
                [componentId]: { ...existing, ...patch },
              },
            },
          },
          false,
          getActiveBackend(prev.backendKind),
        );
      });
    },
    [state.components, state.wires, analysis, getActiveBackend],
  );

  const selectedComponents = state.components.filter((c) =>
    state.selectedIds.includes(c.id),
  );
  const selectedWire = state.selectedWireId
    ? state.wires.find((w) => w.id === state.selectedWireId) ?? null
    : null;
  const hasUnsavedUserCircuit =
    state.components.length > 0 &&
    !state.components.every((c) => c.id.startsWith('preset-'));

  return (
    <main className="flex h-[calc(100dvh-4rem)] flex-col overflow-hidden overscroll-y-contain">
      <ComponentToolbar
        selectedComponents={selectedComponents}
        selectedWire={selectedWire}
        activeWireColor={state.activeWireColor}
        totalCount={state.components.length}
        wireCount={state.wires.length}
        canUndo={state.past.length > 0}
        canRedo={state.future.length > 0}
        gridSnap={state.gridSnap}
        onStartToolbarDrag={handleStartToolbarDrag}
        onQuickPlace={handleQuickPlace}
        onRotateSelected={() => {
          pauseIfRunning();
          dispatch({ type: 'ROTATE_SELECTED', deltaDeg: 90 });
        }}
        onDuplicateSelected={() => {
          pauseIfRunning();
          dispatch({ type: 'DUPLICATE_SELECTED' });
        }}
        onDeleteSelected={() => {
          pauseIfRunning();
          dispatch({ type: 'DELETE_SELECTED' });
        }}
        onSetResistorVariant={(id: string, variant: ResistorOhms) => {
          pauseIfRunning();
          dispatch({ type: 'SET_RESISTOR_VARIANT', id, variant });
        }}
        onSetLedColor={(id: string, nextTypeId: ComponentTypeId) => {
          pauseIfRunning();
          dispatch({ type: 'SET_LED_COLOR', id, nextTypeId });
        }}
        onSelectWireColor={handleSelectWireColor}
        onUndo={() => {
          setDraftWire(null);
          setHighlightedNetId(null);
          pauseIfRunning();
          dispatch({ type: 'UNDO' });
        }}
        onRedo={() => {
          setDraftWire(null);
          setHighlightedNetId(null);
          pauseIfRunning();
          dispatch({ type: 'REDO' });
        }}
        onToggleGridSnap={() => dispatch({ type: 'TOGGLE_GRID_SNAP' })}
        onClearAll={() => {
          setDraftWire(null);
          setHighlightedNetId(null);
          stopBuzzerAudio();
          avrAdapterRef.current?.pause();
          avrAdapterRef.current?.unloadFirmware();
          setFirmwareState((prev) => ({
            ...prev,
            isLoading: false,
            activeFirmware: null,
            error: null,
          }));
          setSimState(createInitialSimulationState());
          dispatch({ type: 'CLEAR_ALL' });
        }}
      />

      <SimulationToolbar
        status={simState.status}
        backendKind={simState.backendKind}
        elapsedMs={simState.elapsedMs}
        activePresetId={simState.activePresetId}
        presetBannerText={simState.presetBannerText}
        audioMuted={simState.audioMuted}
        hasBenchCircuit={state.components.length > 0}
        hasUnsavedUserCircuit={hasUnsavedUserCircuit}
        activeFirmwareName={firmwareState.activeFirmware?.name ?? null}
        activeSketchName={sketchDoc.fileName}
        isSimulationUnlocked={isSimulationUnlocked}
        isVerificationStale={isVerificationStale}
        isFirmwareDrawerOpen={firmwareState.isDrawerOpen}
        onToggleFirmwareDrawer={() => {
          setFirmwareState((prev) => {
            const nextOpen = !prev.isDrawerOpen;
            if (nextOpen) setIsInspectorOpen(false);
            return { ...prev, isDrawerOpen: nextOpen };
          });
        }}
        onStart={handleStartSim}
        onPause={handlePauseSim}
        onResume={handleResumeSim}
        onStep={handleStepSim}
        onReset={handleResetSim}
        onToggleMute={handleToggleMute}
        onLoadPreset={handleLoadPreset}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <WorkbenchCanvas
          canvasRef={canvasRef}
          components={state.components}
          wires={state.wires}
          analysis={analysis}
          simState={simState}
          inspectorNetId={highlightedNetId}
          isInspectorOpen={isInspectorOpen}
          onInspectorOpenChange={(open) => {
            setIsInspectorOpen(open);
            if (open) {
              setFirmwareState((prev) => ({ ...prev, isDrawerOpen: false }));
            }
          }}
          selectedIds={state.selectedIds}
          selectedWireId={state.selectedWireId}
          draftWire={draftWire}
          viewport={state.viewport}
          gridSnap={state.gridSnap}
          externalGhostActive={dragGhost !== null}
          externalSnapPreview={dragGhost?.snapResult ?? null}
          onHighlightInspectorNet={setHighlightedNetId}
          onPauseSimulation={handlePauseSim}
          onSetPinMode={handleSetPinMode}
          onTogglePinDigital={handleTogglePinDigital}
          onSetPinPwm={handleSetPinPwm}
          onSetPinAnalog={handleSetPinAnalog}
          onSetButtonPressed={handleSetButtonPressed}
          onSetUltrasonic={handleSetUltrasonic}
          onSetFlame={handleSetFlame}
          onSetDht11={handleSetDht11}
          onSelectComponent={(id, additive) => {
            if (id === null) setHighlightedNetId(null);
            dispatch({ type: 'SELECT_COMPONENT', id, additive });
          }}
          onSelectWire={(id) => {
            if (id === null) setHighlightedNetId(null);
            dispatch({ type: 'SELECT_WIRE', id });
          }}
          onBeginDragSnapshot={() => dispatch({ type: 'BEGIN_DRAG_SNAPSHOT' })}
          onMoveComponents={(updates) => dispatch({ type: 'MOVE_COMPONENTS', updates })}
          onRotateSelected={() => dispatch({ type: 'ROTATE_SELECTED', deltaDeg: 90 })}
          onStartDraftWire={handleStartDraftWire}
          onMoveDraftCursor={handleMoveDraftCursor}
          onAddDraftWaypoint={handleAddDraftWaypoint}
          onCompleteDraftWire={handleCompleteDraftWire}
          onCancelDraftWire={() => setDraftWire(null)}
          onInsertWaypoint={(wireId, index, point) =>
            dispatch({ type: 'INSERT_WIRE_WAYPOINT', wireId, index, point })
          }
          onMoveWaypoint={(wireId, index, point) =>
            dispatch({ type: 'MOVE_WIRE_WAYPOINT', wireId, index, point })
          }
          onRemoveWaypoint={(wireId, index) =>
            dispatch({ type: 'REMOVE_WIRE_WAYPOINT', wireId, index })
          }
          onSetViewport={(viewport) => dispatch({ type: 'SET_VIEWPORT', viewport })}
          onZoomAtPoint={(nextZoom, pivotX, pivotY) =>
            dispatch({ type: 'ZOOM_AT_POINT', nextZoom, pivotX, pivotY })
          }
        />

        <FirmwareDrawer
          firmwareState={firmwareState}
          onClose={() =>
            setFirmwareState((prev) => ({ ...prev, isDrawerOpen: false }))
          }
          sketchDoc={sketchDoc}
          sketchDiagnostics={sketchDiagnostics}
          sketchValidationError={sketchValidationError}
          pendingSketchAction={pendingSketchAction}
          isCompiling={isCompiling}
          verificationResult={verificationResult}
          compileResult={compileResult}
          isSimulationUnlocked={isSimulationUnlocked}
          isVerificationStale={isPendingReverifyBanner}
          staleReason={
            isPendingReverifyBanner
              ? 'Circuit or sketch changed after last verification. Verify & Compile again to unlock simulation.'
              : null
          }
          onSketchCodeChange={(nextCode) =>
            setSketchDoc((prev) => ({
              ...prev,
              code: nextCode,
              updatedAtIso: new Date().toISOString(),
            }))
          }
          onRequestNewSketch={handleRequestNewSketch}
          onRequestOpenSketch={handleRequestOpenSketch}
          onSaveSketch={() => void handleSaveSketch()}
          onSaveSketchAs={() => void handleSaveSketchAs()}
          onRequestResetTemplate={handleRequestResetTemplate}
          onConfirmSaveAndContinue={() => {
            const pending = pendingSketchAction;
            if (!pending) return;
            void handleSaveSketch().then(() => {
              applyPendingSketchAction(pending);
              setPendingSketchAction(null);
            });
          }}
          onConfirmDiscardAndContinue={() => {
            if (!pendingSketchAction) return;
            applyPendingSketchAction(pendingSketchAction);
            setPendingSketchAction(null);
          }}
          onCancelPendingSketchAction={() => setPendingSketchAction(null)}
          onSketchValidationError={setSketchValidationError}
          onClearSketchValidationError={() => setSketchValidationError(null)}
          onVerifyAndCompile={() => void handleVerifyAndCompile()}
        />
      </div>

      {/* Floating Drag Ghost while dragging from Toolbar */}
      {dragGhost &&
        (() => {
          const def = COMPONENT_CATALOG[dragGhost.typeId];
          const isInvalid = Boolean(dragGhost.snapResult && !dragGhost.snapResult.isValid);
          const gx = dragGhost.snappedClientX ?? dragGhost.clientX;
          const gy = dragGhost.snappedClientY ?? dragGhost.clientY;
          return (
            <div
              aria-hidden="true"
              data-toolbar-drag-ghost={isInvalid ? 'invalid' : 'valid'}
              className="pointer-events-none fixed z-50 opacity-85 transition-[left,top] duration-75 ease-out"
              style={{
                left: gx,
                top: gy,
                width: def.width,
                height: def.height,
                transform: `translate(-50%, -50%) scale(${state.viewport.zoom})`,
                filter: isInvalid
                  ? 'drop-shadow(0 16px 24px rgba(2, 6, 12, 0.8)) drop-shadow(0 0 14px rgba(239, 68, 68, 0.75))'
                  : 'drop-shadow(0 16px 24px rgba(2, 6, 12, 0.8)) drop-shadow(0 0 12px rgba(56, 189, 248, 0.45))',
              }}
            >
              <HardwareArtwork typeId={dragGhost.typeId} />
            </div>
          );
        })()}
    </main>
  );
}
