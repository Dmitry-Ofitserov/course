import { describe, expect, it } from 'vitest';
import { codeTabCount, spreadsheetName, toggleSpreadsheet, visibleToStudents, withCode } from '@/lib/utils/solutions';

describe('correct solutions', () => {
    it('always gives the tutor one code tab', () => {
        expect(codeTabCount([])).toBe(1);
        expect(codeTabCount(['a', 'b'])).toBe(2);
    });

    it('writes a code tab past the end by padding with empty ones', () => {
        expect(withCode([], 0, 'print(1)')).toEqual(['print(1)']);
        expect(withCode(['a'], 2, 'c')).toEqual(['a', '', 'c']);
        expect(withCode(['a', 'b'], 0, 'x')).toEqual(['x', 'b']);
    });

    it('shows students only written code and unhidden files', () => {
        expect(visibleToStudents({ code: [], analytical: [], spreadsheet: [] }))
            .toEqual({ code: [false], analytical: false, spreadsheet: false });
        expect(visibleToStudents({
            code: ['print(1)', '  \n'],
            analytical: [{ html: '<p>a</p>', hidden: true }],
            spreadsheet: ['old.xlsx'],
        })).toEqual({ code: [true, false], analytical: false, spreadsheet: true });
        expect(visibleToStudents({ code: [''], analytical: ['legacy.png'], spreadsheet: [{ name: 'a.xlsx', hidden: true }] }))
            .toEqual({ code: [false], analytical: true, spreadsheet: false });
    });

    it('toggles a spreadsheet file by name, legacy names included', () => {
        const entries = ['old.xlsx', { name: 'new.xlsx', hidden: true }];
        expect(toggleSpreadsheet(entries, 'old.xlsx')).toEqual([{ name: 'old.xlsx', hidden: true }, entries[1]]);
        expect(toggleSpreadsheet(entries, 'new.xlsx')).toEqual(['old.xlsx', { name: 'new.xlsx', hidden: false }]);
        expect(entries.map(spreadsheetName)).toEqual(['old.xlsx', 'new.xlsx']);
    });
});
