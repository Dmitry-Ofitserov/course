'use client'

import { ChevronUp, ChevronDown } from 'lucide-react';

export type CollapsedPanel = 'top' | 'bottom' | null;

export default function PanelSplitter({ collapsed, onChange }: {
    collapsed: CollapsedPanel;
    onChange: (value: CollapsedPanel) => void;
}) {
    const btn = "w-8 h-5 flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-200 hover:text-gray-800 disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-default";

    return (
        <div className="shrink-0 h-7 flex items-center justify-center gap-1">
            <button
                onClick={() => onChange(collapsed === 'bottom' ? null : 'top')}
                disabled={collapsed === 'top'}
                title={collapsed === 'bottom' ? 'Показать нижнюю панель' : 'Скрыть верхнюю панель'}
                className={btn}
            >
                <ChevronUp size={16} />
            </button>
            <button
                onClick={() => onChange(collapsed === 'top' ? null : 'bottom')}
                disabled={collapsed === 'bottom'}
                title={collapsed === 'top' ? 'Показать верхнюю панель' : 'Скрыть нижнюю панель'}
                className={btn}
            >
                <ChevronDown size={16} />
            </button>
        </div>
    );
}
