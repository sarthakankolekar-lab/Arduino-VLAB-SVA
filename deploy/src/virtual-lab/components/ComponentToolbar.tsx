import { useRef, useState } from 'react';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  Copy,
  GridFour,
  LineSegment,
  Trash,
} from '@phosphor-icons/react';
import {
  CATEGORIES,
  COMPONENT_CATALOG,
  TOOLBAR_ORDER,
  WIRE_COLOR_ORDER,
  WIRE_COLORS,
} from '../catalog';
import type {
  ComponentCategory,
  ComponentTypeId,
  PlacedComponent,
  ResistorOhms,
  Wire,
  WireColorId,
} from '../types';
import { HardwareArtwork } from './HardwareArtwork';

interface ComponentToolbarProps {
  selectedComponents: PlacedComponent[];
  selectedWire: Wire | null;
  activeWireColor: WireColorId;
  totalCount: number;
  wireCount: number;
  canUndo: boolean;
  canRedo: boolean;
  gridSnap: boolean;
  onStartToolbarDrag: (typeId: ComponentTypeId, clientX: number, clientY: number) => void;
  onQuickPlace: (typeId: ComponentTypeId) => void;
  onRotateSelected: () => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onSetResistorVariant: (id: string, variant: ResistorOhms) => void;
  onSetLedColor: (id: string, nextTypeId: ComponentTypeId) => void;
  onSelectWireColor: (color: WireColorId) => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleGridSnap: () => void;
  onClearAll: () => void;
}

const THUMB_MAX_W = 54;
const THUMB_MAX_H = 34;

const LED_SWATCHES: Array<{ typeId: ComponentTypeId; color: string; label: string }> = [
  { typeId: 'led-red', color: '#EF4444', label: 'Red' },
  { typeId: 'led-green', color: '#22C55E', label: 'Green' },
  { typeId: 'led-blue', color: '#3B82F6', label: 'Blue' },
  { typeId: 'led-yellow', color: '#FACC15', label: 'Yellow' },
];

