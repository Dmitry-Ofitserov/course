'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { usePresenceStore } from '@/lib/stores/usePresenceStore';
import { flushPendingWork } from '@/lib/utils/pendingWork';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import { isAppRoute } from '@/lib/utils/presence';
import { navigate } from '@/lib/utils/softNavigation';

const PING_MS = 20_000;
const RECONNECT_MS = 3_000;
const IDLE_AFTER_MS = 10 * 60_000;
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

function socketUrl(): string {
    const base = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
    return `${base.replace(/^http/, 'ws')}/ws/presence`;
}

export default function PresenceSocket() {
    const userId = useAuthStore((s) => s.user?.id);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const router = useRouter();

    const socketRef = useRef<WebSocket | null>(null);
    const inducedRef = useRef(false);
    const routeRef = useRef('');

    const query = searchParams.toString();
    const route = query ? `${pathname}?${query}` : pathname;
    routeRef.current = route;

    useEffect(() => {
        usePresenceStore.getState().setOnFollow(async (target) => {
            if (!isAppRoute(target) || target === routeRef.current) return;
            await flushPendingWork();
            if (target === routeRef.current || !confirmLeave()) return;
            inducedRef.current = true;
            navigate(router, target);
        });
        return () => usePresenceStore.getState().setOnFollow(null);
    }, [router]);

    useEffect(() => {
        if (userId == null) return;
        let closed = false;
        let socket: WebSocket | null = null;
        let ping: ReturnType<typeof setInterval> | null = null;
        let retry: ReturnType<typeof setTimeout> | null = null;

        const focused = () => document.visibilityState === 'visible' && document.hasFocus();
        let lastInput = Date.now();
        const noteInput = () => { lastInput = Date.now(); };
        INPUT_EVENTS.forEach((name) => window.addEventListener(name, noteInput, { passive: true }));

        const connect = () => {
            if (closed) return;
            const active = new WebSocket(socketUrl());
            socket = active;
            socketRef.current = active;

            active.onopen = () => {
                usePresenceStore.getState().setSend((payload) => {
                    if (active.readyState === WebSocket.OPEN) active.send(JSON.stringify(payload));
                });
                active.send(
                    JSON.stringify({ type: 'route', route: routeRef.current, focused: focused(), induced: true }),
                );
                ping = setInterval(() => {
                    if (active.readyState !== WebSocket.OPEN) return;
                    active.send(JSON.stringify({ type: 'ping', focused: focused(), idle: Date.now() - lastInput > IDLE_AFTER_MS }));
                }, PING_MS);
            };

            active.onmessage = (event) => {
                try {
                    usePresenceStore.getState().apply(JSON.parse(event.data));
                } catch {
                    /* игнорируем некорректные сообщения */
                }
            };

            active.onclose = () => {
                if (ping) clearInterval(ping);
                usePresenceStore.getState().reset();
                if (!closed) retry = setTimeout(connect, RECONNECT_MS);
            };
        };

        const pushFocus = () => {
            const send = usePresenceStore.getState().send;
            send?.({ type: 'focus', focused: focused() });
        };

        connect();
        window.addEventListener('focus', pushFocus);
        window.addEventListener('blur', pushFocus);
        document.addEventListener('visibilitychange', pushFocus);

        return () => {
            closed = true;
            if (ping) clearInterval(ping);
            if (retry) clearTimeout(retry);
            window.removeEventListener('focus', pushFocus);
            window.removeEventListener('blur', pushFocus);
            document.removeEventListener('visibilitychange', pushFocus);
            INPUT_EVENTS.forEach((name) => window.removeEventListener(name, noteInput));
            socket?.close();
            usePresenceStore.getState().reset();
        };
    }, [userId]);

    useEffect(() => {
        const send = usePresenceStore.getState().send;
        if (!send) return;
        const induced = inducedRef.current;
        inducedRef.current = false;
        send({
            type: 'route',
            route,
            focused: document.visibilityState === 'visible' && document.hasFocus(),
            induced,
        });
    }, [route]);

    return null;
}
