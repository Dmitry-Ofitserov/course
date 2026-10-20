'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import {
    closeTooltipNow,
    keepTooltip,
    releaseTooltip,
    setPinKeyHeld,
    useTooltipStore,
} from '@/lib/stores/useTooltipStore';
import {
    TOOLTIP_BOTTOM_GAP,
    TOOLTIP_SIDE_MARGIN,
    TOOLTIP_TOP,
    TOOLTIP_WIDTH,
} from '@/lib/utils/tooltips';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import TooltipCard from './TooltipCard';

const PIN_KEY = 'Control';

export default function InfoTooltipLayer() {
    const [mounted, setMounted] = useState(false);
    const active = useTooltipStore((s) => s.active);
    const side = useTooltipStore((s) => s.side);
    const editing = useTooltipStore((s) => s.editing);
    const pinned = useTooltipStore((s) => s.pinned);
    const setEditing = useTooltipStore((s) => s.setEditing);
    const pathname = usePathname();
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const panelRef = useRef<HTMLDivElement>(null);
    const pointerInside = useRef(false);
    const [overflowing, setOverflowing] = useState(false);

    useEffect(() => setMounted(true), []);

    useLayoutEffect(() => {
        const panel = panelRef.current;
        if (!active || !panel) return;
        const measure = () => setOverflowing(panel.scrollHeight > panel.clientHeight + 1);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(panel);
        if (panel.firstElementChild) observer.observe(panel.firstElementChild);
        return () => observer.disconnect();
    }, [active, mounted]);

    useEffect(() => {
        closeTooltipNow();
    }, [pathname]);

    useEffect(() => {
        if (!active) return;
        const onPointerMove = (event: PointerEvent) => {
            const inside = Boolean(panelRef.current?.contains(event.target as Node));
            if (inside === pointerInside.current) return;
            pointerInside.current = inside;
            if (inside) keepTooltip();
            else releaseTooltip();
        };
        document.addEventListener('pointermove', onPointerMove);
        return () => {
            document.removeEventListener('pointermove', onPointerMove);
            pointerInside.current = false;
        };
    }, [active]);

    useEffect(() => {
        const unpin = () => {
            setPinKeyHeld(false);
            const state = useTooltipStore.getState();
            if (!state.pinned) return;
            state.setPinned(false);
            if (!pointerInside.current) releaseTooltip();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            const state = useTooltipStore.getState();
            if (event.key === 'Escape') {
                if (state.active && !document.querySelector('[data-e2e="slide-board-editor"]')) closeTooltipNow();
                return;
            }
            if (event.key !== PIN_KEY || event.repeat) return;
            setPinKeyHeld(true);
            if (state.active && !state.editing) {
                keepTooltip();
                state.setPinned(true);
            }
        };
        const onKeyUp = (event: KeyboardEvent) => {
            if (event.key === PIN_KEY) unpin();
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', unpin);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', unpin);
        };
    }, []);

    if (!mounted || !active) return null;

    return createPortal(
        <div
            ref={panelRef}
            className="fixed z-[80] overflow-y-auto no-scrollbar"
            style={{
                width: TOOLTIP_WIDTH,
                top: TOOLTIP_TOP,
                maxHeight: `calc(100vh - ${TOOLTIP_TOP + TOOLTIP_BOTTOM_GAP}px)`,
                left: side === 'left' ? TOOLTIP_SIDE_MARGIN : undefined,
                right: side === 'right' ? TOOLTIP_SIDE_MARGIN : undefined,
            }}
        >
            <TooltipCard
                subject={active}
                editing={editing}
                onEditingChange={setEditing}
                pin={isTeacher || overflowing ? (editing ? 'editing' : pinned ? 'on' : 'off') : undefined}
            />
        </div>,
        document.body,
    );
}
