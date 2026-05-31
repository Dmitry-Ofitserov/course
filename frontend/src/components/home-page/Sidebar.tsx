// src/components/Sidebar.tsx (updated)
import { Home, BookOpen, List, Edit, BarChart, User } from 'lucide-react';

interface SidebarProps {
  className?: string;
}

export default function Sidebar({ className }: SidebarProps) {
  return (
    <aside className={`w-16 bg-white flex flex-col items-center py-4 gap-6 ${className || ""}`}>
      <button><User size={24} /></button>
      <button><Home size={24} /></button>
      <button><BookOpen size={24} /></button>
      <button><List size={24} /></button>
      <button><Edit size={24} /></button>
      <button><BarChart size={24} /></button>
      {/* You can add custom icons (VK, Telegram) as <img src="..." /> */}
    </aside>
  );
}