'use client';
import React, { ReactNode } from 'react';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar, ProgressDelta } from '@/components/ProgressBar';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import SessionBox from '@/components/home-page/SessionBox';
import GoalBar from '@/components/home-page/GoalBar';
import ConversionHover from '@/components/home-page/ConversionHover';
import { useStagingStore } from '@/lib/stores/useStagingStore';
import { useLessonTarget } from '@/lib/stores/useLessonTarget';
import { useConversion } from '@/lib/stores/useConversion';
import DeployAlert from '@/components/staging/DeployAlert';
import Link from 'next/link';
import { Eye, PencilLine } from 'lucide-react';

interface TopbarProps {
  children?: ReactNode;
  className?: string;
}

function StagingControls() {
  const view = useStagingStore((s) => s.view);
  const count = useStagingStore((s) => s.count);
  const setView = useStagingStore((s) => s.setView);
  const draft = view === 'draft';

  return (
    <div className="flex items-stretch gap-2">
      <button
        onClick={() => setView(draft ? 'live' : 'draft')}
        title={
          draft
            ? 'Сейчас видны неопубликованные изменения. Нажмите, чтобы смотреть как ученик'
            : 'Сейчас видно то же, что и ученику. Нажмите, чтобы увидеть черновики'
        }
        className={`w-[124px] shrink-0 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border-2 text-sm font-semibold ${
          draft
            ? 'border-amber-400 bg-amber-400 text-amber-950'
            : 'border-gray-200 text-gray-600 hover:bg-gray-50'
        }`}
      >
        {draft ? <PencilLine size={16} /> : <Eye size={16} />}
        <span className="whitespace-nowrap">{draft ? 'Черновик' : 'Как ученик'}</span>
      </button>
      <div className="relative w-9 shrink-0 flex">
        <Link
          href="/staging"
          title="Изменения, ожидающие публикации"
          className={`flex-1 flex items-center justify-center rounded-lg border-2 border-transparent text-sm font-semibold ${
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

export default function Topbar({ className }: TopbarProps) {
  const { progressData } = useProgressStore();
  const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');
  const viewedUserId = useViewedUserId();
  const secondary = useProgressPulse((progressData?.secondaryScore ?? 0) / 100, viewedUserId);
  const primary = useProgressPulse((progressData?.primaryScore ?? 0) / 29, viewedUserId);
  const lessonTarget = useLessonTarget();
  useConversion();
  const remaining = lessonTarget ? lessonTarget.endSecondary - (progressData?.secondaryScore ?? 0) : 0;

  return (
    <header className={`w-full h-12 bg-white shadow-md flex items-center ${className || ''}`}>
      <div className="shrink-0 flex items-center pl-4 pr-3">
        <SessionBox />
      </div>

      <div className="flex-1 min-w-0 mx-0 my-auto">
        <GoalBar>
          <ProgressBar
            pulse={secondary}
            height={26}
            aim={lessonTarget && remaining > 0 ? lessonTarget.endSecondary / 100 : null}
            aimTitle={`Цель урока: ещё ${remaining.toFixed(1)} в. (до ${lessonTarget?.endSecondary.toFixed(1)})`}
            label={
              <span className="relative font-bold text-[25px] leading-none tabular-nums inline-block min-w-[6ch] text-center">
                {(secondary.shown * 100).toFixed(2)}
                <ProgressDelta pulse={secondary} digits={2} className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-[15px]" />
              </span>
            }
          />
        </GoalBar>
      </div>

      <div className="flex items-center justify-center w-[150px]">
        <ConversionHover primary={progressData?.primaryScore ?? 0}>
          <span className="relative text-brown-800 font-semibold text-lg whitespace-nowrap tabular-nums inline-block min-w-[7ch] text-center">
            {`${(primary.shown * 29).toFixed(1)}`}/29
            <ProgressDelta pulse={primary} digits={2} scale={29} className="absolute left-full ml-1.5 top-1/2 -translate-y-1/2 pointer-events-none text-sm" />
          </span>
        </ConversionHover>
      </div>

      {isTeacher && (
        <div className="w-[190px] shrink-0 flex items-center justify-end pr-4">
          <StagingControls />
        </div>
      )}
    </header>
  );
}
