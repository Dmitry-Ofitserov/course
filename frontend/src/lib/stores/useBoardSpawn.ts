import { create } from 'zustand';
import type { Coords } from './useHomeworkStore';

// Открытая доска урока регистрирует здесь, как поставить на неё виджеты задач, — список дз зовёт это с любого места.
export const useBoardSpawn = create<{ spawn: ((problems: Coords[]) => void) | null }>(() => ({ spawn: null }));
