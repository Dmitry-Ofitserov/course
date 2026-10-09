'use client';

import { useMemo, useState } from 'react';
import { cleanupContentFiles, saveSolutions, uploadContentFile, type CorrectSolutions } from '@/lib/utils/api';
import { useSolutionDrafts } from '@/lib/stores/useSolutionDrafts';
import { pagesForSave, toEditablePages, type EditablePage } from '@/components/theory/SolutionPages';
import { pageHtml } from '@/lib/utils/richPage';
import { codeTabCount, isHiddenItem, spreadsheetName, toggleSpreadsheet, withCode } from '@/lib/utils/solutions';

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';
export const ANALYTICAL_BASE = `${API_URL}/uploads/correct-solutions/analytical`;
export const SPREADSHEET_BASE = `${API_URL}/uploads/correct-solutions/spreadsheet`;

const pageShape = (pages: EditablePage[]) => JSON.stringify(pages.map(({ html, hidden }) => [html, !!hidden]));

export function useSolutionEditing(
    attemptId: number | undefined,
    saved: CorrectSolutions,
    onSaved: (solutions: CorrectSolutions) => void,
) {
    const drafts = useSolutionDrafts((s) => (attemptId ? s.drafts[attemptId] : undefined));
    const store = useSolutionDrafts.getState;
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [epoch, setEpoch] = useState(0);

    const savedPages = useMemo(
        () => toEditablePages(saved.analytical.map((page) =>
            typeof page === 'string' ? pageHtml(page, ANALYTICAL_BASE) : { html: page.html, hidden: page.hidden },
        )),
        [saved.analytical, epoch],
    );
    const pages = drafts?.pages ?? savedPages;
    const codes = Array.from({ length: codeTabCount(saved.code) }, (_, i) => saved.code[i] ?? '');

    const write = async (patch: Parameters<typeof saveSolutions>[1]) => {
        if (!attemptId) return null;
        setBusy(true);
        setError(null);
        const result = await saveSolutions(attemptId, patch);
        setBusy(false);
        if (!result) {
            setError('Не удалось сохранить');
            return null;
        }
        onSaved(result);
        return result;
    };

    return {
        busy,
        error,
        epoch,
        pages,
        pagesDirty: drafts?.pages != null,
        codeOf: (index: number) => drafts?.code[index] ?? codes[index] ?? '',
        codeDirty: (index: number) => drafts?.code[index] !== undefined,
        editCode: (index: number, value: string) => {
            if (attemptId) store().setCode(attemptId, index, value, codes[index] ?? '');
        },
        saveCode: async (index: number) => {
            const value = drafts?.code[index];
            if (!attemptId || value === undefined) return;
            if (await write({ code: withCode(codes, index, value) })) store().dropCode(attemptId, index);
        },
        revertCode: (index: number) => {
            if (attemptId) store().dropCode(attemptId, index);
        },
        addCode: async () => (await write({ code: [...codes, ''] })) ? codes.length : null,
        removeCode: async (index: number) => {
            if (!attemptId) return false;
            if (!(await write({ code: codes.filter((_, i) => i !== index) }))) return false;
            store().removeCodeTab(attemptId, index);
            return true;
        },
        editPages: (next: EditablePage[]) => {
            if (attemptId) store().setPages(attemptId, pageShape(next) === pageShape(savedPages) ? null : next);
        },
        savePages: async () => {
            if (!attemptId || drafts?.pages == null) return;
            const uploads = drafts.uploads;
            if (await write({ analytical: pagesForSave(drafts.pages), session_uploads: { analytical: uploads } })) {
                store().dropPages(attemptId);
                setEpoch((e) => e + 1);
            }
        },
        revertPages: async () => {
            if (!attemptId) return;
            const uploads = store().dropPages(attemptId);
            setEpoch((e) => e + 1);
            if (uploads.length) await cleanupContentFiles(attemptId, { analytical: uploads, spreadsheet: [], condition: [] });
        },
        uploadImage: async (file: File) => {
            if (!attemptId) return null;
            const filename = await uploadContentFile(attemptId, 'analytical', file);
            if (!filename) return null;
            store().addUpload(attemptId, filename);
            return `${ANALYTICAL_BASE}/${filename}`;
        },
        spreadsheetNames: saved.spreadsheet.map(spreadsheetName),
        spreadsheetHidden: (name: string) => saved.spreadsheet.some((entry) => spreadsheetName(entry) === name && isHiddenItem(entry)),
        uploadSpreadsheets: async (files: FileList | null) => {
            if (!files || !attemptId) return;
            setBusy(true);
            const names: string[] = [];
            for (const file of Array.from(files)) {
                const filename = await uploadContentFile(attemptId, 'spreadsheet', file);
                if (filename) names.push(filename);
            }
            setBusy(false);
            if (names.length < files.length) setError('Не все файлы загрузились');
            if (!names.length) return;
            await write({
                spreadsheet: [...saved.spreadsheet, ...names.map((name) => ({ name, hidden: true }))],
                session_uploads: { spreadsheet: names },
            });
        },
        deleteSpreadsheet: (name: string) =>
            write({ spreadsheet: saved.spreadsheet.filter((entry) => spreadsheetName(entry) !== name) }),
        reorderSpreadsheet: (from: number, to: number) => {
            const next = [...saved.spreadsheet];
            const [moved] = next.splice(from, 1);
            next.splice(to, 0, moved);
            return write({ spreadsheet: next });
        },
        toggleSpreadsheet: (name: string) => write({ spreadsheet: toggleSpreadsheet(saved.spreadsheet, name) }),
    };
}
