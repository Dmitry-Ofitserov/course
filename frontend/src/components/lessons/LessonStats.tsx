'use client';

import type { ReactNode } from 'react';
import { ProgressBar } from '@/components/ProgressBar';
import { formatPoints } from '@/lib/utils/lessons';
import { goalHue } from '@/lib/utils/parent';
import { staticPulse } from '@/lib/utils/progressPulse';

export function StatBox({ className = '', children }: { className?: string; children: ReactNode }) {
    return (
        <div className={`min-w-0 h-[46px] flex flex-col items-center justify-center gap-1 rounded-lg bg-gray-100 px-1 ${className}`}>
            {children}
        </div>
    );
}

export function GoalProgress({ gained, target, size = 'md' }: {
    gained: number;
    target: number | null;
    size?: 'sm' | 'md';
}) {
    const ratio = target ? gained / target : 0;
    const reached = target !== null && gained >= target - 0.05;
    return (
        <>
            <span
                data-e2e="goal-progress-text"
                className={`${size === 'sm' ? 'text-[13px]' : 'text-[14px]'} leading-none font-semibold tabular-nums whitespace-nowrap text-gray-800`}
            >
                +{formatPoints(gained, 1)}
                {target !== null && <span className="font-normal text-gray-400">/{formatPoints(target, 1)}</span>}
            </span>
            {target === null ? (
                <span className="text-[11px] leading-none text-gray-400">без цели</span>
            ) : (
                <span data-e2e="goal-progress-bar" className="block w-full">
                    <ProgressBar
                        pulse={staticPulse(reached ? 1 : Math.min(1, Math.max(0, ratio)))}
                        fill={`hsl(${goalHue(ratio)} 78% 48%)`}
                        height={size === 'sm' ? 8 : 10}
                    />
                </span>
            )}
        </>
    );
}

export function GoalBox({ gained, target, className = '', size }: {
    gained: number;
    target: number | null;
    className?: string;
    size?: 'sm' | 'md';
}) {
    return (
        <StatBox className={`px-1.5 ${className}`}>
            <GoalProgress gained={gained} target={target} size={size} />
        </StatBox>
    );
}
