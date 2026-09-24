import { FileSpreadsheet, FileText, File as FileIcon } from 'lucide-react';
import type { ConditionFile } from '@/lib/utils/level';
import { conditionFileUrl } from '@/lib/utils/api';

const SPREADSHEET_FILE_EXTENSIONS = ['.xlsx', '.xls', '.csv', '.ods'];
const TEXT_FILE_EXTENSIONS = ['.txt'];

export function conditionFileIcon(name: string) {
    const lower = name.toLowerCase();
    if (SPREADSHEET_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        return <FileSpreadsheet size={20} className="text-green-700 shrink-0" />;
    }
    if (TEXT_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
        return <FileText size={20} className="text-blue-700 shrink-0" />;
    }
    return <FileIcon size={20} className="text-gray-500 shrink-0" />;
}

export default function ConditionFiles({
    files,
    urlFor = conditionFileUrl,
}: {
    files: ConditionFile[];
    urlFor?: (file: ConditionFile) => string;
}) {
    if (!files.length) return null;
    return (
        <div className="not-prose flex flex-wrap gap-2 mt-3">
            {files.map((file) => (
                <a
                    key={file.filename}
                    href={urlFor(file)}
                    download={file.name}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-[#000] no-underline hover:bg-gray-100 transition-colors max-w-full"
                >
                    {conditionFileIcon(file.name)}
                    <span className="truncate font-mono">{file.name}</span>
                </a>
            ))}
        </div>
    );
}
