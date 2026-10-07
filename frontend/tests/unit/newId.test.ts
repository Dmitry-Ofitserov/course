import { afterEach, describe, expect, it, vi } from 'vitest';
import { newId } from '@/lib/utils/newId';

describe('newId', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('works where randomUUID is missing, as on a plain-HTTP page', () => {
        const real = globalThis.crypto;
        vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => real.getRandomValues(a) });
        const ids = new Set(Array.from({ length: 100 }, newId));
        expect(ids.size).toBe(100);
        for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    });
});
