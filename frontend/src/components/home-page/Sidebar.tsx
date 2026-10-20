'use client';
import { Home, ListChecks, SquarePen, BookOpen, GraduationCap, User, Presentation, Eye, PencilLine, BarChart3 } from 'lucide-react';
import { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import UpcomingPublishBadge from '@/components/staging/UpcomingPublishBadge';
import ExamCountdownBadge from '@/components/exams/ExamCountdownBadge';
import ImpersonationExit from '@/components/impersonation/ImpersonationExit';
import DeployAlert from '@/components/staging/DeployAlert';
import NextHomeworkBox from '@/components/lessons/NextHomeworkBox';
import GuestBanner from '@/components/auth/GuestBanner';
import { useStagingStore } from '@/lib/stores/useStagingStore';

function StagingControls() {
  const view = useStagingStore((s) => s.view);
  const count = useStagingStore((s) => s.count);
  const setView = useStagingStore((s) => s.setView);
  const draft = view === 'draft';

  return (
    <div data-e2e="staging-controls" className="flex flex-col items-center gap-1.5">
      <button
        onClick={() => setView(draft ? 'live' : 'draft')}
        aria-label={draft ? 'Черновик' : 'Как ученик'}
        aria-pressed={draft}
        title={
          draft
            ? 'Сейчас видны неопубликованные изменения. Нажмите, чтобы смотреть как ученик'
            : 'Сейчас видно то же, что и ученику. Нажмите, чтобы увидеть черновики'
        }
        className={`flex items-center justify-center w-10 h-10 rounded-xl border-2 ${
          draft
            ? 'border-amber-400 bg-amber-400 text-amber-950'
            : 'border-gray-200 text-gray-500 hover:bg-gray-100 hover:text-gray-800'
        }`}
      >
        {draft ? <PencilLine size={20} /> : <Eye size={20} />}
      </button>
      <div className="relative flex">
        <Link
          href="/staging"
          aria-label="Изменения, ожидающие публикации"
          title="Изменения, ожидающие публикации"
          className={`flex items-center justify-center w-10 h-8 rounded-lg text-sm font-semibold ${
            count > 0 ? 'bg-amber-400 text-amber-950' : 'bg-gray-200 text-gray-500'
          }`}
        >
          {count}
        </Link>
        <DeployAlert />
      </div>
    </div>
  );
}

interface SidebarProps {
  className?: string;
}

interface NavItem {
  key: string;
  Icon: LucideIcon;
  label: string;
  href: string;
  isActive: (pathname: string) => boolean;
}

export default function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);

  const loc = user?.last_location;
  const tasksHref = loc && loc[0] != null ? `/tasks/${loc[0]}` : '/tasks/1';
  const levelHref = loc && loc[1] != null
    ? `/tasks/${loc[1]}/variations/${loc[2]}/levels/${loc[3]}?problem=${loc[4]}`
    : '/tasks/1/variations/1/levels/1?problem=1';

  const items: NavItem[] = [
    { key: 'profile', Icon: User, label: 'Профиль', href: '/account', isActive: (p) => p.startsWith('/account') },
    { key: 'home', Icon: Home, label: 'Главная', href: '/', isActive: (p) => p === '/' },
    { key: 'tasks', Icon: ListChecks, label: 'Задания', href: tasksHref, isActive: (p) => p.startsWith('/tasks') && !p.includes('/levels/') },
    { key: 'level', Icon: SquarePen, label: 'Уровень', href: levelHref, isActive: (p) => p.includes('/levels/') },
    { key: 'board', Icon: Presentation, label: 'Доска', href: '/board', isActive: (p) => p.startsWith('/board') },
    { key: 'theory', Icon: BookOpen, label: 'Теория', href: '/theory', isActive: (p) => p.startsWith('/theory') },
    { key: 'exams', Icon: GraduationCap, label: 'Экзамены', href: '/exams', isActive: (p) => p.startsWith('/exams') },
    ...(user?.role === 'teacher'
      ? [{ key: 'stats', Icon: BarChart3, label: 'Статистика', href: '/stats', isActive: (p: string) => p.startsWith('/stats') }]
      : []),
  ];

  return (
    <aside className={`w-16 bg-white flex flex-col items-center py-4 gap-2 ${className || ''}`}>
      {items.map(({ key, Icon, label, href, isActive }) => {
        const active = isActive(pathname);
        return (
          <Link
            key={key}
            href={href}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            className="relative w-full flex justify-center"
          >
            {active && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 h-7 w-1 rounded-r bg-green-500" />
            )}
            <span
              className={`flex items-center justify-center w-10 h-10 rounded-xl transition-colors ${
                active
                  ? 'bg-green-100 text-green-600'
                  : 'text-gray-500 hover:bg-gray-100 hover:text-gray-800'
              }`}
            >
              <Icon size={22} />
            </span>
          </Link>
        );
      })}
      <div className="mt-auto flex flex-col items-center gap-2">
        {user?.role === 'teacher' && <NextHomeworkBox />}
        {user?.role === 'teacher' && <StagingControls />}
        <ExamCountdownBadge />
        <UpcomingPublishBadge />
        <ImpersonationExit />
        <GuestBanner />
      </div>
    </aside>
  );
}
