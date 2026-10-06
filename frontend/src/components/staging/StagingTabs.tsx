'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Archive, ArrowRightLeft, FilePenLine, ListOrdered, Timer } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import StagingBoard from './StagingBoard';
import BackupsPanel from './BackupsPanel';
import AnswerCountsPanel from './AnswerCountsPanel';
import ConversionPanel from './ConversionPanel';
import AnswerCooldownPanel from './AnswerCooldownPanel';

const TABS = [
    { key: 'drafts', title: 'Черновики', icon: FilePenLine },
    { key: 'answers', title: 'Поля ответа', icon: ListOrdered },
    { key: 'conversion', title: 'Перевод баллов', icon: ArrowRightLeft },
    { key: 'cooldown', title: 'Пауза ответа', icon: Timer },
    { key: 'backups', title: 'Резервные копии', icon: Archive },
] as const;

export default function StagingTabs() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const requested = params.get('tab');
    const tab = requested === 'backups' || requested === 'answers' || requested === 'conversion' || requested === 'cooldown' ? requested : 'drafts';

    if (!isTeacher) return <StagingBoard />;

    return (
        <div>
            <div className="px-6 pt-5 max-w-5xl mx-auto">
                <div className="inline-flex gap-1 p-1 rounded-xl bg-gray-100">
                    {TABS.map(({ key, title, icon: Icon }) => (
                        <button
                            key={key}
                            onClick={() => router.replace(key === 'drafts' ? pathname : `${pathname}?tab=${key}`)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg ${
                                tab === key
                                    ? 'bg-white text-gray-800 font-semibold shadow-sm'
                                    : 'text-gray-500 hover:text-gray-700'
                            }`}
                        >
                            <Icon size={15} />
                            {title}
                        </button>
                    ))}
                </div>
            </div>
            {tab === 'backups' ? <BackupsPanel />
                : tab === 'answers' ? <AnswerCountsPanel />
                : tab === 'conversion' ? <ConversionPanel />
                : tab === 'cooldown' ? <AnswerCooldownPanel />
                : <StagingBoard />}
        </div>
    );
}
