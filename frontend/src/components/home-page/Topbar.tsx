'use client';
import React, { ReactNode } from 'react';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useViewedUserId } from '@/lib/stores/useViewStore';
import { useProgressPulse } from '@/lib/utils/progressPulse';
import { ProgressBar, ProgressDelta } from '@/components/ProgressBar';
import SessionBox from '@/components/home-page/SessionBox';
import GoalBar from '@/components/home-page/GoalBar';
import ConversionHover from '@/components/home-page/ConversionHover';
import { useHomeworkFlags } from '@/lib/stores/useHomeworkStore';
import { GoalProgress, StatBox } from '@/components/lessons/LessonStats';
import { useLessonTarget } from '@/lib/stores/useLessonTarget';
import { useConversion } from '@/lib/stores/useConversion';
import HomeworkPopover from '@/components/home-page/HomeworkPopover';

interface TopbarProps {
  children?: ReactNode;
  className?: string;
}

function CurrentLessonBox() {
  useConversion();
  const viewedUserId = useViewedUserId();
  const target = useLessonTarget();
  const { tasks: all, lessons } = useHomeworkFlags(viewedUserId);
  if (viewedUserId == null) return null;
  const tasks = [...all, ...lessons].filter((task) => !task.next);
  const solved = tasks.filter((task) => task.solved).length;
  return (
    <div data-e2e="current-lesson" className="flex items-stretch gap-1.5">
      <HomeworkPopover tasks={all} lessons={lessons}>
        <StatBox className="w-[54px] h-[38px]">
          <span className="text-[11px] leading-none text-gray-500">дз</span>
          <span className="text-[13px] leading-none font-semibold tabular-nums text-gray-800">
            {tasks.length ? `${solved}/${tasks.length}` : '—'}
          </span>
        </StatBox>
      </HomeworkPopover>
      <StatBox className="w-[86px] h-[38px] px-1.5">
        {target ? (
          <GoalProgress gained={target.gainedSecondary} target={target.targetSecondary} size="sm" />
        ) : (
          <span className="text-[11px] leading-tight text-center text-gray-400">урок не начат</span>
        )}
      </StatBox>
    </div>
  );
}

export default function Topbar({ className }: TopbarProps) {
  const { progressData } = useProgressStore();
  const viewedUserId = useViewedUserId();
  const secondary = useProgressPulse((progressData?.secondaryScore ?? 0) / 100, viewedUserId);
  const primary = useProgressPulse((progressData?.primaryScore ?? 0) / 29, viewedUserId);
  useConversion();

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

      <div className="w-[160px] shrink-0 flex items-center justify-end pr-4">
        <CurrentLessonBox />
      </div>
    </header>
  );
}
