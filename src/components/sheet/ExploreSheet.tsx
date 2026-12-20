import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@iconify/react';
import type { EventSummary } from '../../api/types';
import { PANO_ICONS } from '../../lib/icons';
import type { SheetSnap } from '../../state/ExploreContext';
import { EventCard } from '../event/EventCard';

interface ExploreSheetProps {
  events: EventSummary[];
  activeEventId: string | null;
  areaLabel: string;
  emptyStateCopy: string;
  isLoading: boolean;
  isSlowLoad?: boolean;
  isError: boolean;
  onRetry: () => void;
  onResetArea: () => void;
  onHighlightEvent: (event: EventSummary) => void;
  sheetSnap: SheetSnap;
  onSheetSnapChange: (snap: SheetSnap) => void;
}

const SNAP_FRACTIONS: Record<SheetSnap, number> = {
  peek: 0.18,
  half: 0.48,
  expanded: 0.9,
};

const SNAP_ORDER: SheetSnap[] = ['peek', 'half', 'expanded'];

const SNAP_HEIGHT_CSS: Record<SheetSnap, string> = {
  peek: '18dvh',
  half: '48dvh',
  expanded: '90dvh',
};

const DRAG_THRESHOLD_PX = 6;
const FLICK_VELOCITY_PX_PER_MS = 0.45;
const FLICK_DISTANCE_PX = 42;

function getViewportHeight(): number {
  if (typeof window === 'undefined') return 800;
  return window.visualViewport?.height ?? window.innerHeight;
}

function snapToPx(snap: SheetSnap, viewportH: number): number {
  return Math.round(SNAP_FRACTIONS[snap] * viewportH);
}

function applyRubberBand(value: number, min: number, max: number): number {
  if (value < min) {
    const over = min - value;
    return min - over * 0.22;
  }
  if (value > max) {
    const over = value - max;
    return max + over * 0.18;
  }
  return value;
}

