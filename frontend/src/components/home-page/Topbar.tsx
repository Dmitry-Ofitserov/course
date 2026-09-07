'use client';
import React, { ReactNode, useState } from 'react';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import { useViewStore } from '@/lib/stores/useViewStore';
import { ChevronDown, User } from 'lucide-react';

interface TopbarProps {
  children?: ReactNode;
  className?: string;
}

function StudentSelector() {
  const { students, viewedUserId, viewedLogin, setViewedStudent } = useViewStore();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative w-full min-w-0">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 w-full px-3 py-1.5 rounded-lg border-2 border-gray-200 hover:bg-gray-50 text-sm font-medium text-gray-700"
      >
        <User size={16} className="shrink-0" />
        <span className="truncate min-w-0 flex-1 text-left">
          {viewedLogin || 'Выберите ученика'}
        </span>
        <ChevronDown size={16} className="shrink-0" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute top-full left-0 mt-1 w-52 max-h-72 overflow-auto bg-white border-2 border-gray-200 rounded-lg shadow-md z-50">
            {students.length === 0 && (
              <div className="px-3 py-2 text-sm text-gray-400">Нет учеников</div>
            )}
            {students.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setViewedStudent(s.id, s.login);
                  setOpen(false);
                }}
                className={`block w-full text-left px-3 py-2 text-sm truncate hover:bg-gray-100 ${
                  s.id === viewedUserId ? 'bg-green-50 text-green-700 font-medium' : 'text-gray-700'
                }`}
              >
                {s.login}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export default function Topbar({ className }: TopbarProps) {
  const { progressData } = useProgressStore();
  const isTeacher = useAuthStore((s) => s.user?.role === 'teacher');

  return (
    <header className={`w-full h-12 bg-white shadow-md flex items-center ${className || ''}`}>
      <div className="w-[200px] shrink-0 flex items-center px-4">
        {isTeacher && <StudentSelector />}
      </div>

      <div className="flex-1 min-w-0 mx-0 my-auto">
        <div className="relative h-6.5 bg-gray-300 rounded-full overflow-visible">
          <span className="
            absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2
            font-bold text-[25px] text-white
          ">
            {progressData?.secondaryScore?.toFixed(2)}
          </span>
          <div
            className="absolute top-0 left-0 h-full bg-green-400 rounded-l-full overflow-hidden"
            style={{ width: `${progressData?.secondaryScore || 0}%` }}
          >
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center w-[150px]">
        <span className="text-brown-800 font-semibold text-lg whitespace-nowrap">
          {`${progressData?.primaryScore?.toFixed(1) || '0.0'}`}/29
        </span>
      </div>
    </header>
  );
}