export function ComponentToolbar({
  selectedComponents,
  selectedWire,
  activeWireColor,
  totalCount,
  wireCount,
  canUndo,
  canRedo,
  gridSnap,
  onStartToolbarDrag,
  onQuickPlace,
  onRotateSelected,
  onDuplicateSelected,
  onDeleteSelected,
  onSetResistorVariant,
  onSetLedColor,
  onSelectWireColor,
  onUndo,
  onRedo,
  onToggleGridSnap,
  onClearAll,
}: ComponentToolbarProps) {
  const [activeCategory, setActiveCategory] = useState<ComponentCategory>('all');
  const dragStartRef = useRef<{
    typeId: ComponentTypeId;
    pointerId: number;
    pointerType: string;
    x: number;
    y: number;
    startedDrag: boolean;
  } | null>(null);

  const visibleIds = TOOLBAR_ORDER.filter((id) => {
    if (activeCategory === 'all') return true;
    return COMPONENT_CATALOG[id].category === activeCategory;
  });

  const hasComponentSelection = selectedComponents.length > 0;
  const canDelete = hasComponentSelection || selectedWire !== null;
  const displayWireColor = selectedWire ? selectedWire.color : activeWireColor;
  const singleSelected = selectedComponents.length === 1 ? selectedComponents[0] : null;
  const isSingleResistor = singleSelected?.typeId === 'resistor';
  const isSingleLed = singleSelected?.typeId.startsWith('led-') ?? false;

  const handleItemPointerDown = (
    typeId: ComponentTypeId,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture unavailable
    }
    dragStartRef.current = {
      typeId,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      x: e.clientX,
      y: e.clientY,
      startedDrag: false,
    };
  };

  const handleItemPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStartRef.current;
    if (!start || start.startedDrag || start.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const threshold = start.pointerType === 'touch' ? 10 : 6;
    if (dist > threshold) {
      start.startedDrag = true;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if already released
      }
      onStartToolbarDrag(start.typeId, e.clientX, e.clientY);
      dragStartRef.current = null;
    }
  };

  const handleItemPointerUp = (
    typeId: ComponentTypeId,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    dragStartRef.current = null;
    if (!start.startedDrag) {
      onQuickPlace(typeId);
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleItemPointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStartRef.current;
    if (start && start.pointerId === e.pointerId) {
      dragStartRef.current = null;
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handleItemKeyDown = (
    typeId: ComponentTypeId,
    e: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onQuickPlace(typeId);
    }
  };

  return (
    <section
      aria-label="Component toolbar and workbench controls"
      className="lab-toolbar-glass relative z-30 shrink-0 select-none"
    >
      {/* Top Action & Category Bar */}
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 border-b border-[rgba(186,230,253,0.08)] px-3 py-1.5 sm:px-5">
        {/* Category Tabs */}
        <div role="tablist" aria-label="Component categories" className="flex items-center gap-1 overflow-x-auto">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.id)}
                className={[
                  'whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-interactive)]',
                  active
                    ? 'bg-[rgba(56,189,248,0.14)] text-[var(--accent-light)] border border-[rgba(56,189,248,0.32)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)] hover:bg-[rgba(186,230,253,0.06)] border border-transparent',
                ].join(' ')}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Editing, Wire Colour & Bench Actions */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          {/* Wire Colour Selector */}
          <div
            role="group"
            aria-label={selectedWire ? 'Change selected wire colour' : 'Active jumper wire colour'}
            className="mr-1 flex items-center gap-1.5 rounded-md border border-[rgba(186,230,253,0.14)] bg-[rgba(16,36,61,0.45)] px-2 py-1"
          >
            <LineSegment
              size={13}
              aria-hidden="true"
              className="shrink-0 text-[var(--accent-interactive)]"
            />
            <span
              className="hidden lg:inline text-[10px] font-medium uppercase tracking-wider text-[var(--text-secondary)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              Wire
            </span>
            <div className="flex items-center gap-1.5">
              {WIRE_COLOR_ORDER.map((colorId) => {
                const c = WIRE_COLORS[colorId];
                const active = displayWireColor === colorId;
                return (
                  <button
                    key={colorId}
                    type="button"
                    data-wire-color={colorId}
                    aria-label={`${selectedWire ? 'Recolor wire to' : 'Select'} ${c.label} wire`}
                    aria-pressed={active}
                    title={`${c.label} jumper wire`}
                    onClick={() => onSelectWireColor(colorId)}
                    className={[
                      'h-3.5 w-3.5 rounded-full border border-white/25 transition-transform',
                      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-interactive)]',
                      active
                        ? 'scale-125 ring-2 ring-[var(--accent-light)] ring-offset-1 ring-offset-[#091220]'
                        : 'opacity-80 hover:scale-110 hover:opacity-100',
                    ].join(' ')}
                    style={{ backgroundColor: c.swatch }}
                  />
                );
              })}
            </div>
          </div>

          {/* Contextual Variant Controls */}
          {isSingleResistor && singleSelected && (
            <div className="mr-1 flex items-center gap-1 rounded-md border border-[rgba(56,189,248,0.22)] bg-[rgba(16,36,61,0.5)] px-1.5 py-0.5">
              <span
                className="text-[10px] font-medium text-[var(--text-secondary)]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                Ω
              </span>
              {(['220', '1k', '10k'] as ResistorOhms[]).map((ohm) => {
                const active = (singleSelected.variant ?? '220') === ohm;
                return (
                  <button
                    key={ohm}
                    type="button"
                    onClick={() => onSetResistorVariant(singleSelected.id, ohm)}
                    className={[
                      'rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors',
                      active
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]',
                    ].join(' ')}
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {ohm}
                  </button>
                );
              })}
            </div>
          )}

          {isSingleLed && singleSelected && (
            <div className="mr-1 flex items-center gap-1.5 rounded-md border border-[rgba(56,189,248,0.22)] bg-[rgba(16,36,61,0.5)] px-2 py-1">
              {LED_SWATCHES.map((sw) => {
                const active = singleSelected.typeId === sw.typeId;
                return (
                  <button
                    key={sw.typeId}
                    type="button"
                    title={`Switch to ${sw.label} LED`}
                    aria-label={`Switch to ${sw.label} LED`}
                    onClick={() => onSetLedColor(singleSelected.id, sw.typeId)}
                    className={[
                      'h-3.5 w-3.5 rounded-full transition-transform',
                      active ? 'scale-125 ring-2 ring-[var(--accent-light)]' : 'opacity-70 hover:opacity-100',
                    ].join(' ')}
                    style={{ backgroundColor: sw.color }}
                  />
                );
              })}
            </div>
          )}

          <button
            type="button"
            disabled={!hasComponentSelection}
            onClick={onRotateSelected}
            title="Rotate 90° (R)"
            className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowClockwise size={14} aria-hidden="true" />
            <span className="hidden md:inline">Rotate</span>
          </button>

          <button
            type="button"
            disabled={!hasComponentSelection}
            onClick={onDuplicateSelected}
            title="Duplicate (Ctrl+D)"
            className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Copy size={14} aria-hidden="true" />
            <span className="hidden md:inline">Duplicate</span>
          </button>

          <button
            type="button"
            disabled={!canDelete}
            onClick={onDeleteSelected}
            title="Delete (Del)"
            className="inline-flex items-center gap-1 rounded-md border border-transparent px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[rgba(239,68,68,0.14)] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Trash size={14} aria-hidden="true" />
            <span className="hidden md:inline">Delete</span>
          </button>

          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[rgba(186,230,253,0.14)]" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="inline-flex items-center rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowCounterClockwise size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            className="inline-flex items-center rounded-md p-1.5 text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowClockwise size={14} aria-hidden="true" className="-scale-x-100" />
          </button>

          <button
            type="button"
            aria-pressed={gridSnap}
            onClick={onToggleGridSnap}
            title="Toggle 2.54mm Grid & Breadboard Snapping"
            className={[
              'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium transition-colors',
              gridSnap
                ? 'border-[rgba(56,189,248,0.35)] bg-[rgba(56,189,248,0.12)] text-[var(--accent-light)]'
                : 'border-transparent text-[var(--text-secondary)] hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)]',
            ].join(' ')}
          >
            <GridFour size={14} aria-hidden="true" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          <button
            type="button"
            disabled={totalCount === 0 && wireCount === 0}
            onClick={onClearAll}
            title="Clear Workbench"
            className="rounded-md px-2 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[rgba(239,68,68,0.12)] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-35"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Component Tray (Drag-and-Drop or Click-to-Place) */}
      <div className="lab-tray-scroll mx-auto flex max-w-[1600px] items-stretch gap-2 overflow-x-auto px-3 py-2 sm:px-5">
        {visibleIds.map((typeId) => {
          const def = COMPONENT_CATALOG[typeId];
          const scale = Math.min(THUMB_MAX_W / def.width, THUMB_MAX_H / def.height, 1);

          return (
            <button
              key={typeId}
              type="button"
              data-toolbar-component={typeId}
              onPointerDown={(e) => handleItemPointerDown(typeId, e)}
              onPointerMove={handleItemPointerMove}
              onPointerUp={(e) => handleItemPointerUp(typeId, e)}
              onPointerCancel={handleItemPointerCancel}
              onKeyDown={(e) => handleItemKeyDown(typeId, e)}
              title={`Drag or click to place ${def.name}`}
              className="group flex min-w-[84px] shrink-0 cursor-grab touch-pan-x select-none flex-col items-center justify-between rounded-lg border border-[rgba(186,230,253,0.09)] bg-[rgba(16,36,61,0.34)] px-2 py-1.5 transition-all duration-150 hover:border-[rgba(56,189,248,0.42)] hover:bg-[rgba(16,36,61,0.68)] active:cursor-grabbing active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-interactive)]"
            >
              <div className="flex h-[38px] w-[60px] items-center justify-center overflow-hidden">
                <div
                  className="pointer-events-none flex shrink-0 items-center justify-center transition-transform duration-150 group-hover:scale-105"
                  style={{
                    width: def.width,
                    height: def.height,
                    transform: `scale(${scale})`,
                    transformOrigin: 'center center',
                  }}
                >
                  <HardwareArtwork typeId={typeId} isThumbnail />
                </div>
              </div>
              <span className="mt-1 whitespace-nowrap text-[11px] font-medium tracking-tight text-[var(--text-secondary)] group-hover:text-[var(--text-main)]">
                {def.shortName}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
