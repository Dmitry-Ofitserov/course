import { autocompletion, type Completion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { conditionCatalog } from './conditionMounts';

const OPEN_ARGUMENT = /open\s*\(\s*[rbuf]{0,2}(['"])([^'"\n]*)$/i;

async function conditionFiles(context: CompletionContext): Promise<CompletionResult | null> {
    const line = context.state.doc.lineAt(context.pos);
    const typed = OPEN_ARGUMENT.exec(line.text.slice(0, context.pos - line.from));
    if (!typed) return null;

    const names = await conditionCatalog();
    if (!names.length) return null;

    const options: Completion[] = names.map((name) => ({ label: name, type: 'file', detail: 'файл условия' }));
    return {
        from: context.pos - typed[2].length,
        options,
        validFor: /^[^'"\n]*$/,
    };
}

export const conditionFileCompletion = autocompletion({ override: [conditionFiles] });
