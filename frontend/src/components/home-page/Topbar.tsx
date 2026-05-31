'use client';
import React, { ReactNode } from 'react';
import { useProgressStore } from '@/lib/stores/useProgressStore';
import { ShoppingCart, User } from 'lucide-react';

interface TopbarProps {
  children?: ReactNode;
  className?: string;
}

export default function Topbar({ className }: TopbarProps) {
  const { progressData } = useProgressStore();

  return (
    <header className={`w-full h-12 bg-white shadow-md flex ${className || ''}`}>
      <div className="flex items-center justify-center w-[100px]">
        <button><ShoppingCart size={24} /></button>
      </div>

      <div className="flex-1 min-w-0 mx-0 my-auto">
        <div className="relative h-6.5 bg-gray-300 rounded-full overflow-visible">
          <span className="
            absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2
            font-bold text-[25px] text-white
          ">
            {progressData?.secondaryScore?.toFixed(2)}
          </span>
          <div className="absolute top-1/2 left-[90%] transform -translate-x-1/2 -translate-y-1/2">
            <div className="w-1.5 h-8 bg-red-500 mx-auto"></div>
            <div className="
              flex items-center justify-center absolute top-1/2 left-1/2 h-5.5 transform -translate-x-1/2 -translate-y-1/2
              bg-red-500 text-white text-[16px] font-bold px-2
              rounded-md whitespace-nowrap
            ">
              90
            </div>
          </div>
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