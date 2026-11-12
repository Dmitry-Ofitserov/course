'use client'

import { Plus } from 'lucide-react';

export default function SpawnButton({ onClick, className = '-top-1.5 -right-1.5 z-10' }: { onClick: () => void; className?: string }) {
    return (
        <button
            onClick={onClick}
            title="Открыть в новом виджете рядом"
            aria-label="Открыть в новом виджете рядом"
            className={`absolute ${className} w-3.5 h-3.5 flex items-center justify-center rounded-full border border-gray-400 bg-white text-gray-700 opacity-0 group-hover/nav:opacity-100 focus-visible:opacity-100 hover:bg-gray-800 hover:border-gray-800 hover:text-white transition-opacity`}
        >
            <Plus size={10} strokeWidth={3} />
        </button>
    );
}
