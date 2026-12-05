import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Crosshair, X } from '@phosphor-icons/react';
import {
  BOARD_ASPECT_RATIO,
  BOARD_HOTSPOTS,
  BOARD_IMAGE_SRC,
  MAGNIFIER_ZOOM,
  type BoardHotspot,
} from '../data/boardHotspots';

gsap.registerPlugin(useGSAP);

interface InspectionCoords {
  /** Normalized board coordinates (0..1) */
  u: number;
  v: number;
}

interface OverlayGeometry {
  anchorX: number;
  anchorY: number;
  lensX: number;
  lensY: number;
  lineEndX: number;
  lineEndY: number;
  cardX: number;
  cardY: number;
}

const clamp = (val: number, min: number, max: number) =>
  Math.min(max, Math.max(min, val));

function useIsCoarseOrMobile() {
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia('(hover: none), (pointer: coarse)').matches;
      const narrow = window.innerWidth < 768;
      setIsCompact(coarse || narrow);
    };
    check();
    window.addEventListener('resize', check, { passive: true });
    return () => window.removeEventListener('resize', check);
  }, []);

  return isCompact;
}

export function ArduinoBoardExplorer() {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const lensImgRef = useRef<HTMLImageElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const anchorDotRef = useRef<SVGGElement>(null);
  const rimDotRef = useRef<SVGCircleElement>(null);

  const [activeHotspot, setActiveHotspot] = useState<BoardHotspot | null>(null);
  const [boardSize, setBoardSize] = useState({ width: 760, height: 543 });
  const [isMobileLayout, setIsMobileLayout] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const isCoarseOrMobile = useIsCoarseOrMobile();
  const activeHotspotRef = useRef<BoardHotspot | null>(null);
  activeHotspotRef.current = activeHotspot;
  const latestCoordsRef = useRef<InspectionCoords | null>(null);

  // Track board dimensions accurately across responsive breakpoints
  useEffect(() => {
    const updateViewport = () => {
      setIsMobileLayout(window.innerWidth < 768);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport, { passive: true });

    const el = boardRef.current;
    if (!el) return () => window.removeEventListener('resize', updateViewport);

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setBoardSize({ width, height });
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  const lensSize = isMobileLayout
    ? 144
    : boardSize.width < 620
      ? 168
      : 204;
  const lensRadius = lensSize / 2;
  const cardWidth = 286;
  const cardHeightEstimate = 152;

  // QuickTo refs for ultra-smooth 60fps optical tracking
  const quickRefs = useRef<{
    boardRotX?: gsap.QuickToFunc;
    boardRotY?: gsap.QuickToFunc;
    boardMoveX?: gsap.QuickToFunc;
    lensX?: gsap.QuickToFunc;
    lensY?: gsap.QuickToFunc;
    imgX?: gsap.QuickToFunc;
    imgY?: gsap.QuickToFunc;
  }>({});

  // Ambient floating + entrance + pointer parallax setup
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add(
        {
          reduceMotion: '(prefers-reduced-motion: reduce)',
          canHover: '(hover: hover) and (pointer: fine)',
        },
        (context) => {
          const { reduceMotion, canHover } = context.conditions ?? {};
          const boardEl = boardRef.current;
          if (!boardEl) return;

          if (reduceMotion) {
            gsap.set(boardEl, { autoAlpha: 1, y: 0, rotation: 0, scale: 1 });
            return;
          }

          // Hero entrance
          gsap.fromTo(
            boardEl,
            { autoAlpha: 0, y: 18, scale: 0.97 },
            {
              autoAlpha: 1,
              y: 0,
              scale: 1,
              duration: 0.85,
              ease: 'power3.out',
            },
          );

          // Gentle continuous floating & micro-rotation
          gsap.to(boardEl, {
            y: -7,
            duration: 3.4,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
          });

          gsap.to(boardEl, {
            rotation: 0.45,
            duration: 5.2,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
          });

          if (canHover) {
            gsap.set(boardEl, { transformPerspective: 1200 });
            quickRefs.current.boardRotX = gsap.quickTo(boardEl, 'rotationX', {
              duration: 0.55,
              ease: 'power3.out',
            });
            quickRefs.current.boardRotY = gsap.quickTo(boardEl, 'rotationY', {
              duration: 0.55,
              ease: 'power3.out',
            });
            quickRefs.current.boardMoveX = gsap.quickTo(boardEl, 'x', {
              duration: 0.55,
              ease: 'power3.out',
            });
          }
        },
      );

      return () => mm.revert();
    },
    { scope: containerRef },
  );

  // Compute safe, non-occluding geometry for lens, leader line, and info panel
  const computeOverlayGeometry = useCallback(
    (hotspot: BoardHotspot, coords: InspectionCoords): OverlayGeometry => {
      const stageEl = stageRef.current;
      const stageRect = stageEl?.getBoundingClientRect() ?? {
        left: 0,
        top: 0,
        width: boardSize.width,
        height: boardSize.height,
      };

      const anchorX = coords.u * boardSize.width;
      const anchorY = coords.v * boardSize.height;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 16;
      const topSafe = 76; // Stay clear of sticky 64px header

      let lensX: number;
      let lensY: number;

      if (isMobileLayout) {
        // Place lens in opposite horizontal/vertical quadrant from the tapped component
        const placeRight = coords.u < 0.5;
        const placeBottom = coords.v < 0.42;
        lensX = placeRight
          ? clamp(
              Math.max(anchorX + lensRadius + 24, boardSize.width - lensRadius - 8),
              lensRadius + 4,
              boardSize.width - lensRadius - 4,
            )
          : clamp(
              Math.min(anchorX - lensRadius - 24, lensRadius + 8),
              lensRadius + 4,
              boardSize.width - lensRadius - 4,
            );
        lensY = placeBottom
          ? clamp(anchorY + lensRadius + 24, lensRadius + 4, boardSize.height - lensRadius - 4)
          : clamp(anchorY - lensRadius - 24, lensRadius + 4, boardSize.height - lensRadius - 4);
      } else {
        let ox = hotspot.lensOffset.x;
        let oy = hotspot.lensOffset.y;

        const testVX = stageRect.left + anchorX + ox;
        const testVY = stageRect.top + anchorY + oy;

        // Flip direction if preferred offset crosses viewport bounds
        if (testVX + lensRadius > vw - pad || testVX - lensRadius < pad) {
          ox = -ox;
        }
        if (testVY + lensRadius > vh - pad || testVY - lensRadius < topSafe) {
          oy = -oy;
        }

        const clampedVX = clamp(
          stageRect.left + anchorX + ox,
          pad + lensRadius,
          vw - pad - lensRadius,
        );
        const clampedVY = clamp(
          stageRect.top + anchorY + oy,
          topSafe + lensRadius,
          vh - pad - lensRadius,
        );

        lensX = clampedVX - stageRect.left;
        lensY = clampedVY - stageRect.top;
      }

      // Leader line ends cleanly on the circular lens perimeter
      const dx = lensX - anchorX;
      const dy = lensY - anchorY;
      const dist = Math.hypot(dx, dy) || 1;
      const edgeOffset = Math.max(0, dist - lensRadius);
      const lineEndX = anchorX + (dx / dist) * edgeOffset;
      const lineEndY = anchorY + (dy / dist) * edgeOffset;

      // Floating information card position (desktop/tablet)
      let cardX = 0;
      let cardY = 0;
      if (!isMobileLayout) {
        const gap = 16;
        const lensVX = stageRect.left + lensX;
        const lensVY = stageRect.top + lensY;

        const preferRight = hotspot.cardSide === 'right';
        const rightFits = lensVX + lensRadius + gap + cardWidth <= vw - pad;
        const leftFits = lensVX - lensRadius - gap - cardWidth >= pad;

        let placeRightSide = preferRight;
        if (preferRight && !rightFits && leftFits) placeRightSide = false;
        if (!preferRight && !leftFits && rightFits) placeRightSide = true;

        let cardVX: number;
        let cardVY: number;

        if ((placeRightSide && rightFits) || (!placeRightSide && leftFits)) {
          cardVX = placeRightSide
            ? lensVX + lensRadius + gap
            : lensVX - lensRadius - gap - cardWidth;
          cardVY = clamp(
            lensVY - cardHeightEstimate / 2,
            topSafe,
            vh - pad - cardHeightEstimate,
          );
        } else {
          // Fallback: align below or above lens when horizontal space is tight
          cardVX = clamp(lensVX - cardWidth / 2, pad, vw - pad - cardWidth);
          const belowY = lensVY + lensRadius + 14;
          cardVY =
            belowY + cardHeightEstimate <= vh - pad
              ? belowY
              : clamp(lensVY - lensRadius - 14 - cardHeightEstimate, topSafe, vh - pad - cardHeightEstimate);
        }

        cardX = cardVX - stageRect.left;
        cardY = cardVY - stageRect.top;
      }

      return {
        anchorX,
        anchorY,
        lensX,
        lensY,
        lineEndX,
        lineEndY,
        cardX,
        cardY,
      };
    },
    [boardSize.height, boardSize.width, isMobileLayout, lensRadius],
  );

  // Sync visual DOM elements immediately or smoothly via GSAP quickTo
  const applyOverlayPosition = useCallback(
    (hotspot: BoardHotspot, coords: InspectionCoords, immediate = false) => {
      const geo = computeOverlayGeometry(hotspot, coords);

      const zoomW = boardSize.width * MAGNIFIER_ZOOM;
      const zoomH = boardSize.height * MAGNIFIER_ZOOM;
      const targetImgX = lensRadius - coords.u * zoomW;
      const targetImgY = lensRadius - coords.v * zoomH;

      const lensEl = lensRef.current;
      const imgEl = lensImgRef.current;
      const cardEl = cardRef.current;
      const lineEl = lineRef.current;
      const anchorEl = anchorDotRef.current;
      const rimEl = rimDotRef.current;

      if (lensEl) {
        if (immediate || !quickRefs.current.lensX || !quickRefs.current.lensY) {
          gsap.set(lensEl, { x: geo.lensX - lensRadius, y: geo.lensY - lensRadius });
          quickRefs.current.lensX = gsap.quickTo(lensEl, 'x', {
            duration: 0.24,
            ease: 'power3.out',
          });
          quickRefs.current.lensY = gsap.quickTo(lensEl, 'y', {
            duration: 0.24,
            ease: 'power3.out',
          });
        } else {
          quickRefs.current.lensX(geo.lensX - lensRadius);
          quickRefs.current.lensY(geo.lensY - lensRadius);
        }
      }

      if (imgEl) {
        if (immediate || !quickRefs.current.imgX || !quickRefs.current.imgY) {
          gsap.set(imgEl, { x: targetImgX, y: targetImgY });
          quickRefs.current.imgX = gsap.quickTo(imgEl, 'x', {
            duration: 0.14,
            ease: 'power2.out',
          });
          quickRefs.current.imgY = gsap.quickTo(imgEl, 'y', {
            duration: 0.14,
            ease: 'power2.out',
          });
        } else {
          quickRefs.current.imgX(targetImgX);
          quickRefs.current.imgY(targetImgY);
        }
      }

      if (cardEl && !isMobileLayout) {
        if (immediate) {
          gsap.set(cardEl, { x: geo.cardX, y: geo.cardY });
        } else {
          gsap.to(cardEl, {
            x: geo.cardX,
            y: geo.cardY,
            duration: 0.26,
            ease: 'power3.out',
            overwrite: 'auto',
          });
        }
      }

      if (lineEl) {
        lineEl.setAttribute('x1', geo.anchorX.toFixed(1));
        lineEl.setAttribute('y1', geo.anchorY.toFixed(1));
        lineEl.setAttribute('x2', geo.lineEndX.toFixed(1));
        lineEl.setAttribute('y2', geo.lineEndY.toFixed(1));
      }

      if (anchorEl) {
        anchorEl.setAttribute(
          'transform',
          `translate(${geo.anchorX.toFixed(1)}, ${geo.anchorY.toFixed(1)})`,
        );
      }

      if (rimEl) {
        rimEl.setAttribute('cx', geo.lineEndX.toFixed(1));
        rimEl.setAttribute('cy', geo.lineEndY.toFixed(1));
      }
    },
    [boardSize.height, boardSize.width, computeOverlayGeometry, isMobileLayout, lensRadius],
  );

  // Animate lens & panel appearance/disappearance when activeHotspot changes
  useGSAP(
    () => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const lensEl = lensRef.current;
      const cardEl = cardRef.current;

      if (!activeHotspot) {
        // Clear quickTo caches so next entrance starts from the right spot
        quickRefs.current.lensX = undefined;
        quickRefs.current.lensY = undefined;
        quickRefs.current.imgX = undefined;
        quickRefs.current.imgY = undefined;

        if (lensEl) {
          gsap.to(lensEl, {
            autoAlpha: 0,
            scale: 0.88,
            duration: reduced ? 0.08 : 0.18,
            ease: 'power2.in',
            overwrite: 'auto',
          });
        }
        if (cardEl) {
          gsap.to(cardEl, {
            autoAlpha: 0,
            y: reduced ? 0 : 8,
            duration: reduced ? 0.08 : 0.16,
            ease: 'power2.in',
            overwrite: 'auto',
          });
        }
        return;
      }

      // Snap initial optical target to latest pointer coords or hotspot center
      applyOverlayPosition(
        activeHotspot,
        latestCoordsRef.current ?? {
          u: activeHotspot.focusX / 100,
          v: activeHotspot.focusY / 100,
        },
        true,
      );

      if (lensEl) {
        gsap.fromTo(
          lensEl,
          { autoAlpha: 0, scale: reduced ? 1 : 0.86 },
          {
            autoAlpha: 1,
            scale: 1,
            duration: reduced ? 0.1 : 0.26,
            ease: 'power3.out',
            overwrite: 'auto',
          },
        );
      }

      if (cardEl) {
        gsap.fromTo(
          cardEl,
          { autoAlpha: 0, y: reduced ? 0 : 10 },
          {
            autoAlpha: 1,
            y: 0,
            duration: reduced ? 0.1 : 0.28,
            ease: 'power3.out',
            overwrite: 'auto',
          },
        );
      }

      // Steady parallax gently while inspecting
      quickRefs.current.boardRotX?.(0);
      quickRefs.current.boardRotY?.(0);
      quickRefs.current.boardMoveX?.(0);
    },
    { dependencies: [activeHotspot, isMobileLayout, boardSize.width], scope: containerRef },
  );

  // Subtle parallax over stage when idle
  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isCoarseOrMobile || e.pointerType === 'touch') return;
    if (activeHotspotRef.current) return;

    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;

    quickRefs.current.boardRotY?.(nx * 1.6);
    quickRefs.current.boardRotX?.(-ny * 1.3);
    quickRefs.current.boardMoveX?.(nx * 4);
  };

  const handleStagePointerLeave = () => {
    quickRefs.current.boardRotX?.(0);
    quickRefs.current.boardRotY?.(0);
    quickRefs.current.boardMoveX?.(0);
    if (!isCoarseOrMobile) {
      setActiveHotspot(null);
    }
  };

  const handleHotspotPointerEnter = (
    hotspot: BoardHotspot,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (isCoarseOrMobile || e.pointerType === 'touch') return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (rect) {
      const u = clamp((e.clientX - rect.left) / rect.width, 0.02, 0.98);
      const v = clamp((e.clientY - rect.top) / rect.height, 0.02, 0.98);
      latestCoordsRef.current = { u, v };
      applyOverlayPosition(hotspot, { u, v }, true);
    } else {
      latestCoordsRef.current = {
        u: hotspot.focusX / 100,
        v: hotspot.focusY / 100,
      };
    }
    setActiveHotspot(hotspot);
  };

  const handleHotspotPointerMove = (
    hotspot: BoardHotspot,
    e: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (isCoarseOrMobile || e.pointerType === 'touch') return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const u = clamp((e.clientX - rect.left) / rect.width, 0.02, 0.98);
    const v = clamp((e.clientY - rect.top) / rect.height, 0.02, 0.98);
    latestCoordsRef.current = { u, v };
    applyOverlayPosition(hotspot, { u, v }, false);
  };

  const handleHotspotPointerLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (isCoarseOrMobile || e.pointerType === 'touch') return;
    const next = e.relatedTarget;
    if (next instanceof Element && next.closest('[data-hotspot-id]')) return;
    latestCoordsRef.current = null;
    setActiveHotspot(null);
  };

  const handleHotspotClick = (
    hotspot: BoardHotspot,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    // On touch/mobile or keyboard activation (detail === 0), toggle inspection
    if (!isCoarseOrMobile && e.detail > 0) return;
    latestCoordsRef.current = {
      u: hotspot.focusX / 100,
      v: hotspot.focusY / 100,
    };
    setActiveHotspot((prev) => (prev?.id === hotspot.id ? null : hotspot));
  };

  // Escape key closes active inspection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveHotspot(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-[780px]">
      {/* Board Interactive Stage */}
      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerLeave={handleStagePointerLeave}
        className="relative mx-auto w-full select-none"
        style={{ aspectRatio: `${BOARD_ASPECT_RATIO}` }}
      >
        {/* Ambient Studio Spotlight Glow behind board */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-10 -inset-y-8 rounded-full opacity-90"
          style={{
            background:
              'radial-gradient(60% 56% at 50% 50%, rgba(56, 189, 248, 0.1) 0%, rgba(37, 99, 235, 0.08) 42%, rgba(9, 13, 18, 0) 74%)',
          }}
        />

        {/* Floating Hardware Wrapper */}
        <div
          ref={boardRef}
          className="relative h-full w-full will-change-transform"
          style={{ transformStyle: 'preserve-3d' }}
        >
          <img
            src={BOARD_IMAGE_SRC}
            alt="Arduino UNO R3 development board top view"
            draggable={false}
            onLoad={() => setImageLoaded(true)}
            className={[
              'pointer-events-none block h-full w-full object-contain transition-opacity duration-300',
              imageLoaded ? 'opacity-100' : 'opacity-0',
            ].join(' ')}
          />

          {/* Six Precision Component Hotspots */}
          {BOARD_HOTSPOTS.map((hotspot) => {
            const isActive = activeHotspot?.id === hotspot.id;
            const isDimmed = activeHotspot !== null && !isActive;

            // Relative beacon position inside hotspot box
            const beaconLeft = ((hotspot.focusX - hotspot.x) / hotspot.width) * 100;
            const beaconTop = ((hotspot.focusY - hotspot.y) / hotspot.height) * 100;

            return (
              <button
                key={hotspot.id}
                type="button"
                data-hotspot-id={hotspot.id}
                aria-label={`Inspect ${hotspot.label} (${hotspot.code})`}
                aria-pressed={isActive}
                onPointerEnter={(e) => handleHotspotPointerEnter(hotspot, e)}
                onPointerMove={(e) => handleHotspotPointerMove(hotspot, e)}
                onPointerLeave={handleHotspotPointerLeave}
                onFocus={(e) => {
                  // Only activate on keyboard focus so touch taps don't double-toggle with onClick
                  if (!e.currentTarget.matches(':focus-visible')) return;
                  latestCoordsRef.current = {
                    u: hotspot.focusX / 100,
                    v: hotspot.focusY / 100,
                  };
                  setActiveHotspot(hotspot);
                }}
                onBlur={(e) => {
                  if (isCoarseOrMobile) return;
                  const next = e.relatedTarget;
                  if (!(next instanceof Element && next.closest('[data-hotspot-id]'))) {
                    latestCoordsRef.current = null;
                    setActiveHotspot(null);
                  }
                }}
                onClick={(e) => handleHotspotClick(hotspot, e)}
                className={[
                  'group absolute z-10 cursor-crosshair rounded-md bg-transparent p-0 transition-opacity duration-200',
                  'min-h-[44px] min-w-[44px]',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-interactive)]',
                  isDimmed ? 'opacity-25' : 'opacity-100',
                ].join(' ')}
                style={{
                  left: `${hotspot.x}%`,
                  top: `${hotspot.y}%`,
                  width: `${hotspot.width}%`,
                  height: `${hotspot.height}%`,
                }}
              >
                {/* Subtle technical corner highlight when active */}
                <span
                  aria-hidden="true"
                  className={[
                    'pointer-events-none absolute inset-0 rounded-md border transition-all duration-200',
                    isActive
                      ? 'border-[rgba(56,189,248,0.65)] bg-[rgba(56,189,248,0.08)] shadow-[0_0_18px_rgba(56,189,248,0.18)]'
                      : 'border-transparent group-hover:border-[rgba(56,189,248,0.3)]',
                  ].join(' ')}
                />

                {/* Animated precision beacon indicator */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${beaconLeft}%`, top: `${beaconTop}%` }}
                >
                  <span className="hotspot-pulse absolute -inset-2 rounded-full border border-[var(--accent-interactive)]" />
                  <span
                    className={[
                      'relative block h-2.5 w-2.5 rounded-full border transition-transform duration-200',
                      isActive
                        ? 'scale-125 border-[var(--accent-light)] bg-[var(--accent-interactive)] shadow-[0_0_12px_#38BDF8]'
                        : 'border-[var(--accent-light)] bg-[rgba(7,17,31,0.85)] group-hover:scale-110',
                    ].join(' ')}
                  />
                </span>
              </button>
            );
          })}
        </div>

        {/* Connecting Leader Line SVG Overlay */}
        <svg
          aria-hidden="true"
          className={[
            'pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible transition-opacity duration-150',
            activeHotspot ? 'opacity-100' : 'opacity-0',
          ].join(' ')}
        >
          <line
            ref={lineRef}
            x1="0"
            y1="0"
            x2="0"
            y2="0"
            stroke="#38BDF8"
            strokeWidth="1.5"
            strokeOpacity="0.82"
            strokeDasharray="3 3"
          />
          <g ref={anchorDotRef} transform="translate(0, 0)">
            <circle r="7" fill="rgba(56, 189, 248, 0.16)" stroke="#38BDF8" strokeWidth="1" />
            <circle r="2.5" fill="#BAE6FD" />
          </g>
          <circle ref={rimDotRef} cx="0" cy="0" r="3" fill="#38BDF8" />
        </svg>

        {/* Circular Optical Magnifying Glass Lens */}
        <div
          ref={lensRef}
          aria-hidden="true"
          className="pointer-events-none invisible absolute left-0 top-0 z-30 rounded-full will-change-transform"
          style={{
            width: `${lensSize}px`,
            height: `${lensSize}px`,
            boxShadow:
              '0 20px 44px rgba(2, 8, 20, 0.85), 0 0 0 1.5px rgba(56, 189, 248, 0.9), 0 0 28px rgba(56, 189, 248, 0.28)',
          }}
        >
          <div className="relative h-full w-full overflow-hidden rounded-full bg-[#07111F]">
            {/* Same Arduino UNO R3 image zoomed 2.75x with exact pixel mapping */}
            <img
              ref={lensImgRef}
              src={BOARD_IMAGE_SRC}
              alt=""
              draggable={false}
              className="pointer-events-none absolute left-0 top-0 select-none will-change-transform"
              style={{
                width: `${boardSize.width * MAGNIFIER_ZOOM}px`,
                height: `${boardSize.height * MAGNIFIER_ZOOM}px`,
                maxWidth: 'none',
              }}
            />

            {/* Subtle optical glass rim & specular highlight */}
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background:
                  'radial-gradient(circle at 30% 25%, rgba(186, 230, 253, 0.16) 0%, rgba(186, 230, 253, 0.02) 38%, rgba(7, 17, 31, 0.22) 100%)',
                boxShadow: 'inset 0 0 18px rgba(7, 17, 31, 0.65)',
              }}
            />

            {/* Precision optical crosshair ticks */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Crosshair
                size={22}
                weight="thin"
                className="text-[rgba(186,230,253,0.45)]"
              />
            </div>

            {/* Subtle magnification badge inside lower rim */}
            <div
              className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-[rgba(56,189,248,0.35)] bg-[rgba(7,17,31,0.82)] px-2 py-0.5 text-[10px] font-medium tracking-wider text-[var(--accent-light)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {MAGNIFIER_ZOOM.toFixed(2)}×
            </div>
          </div>
        </div>

        {/* Desktop / Tablet Floating Information Panel */}
        {!isMobileLayout && (
          <div
            ref={cardRef}
            role="status"
            aria-live="polite"
            className="pointer-events-none invisible absolute left-0 top-0 z-30 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[0_18px_40px_rgba(2,8,20,0.78)] will-change-transform"
            style={{
              width: `${cardWidth}px`,
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
            }}
          >
            {activeHotspot && (
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span
                    className="text-[11px] font-semibold tracking-[0.09em] text-[var(--accent-interactive)]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {activeHotspot.code}
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-interactive)] shadow-[0_0_8px_#38BDF8]" />
                </div>
                <h2
                  className="text-sm font-semibold tracking-wide text-[var(--text-main)]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {activeHotspot.label}
                </h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  {activeHotspot.description}
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mobile Docked Information Panel (prevents viewport overflow on small screens) */}
      {isMobileLayout && (
        <div
          ref={cardRef}
          role="status"
          aria-live="polite"
          className={[
            'mt-4 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-[0_16px_36px_rgba(2,8,20,0.75)]',
            activeHotspot ? 'visible' : 'invisible pointer-events-none min-h-[112px]',
          ].join(' ')}
          style={{
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
          }}
        >
          {activeHotspot && (
            <div className="relative pr-7">
              <button
                type="button"
                aria-label="Close component details"
                onClick={() => setActiveHotspot(null)}
                className="absolute right-0 top-0 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)]"
              >
                <X size={16} />
              </button>
              <span
                className="block text-[11px] font-semibold tracking-[0.09em] text-[var(--accent-interactive)]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {activeHotspot.code}
              </span>
              <h2
                className="mt-1 text-sm font-semibold tracking-wide text-[var(--text-main)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {activeHotspot.label}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {activeHotspot.description}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
