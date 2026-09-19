import { createContext, useContext } from 'react';

export interface BoardMessage {
    type: string;
    id: string;
    [key: string]: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

type Listener = (message: BoardMessage) => void;

export class BoardChannel {
    private listeners = new Map<string, Set<Listener>>();

    constructor(private readonly sendMessage: (message: unknown) => void) {}

    send(message: unknown) {
        this.sendMessage(message);
    }

    subscribe(id: string, listener: Listener): () => void {
        const set = this.listeners.get(id) ?? new Set<Listener>();
        set.add(listener);
        this.listeners.set(id, set);
        return () => {
            set.delete(listener);
            if (!set.size) this.listeners.delete(id);
        };
    }

    dispatch(message: BoardMessage) {
        this.listeners.get(message.id)?.forEach((listener) => listener(message));
    }
}

export const BoardChannelContext = createContext<{
    channel: BoardChannel | null;
    connected: boolean;
    lessonActive: boolean;
}>({
    channel: null,
    connected: false,
    lessonActive: false,
});

export function useBoardChannel() {
    return useContext(BoardChannelContext);
}
