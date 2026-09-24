'use client';

export default function StatusDot({ online, focused }: { online: boolean; focused: boolean }) {
    const color = !online ? 'bg-gray-300' : focused ? 'bg-green-500' : 'bg-amber-400';
    const label = !online ? 'Не в сети' : focused ? 'В сети' : 'Вкладка неактивна';
    return <span title={label} className={`w-2 h-2 rounded-full shrink-0 ${color}`} />;
}
