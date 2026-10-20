'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Archive, ArrowRightLeft, FilePenLine, ListOrdered, Timer, UserRound } from 'lucide-react';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { confirmLeave } from '@/lib/utils/leaveGuard';
import StagingBoard from './StagingBoard';
import BackupsPanel from './BackupsPanel';
import AnswerCountsPanel from './AnswerCountsPanel';
import ConversionPanel from './ConversionPanel';
import AnswerCooldownPanel from './AnswerCooldownPanel';
import GuestSolutionsPanel from './GuestSolutionsPanel';

const TABS = [
    { key: 'drafts', title: 'Черновики', icon: FilePenLine },
    { key: 'answers', title: 'Поля ответа', icon: ListOrdered },
    { key: 'conversion', title: 'Перевод баллов', icon: ArrowRightLeft },
    { key: 'cooldown', title: 'Пауза ответа', icon: Timer },
    { key: 'guest', title: 'Пробный аккаунт', icon: UserRound },
    { key: 'backups', title: 'Резервные копии', icon: Archive },
] as const;

export default function StagingTabs() {
    const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const requested = params.get('tab');
    const tab = TABS.find(({ key }) => key === requested)?.key ?? 'drafts';

    if (!isTeacher) return <StagingBoard />;

    return (
        <div>
            <div className="px-6 pt-5 max-w-5xl mx-auto">
                <div className="inline-flex gap-1 p-1 rounded-xl bg-gray-100">
                    {TABS.map(({ key, title, icon: Icon }) => (
                        <button
                            key={key}
                            onClick={() => (tab === key || confirmLeave()) && router.replace(key === 'drafts' ? pathname : `${pathname}?tab=${key}`)}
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
                : tab === 'guest' ? <GuestSolutionsPanel />
                : <StagingBoard />}
        </div>
    );
}
