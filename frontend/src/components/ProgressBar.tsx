'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { ProgressPulse } from '@/lib/utils/progressPulse';
import { formatPercent } from '@/lib/utils/percent';

const LARGE_HEIGHT = 16;
const SHINE_MIN_HEIGHT = 8;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const pct = (value: number) => `${clamp(value) * 100}%`;

export function ProgressBar({
    pulse,
    height = 5,
    label,
    aim,
    aimTitle,
    fill,
    className = '',
    style,
}: {
    pulse: ProgressPulse;
    fill?: string;
    height?: number;
    label?: ReactNode;
    aim?: number | null;
    aimTitle?: string;
    className?: string;
    style?: CSSProperties;
}) {
    const width = clamp(pulse.shown);
    const gained = clamp(pulse.value) - clamp(pulse.from);
    const done = pulse.complete;

    return (
        <div
            className={`progress-track ${height >= LARGE_HEIGHT ? 'progress-track-lg' : ''} relative overflow-hidden rounded-full ${className}`}
            style={{ height, ...style }}
        >
            {label != null && (
                <div className="absolute inset-0 z-[3] flex items-center justify-center pointer-events-none">
                    <span className="progress-label-off">{label}</span>
                </div>
            )}
            {aim != null && clamp(aim) > width && (
                <div
                    className="progress-aim absolute inset-y-0 left-0 rounded-full"
                    title={aimTitle}
                    style={{ width: pct(aim) }}
                />
            )}
            {pulse.gaining && gained > 0 && (
                <div
                    key={`glow-${pulse.pulseId}`}
                    className="progress-glow absolute inset-y-0 left-0 rounded-full"
                    style={{ width: pct(pulse.value) }}
                />
            )}
            <div
                className={`progress-fill absolute inset-y-0 left-0 rounded-full ${done ? 'progress-fill-done' : ''} ${width <= 0 ? 'progress-fill-empty' : ''}`}
                style={{ width: pct(width), ...(fill && !done ? { backgroundColor: fill } : {}) }}
            >
                {height >= SHINE_MIN_HEIGHT && (
                    <span className="progress-shine" style={{ left: height * 0.45, right: height * 0.45 }} />
                )}
                {label != null && (
                    <div
                        className="absolute inset-y-0 left-0 z-[3] flex items-center justify-center"
                        style={{ width: width > 0 ? `${100 / width}%` : '100%' }}
                    >
                        <span className="progress-label-on">{label}</span>
                    </div>
                )}
            </div>
            {pulse.gaining && (
                <div
                    key={`flash-${pulse.pulseId}`}
                    className="progress-flash absolute inset-y-0 left-0 z-[3] rounded-full"
                    style={{ width: pct(width) }}
                />
            )}
        </div>
    );
}

export function ProgressDelta({
    pulse,
    digits = 1,
    scale = 100,
    className = '',
}: {
    pulse: ProgressPulse;
    digits?: number;
    scale?: number;
    className?: string;
}) {
    const amount = pulse.delta * scale;
    if (amount < 0.5 * Math.pow(10, -digits)) return null;
    return (
        <span key={pulse.pulseId} className={`progress-delta ${className}`}>
            +{amount.toFixed(digits)}
        </span>
    );
}

export function ProgressValue({
    value,
    pulse,
    digits = 0,
    onDark = false,
    className = '',
}: {
    value?: number;
    pulse?: ProgressPulse;
    digits?: number;
    onDark?: boolean;
    className?: string;
}) {
    const shown = pulse ? pulse.shown : value ?? 0;
    const done = pulse ? pulse.complete : shown >= 1;
    const reachesFull = pulse ? pulse.value >= 1 : false;
    const doneClass = done ? `progress-value-done${onDark ? ' progress-value-done-dark' : ''}` : '';
    return <span className={`${doneClass} ${className}`}>{formatPercent(shown, digits, reachesFull)}</span>;
}