export const ExploreSheet: React.FC<ExploreSheetProps> = ({
  events,
  activeEventId,
  areaLabel,
  emptyStateCopy,
  isLoading,
  isSlowLoad = false,
  isError,
  onRetry,
  onResetArea,
  onHighlightEvent,
  sheetSnap,
  onSheetSnapChange,
}) => {
  const sheetRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [dragHeightPx, setDragHeightPx] = useState<number | null>(null);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startHeight: number;
    currentHeight: number;
    moved: boolean;
    lastY: number;
    lastTime: number;
    velocityY: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startHeight: 0,
    currentHeight: 0,
    moved: false,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
  });

  // Track touch overscroll pull-down from top of list
  const listTouchRef = useRef<{
    startY: number;
    startHeight: number;
    draggingSheet: boolean;
    lastY: number;
    lastTime: number;
    velocityY: number;
  } | null>(null);

  // Scroll matching card into view when a pin is tapped on mobile
  useEffect(() => {
    if (!activeEventId || !scrollRef.current) return;
    if (window.innerWidth >= 900) return;
    const card = scrollRef.current.querySelector<HTMLElement>(
      `[data-event-card-id="${CSS.escape(activeEventId)}"]`,
    );
    card?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeEventId]);

  const cycleSnap = useCallback(() => {
    if (sheetSnap === 'peek') onSheetSnapChange('half');
    else if (sheetSnap === 'half') onSheetSnapChange('expanded');
    else onSheetSnapChange('peek');
  }, [sheetSnap, onSheetSnapChange]);

  const resolveSnapTarget = useCallback(
    (finalHeightPx: number, velocityY: number, totalDeltaY: number): SheetSnap => {
      const vh = getViewportHeight();
      const currentIdx = SNAP_ORDER.indexOf(sheetSnap);

      // Fast upward flick (negative Y velocity)
      if (velocityY < -FLICK_VELOCITY_PX_PER_MS && totalDeltaY < -FLICK_DISTANCE_PX) {
        return SNAP_ORDER[Math.min(currentIdx + 1, SNAP_ORDER.length - 1)];
      }
      // Fast downward flick (positive Y velocity)
      if (velocityY > FLICK_VELOCITY_PX_PER_MS && totalDeltaY > FLICK_DISTANCE_PX) {
        return SNAP_ORDER[Math.max(currentIdx - 1, 0)];
      }

      // Otherwise snap to nearest stop
      let closest: SheetSnap = sheetSnap;
      let minDist = Infinity;
      for (const snap of SNAP_ORDER) {
        const dist = Math.abs(finalHeightPx - snapToPx(snap, vh));
        if (dist < minDist) {
          minDist = dist;
          closest = snap;
        }
      }
      return closest;
    },
    [sheetSnap],
  );

  // Pointer Events on the entire top grab zone (handle + count header) — works with mouse, trackpad & touch
  const handleGrabPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = sheetRef.current;
    if (!el) return;

    const now = performance.now();
    const measuredHeight = el.getBoundingClientRect().height;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startHeight: measuredHeight,
      currentHeight: measuredHeight,
      moved: false,
      lastY: e.clientY,
      lastTime: now,
      velocityY: 0,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors on synthetic events
    }
  };

  const handleGrabPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const deltaY = e.clientY - state.startY;
    if (!state.moved && Math.abs(deltaY) < DRAG_THRESHOLD_PX) {
      return;
    }

    if (!state.moved) {
      state.moved = true;
      setIsDragging(true);
    }

    const now = performance.now();
    const dt = Math.max(now - state.lastTime, 1);
    const instantVelocity = (e.clientY - state.lastY) / dt;
    state.velocityY = state.velocityY * 0.4 + instantVelocity * 0.6;
    state.lastY = e.clientY;
    state.lastTime = now;

    const vh = getViewportHeight();
    const minH = snapToPx('peek', vh);
    const maxH = snapToPx('expanded', vh);
    const rawHeight = state.startHeight - deltaY;
    const damped = applyRubberBand(rawHeight, minH, maxH);

    state.currentHeight = damped;
    setDragHeightPx(damped);
  };

  const finishGrabDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const state = dragStateRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    const wasMoved = state.moved;
    const finalHeight = state.currentHeight;
    const velocityY = state.velocityY;
    const totalDeltaY = e.clientY - state.startY;

    state.active = false;
    state.pointerId = null;

    setIsDragging(false);
    setDragHeightPx(null);

    if (cancelled) return;

    if (!wasMoved) {
      // Treat a clean tap on the header handle as cycling snap
      cycleSnap();
      return;
    }

    const nextSnap = resolveSnapTarget(finalHeight, velocityY, totalDeltaY);
    onSheetSnapChange(nextSnap);
  };

  // Seamless pull-down handoff when scrolled to the top of the event list on touchscreens
  const handleListTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!scrollRef.current || !sheetRef.current) return;
    if (scrollRef.current.scrollTop > 1) {
      listTouchRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    listTouchRef.current = {
      startY: touch.clientY,
      startHeight: sheetRef.current.getBoundingClientRect().height,
      draggingSheet: false,
      lastY: touch.clientY,
      lastTime: performance.now(),
      velocityY: 0,
    };
  };

  const handleListTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = listTouchRef.current;
    const touch = e.touches[0];
    if (!state || !touch || !scrollRef.current) return;

    const deltaY = touch.clientY - state.startY;

    // Only hijack downward pull when scrolled to very top (or upward pull when in peek mode)
    if (!state.draggingSheet) {
      if (deltaY > 10 && scrollRef.current.scrollTop <= 1) {
        state.draggingSheet = true;
        setIsDragging(true);
      } else if (deltaY < -10 && sheetSnap === 'peek') {
        state.draggingSheet = true;
        setIsDragging(true);
      } else if (Math.abs(deltaY) > 10) {
        // Normal list scrolling
        listTouchRef.current = null;
        return;
      } else {
        return;
      }
    }

    const now = performance.now();
    const dt = Math.max(now - state.lastTime, 1);
    const instantV = (touch.clientY - state.lastY) / dt;
    state.velocityY = state.velocityY * 0.4 + instantV * 0.6;
    state.lastY = touch.clientY;
    state.lastTime = now;

    const vh = getViewportHeight();
    const minH = snapToPx('peek', vh);
    const maxH = snapToPx('expanded', vh);
    const damped = applyRubberBand(state.startHeight - deltaY, minH, maxH);
    setDragHeightPx(damped);
  };

  const handleListTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = listTouchRef.current;
    listTouchRef.current = null;
    if (!state || !state.draggingSheet) return;

    const touch = e.changedTouches[0];
    const endY = touch?.clientY ?? state.lastY;
    const totalDeltaY = endY - state.startY;
    const vh = getViewportHeight();
    const finalHeight = applyRubberBand(
      state.startHeight - totalDeltaY,
      snapToPx('peek', vh),
      snapToPx('expanded', vh),
    );

    setIsDragging(false);
    setDragHeightPx(null);

    const nextSnap = resolveSnapTarget(finalHeight, state.velocityY, totalDeltaY);
    onSheetSnapChange(nextSnap);
  };

  const snapLabel =
    sheetSnap === 'peek'
      ? 'Expand events list to half screen'
      : sheetSnap === 'half'
        ? 'Expand events list to full screen'
        : 'Collapse events list to peek';

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      cycleSnap();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const idx = SNAP_ORDER.indexOf(sheetSnap);
      onSheetSnapChange(SNAP_ORDER[Math.min(idx + 1, SNAP_ORDER.length - 1)]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const idx = SNAP_ORDER.indexOf(sheetSnap);
      onSheetSnapChange(SNAP_ORDER[Math.max(idx - 1, 0)]);
    }
  };

  return (
    <section
      ref={sheetRef}
      aria-label="Lusaka events sheet"
      style={{
        height: dragHeightPx !== null ? `${dragHeightPx}px` : SNAP_HEIGHT_CSS[sheetSnap],
        transition: isDragging
          ? 'none'
          : 'height var(--duration-slow) var(--ease-spring)',
      }}
      className="pano-mobile-only fixed left-0 right-0 bottom-[var(--nav-bottom-height)] z-[var(--z-sheet)] flex flex-col overflow-hidden rounded-t-[var(--radius-xl)] bg-[var(--color-bg-elevated)] shadow-[var(--shadow-sheet)] will-change-[height]"
    >
      {/* Unified Draggable Header Zone (handle pill + event count row) */}
      <div
        role="button"
        tabIndex={0}
        aria-label={snapLabel}
        onKeyDown={handleKeyDown}
        onPointerDown={handleGrabPointerDown}
        onPointerMove={handleGrabPointerMove}
        onPointerUp={(e) => finishGrabDrag(e, false)}
        onPointerCancel={(e) => finishGrabDrag(e, true)}
        className="shrink-0 select-none touch-none border-b border-[var(--color-border-divider)] px-5 pt-2.5 pb-3 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center justify-center pb-2.5">
          <span
            aria-hidden="true"
            className={`h-1 rounded-[var(--radius-pill)] transition-all duration-150 ${
              isDragging
                ? 'w-14 bg-[var(--color-primary)]'
                : 'w-10 bg-[var(--color-border-input)]'
            }`}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className="m-0 text-[var(--text-body-sm-size)] font-semibold text-[var(--color-text-primary)] tabular-nums">
            {isLoading
              ? 'Loading Lusaka events…'
              : `${events.length} ${events.length === 1 ? 'event' : 'events'} near ${areaLabel}`}
          </p>
          <span
            aria-hidden="true"
            className="text-[var(--text-caption-size)] font-medium text-[var(--color-text-muted)]"
          >
            {sheetSnap === 'peek' ? 'Pull up' : sheetSnap === 'expanded' ? 'Pull down' : ''}
          </span>
        </div>
      </div>

      {/* Scrollable flat divider-separated event rows */}
      <div
        ref={scrollRef}
        onTouchStart={handleListTouchStart}
        onTouchMove={handleListTouchMove}
        onTouchEnd={handleListTouchEnd}
        onTouchCancel={handleListTouchEnd}
        className={`pano-scroll flex-1 min-h-0 ${
          isDragging ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        {isError ? (
          <div className="m-4 rounded-[var(--radius-lg)] bg-[var(--color-error-bg)] p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-[var(--color-error-text)]">
              <Icon
                icon={PANO_ICONS.info}
                width={20}
                height={20}
                className="shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="m-0 font-semibold">Unable to load gatherings</p>
                <p className="m-0 text-[var(--text-body-sm-size)]">
                  Please check your connection and try again.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="pano-btn-primary inline-flex items-center justify-center min-h-[48px] px-5 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-semibold"
            >
              Retry
            </button>
          </div>
        ) : isLoading ? (
          <div aria-busy="true" aria-label="Loading events">
            {isSlowLoad && (
              <div
                role="status"
                aria-live="polite"
                className="mx-5 mt-3.5 mb-1 flex items-start gap-2.5 rounded-[var(--radius-md)] bg-[var(--color-bg-subtle)] px-3.5 py-3 text-[var(--text-caption-size)] text-[var(--color-text-secondary)]"
              >
                <Icon
                  icon={PANO_ICONS.clock}
                  width={16}
                  height={16}
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 text-[var(--color-primary-text)]"
                />
                <p className="m-0 leading-relaxed">
                  Waking up the Lusaka events server… this can take up to 30 seconds after quiet hours.
                </p>
              </div>
            )}
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="flex items-start justify-between gap-3.5 border-b border-[var(--color-border-divider)] px-5 py-4"
              >
                <div className="flex-1 space-y-2">
                  <div className="pano-skeleton h-3.5 w-28 rounded-[var(--radius-sm)]" />
                  <div className="pano-skeleton h-4 w-4/5 rounded-[var(--radius-sm)]" />
                  <div className="pano-skeleton h-3.5 w-3/5 rounded-[var(--radius-sm)]" />
                </div>
                <div className="pano-skeleton h-[var(--event-thumb-size)] w-[var(--event-thumb-size)] shrink-0 rounded-[var(--radius-md)]" />
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="m-4 rounded-[var(--radius-lg)] bg-[var(--color-bg-subtle)] p-5 space-y-3">
            <p className="m-0 font-semibold text-[var(--color-text-primary)]">
              No gatherings in view
            </p>
            <p className="m-0 text-[var(--text-body-sm-size)] text-[var(--color-text-secondary)]">
              {emptyStateCopy}
            </p>
            <button
              type="button"
              onClick={onResetArea}
              className="pano-btn-primary inline-flex items-center justify-center min-h-[48px] px-5 rounded-[var(--radius-md)] text-[var(--text-body-sm-size)] font-semibold"
            >
              Zoom out to Lusaka
            </button>
          </div>
        ) : (
          <div role="list" className="pb-4">
            {events.map((event) => (
              <div key={event.id} role="listitem">
                <EventCard
                  event={event}
                  isActive={event.id === activeEventId}
                  onHighlight={onHighlightEvent}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
