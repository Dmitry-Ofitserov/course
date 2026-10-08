'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/lib/stores/useAuthStore';

const HOLD_MS = 500;
const COUNT_MS = 900;
const GLOW_MS = 1800;
const INTRO_WINDOW_MS = 8000;
const INTRO_HOLD_MS = 150;
const INTRO_MS = 1200;
const EPS = 1e-6;

let introUntil = typeof window === 'undefined' ? 0 : performance.now() + INTRO_WINDOW_MS;

export function startProgressIntro() {
    introUntil = performance.now() + INTRO_WINDOW_MS;
}

function introActive(): boolean {
    if (typeof window === 'undefined' || performance.now() >= introUntil) return false;
    return useAuthStore.getState().user?.role !== 'teacher';
}

export interface ProgressPulse {
    value: number;
    shown: number;
    from: number;
    delta: number;
    gaining: boolean;
    holding: boolean;
    complete: boolean;
    pulseId: number;
}

interface PulseState {
    shown: number;
    from: number;
    gaining: boolean;
    holding: boolean;
    intro: boolean;
    pulseId: number;
}

export function useProgressPulse(value: number, resetKey?: string | number | null): ProgressPulse {
    const [initial] = useState(() => (introActive() ? 0 : value));
    const [state, setState] = useState<PulseState>({ shown: initial, from: initial, gaining: false, holding: false, intro: false, pulseId: 0 });
    const shownRef = useRef(initial);
    const targetRef = useRef(initial);
    const keyRef = useRef(resetKey);

    useEffect(() => {
        const snap = () => {
            targetRef.current = value;
            shownRef.current = value;
            setState((s) => ({ ...s, shown: value, from: value, gaining: false, holding: false, intro: false }));
        };

        const intro = introActive();
        if (keyRef.current !== resetKey) {
            keyRef.current = resetKey;
            if (!intro) {
                snap();
                return;
            }
            shownRef.current = 0;
            targetRef.current = 0;
        }
        if (value <= targetRef.current + EPS) {
            snap();
            return;
        }

        const from = shownRef.current;
        const hold = intro ? INTRO_HOLD_MS : HOLD_MS;
        const duration = intro ? INTRO_MS : COUNT_MS;
        targetRef.current = value;
        setState((s) => intro
            ? { ...s, shown: from, from: value, gaining: false, holding: true, intro: true }
            : { ...s, from, gaining: true, holding: true, intro: false, pulseId: s.pulseId + 1 });

        let frame = 0;
        const start = performance.now();
        const step = (now: number): void => {
            const p = Math.min(1, Math.max(0, (now - start - hold) / duration));
            const next = from + (value - from) * (1 - Math.pow(1 - p, 3));
            const holding = now - start < hold;
            if (next !== shownRef.current || !holding) {
                shownRef.current = next;
                setState((s) => (s.shown === next && s.holding === holding ? s : { ...s, shown: next, holding }));
            }
            if (p < 1) frame = requestAnimationFrame(step);
            else if (intro) setState((s) => ({ ...s, intro: false }));
        };
        frame = requestAnimationFrame(step);
        const settle: ReturnType<typeof setTimeout> | undefined = intro ? undefined : setTimeout(() => setState((s) => ({ ...s, gaining: false })), GLOW_MS);

        return () => {
            cancelAnimationFrame(frame);
            clearTimeout(settle);
        };
    }, [value, resetKey]);

    return {
        value,
        shown: state.shown,
        from: state.from,
        delta: state.intro ? 0 : Math.max(0, value - state.shown),
        gaining: state.gaining,
        holding: state.holding,
        complete: value >= 1 - EPS && !state.holding,
        pulseId: state.pulseId,
    };
}

export function staticPulse(value: number): ProgressPulse {
    return { value, shown: value, from: value, delta: 0, gaining: false, holding: false, complete: value >= 1, pulseId: 0 };
}
