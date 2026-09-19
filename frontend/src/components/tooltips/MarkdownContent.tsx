'use client';

import dynamic from 'next/dynamic';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const CodeEditor = dynamic(() => import('@/components/level-page/CodeEditor'), { ssr: false });

const PYTHON_LANGUAGES = new Set(['', 'python', 'py', 'python3']);

function codeOf(children: React.ReactNode): { text: string; language: string } {
    const child = (Array.isArray(children) ? children[0] : children) as any;
    const className: string = child?.props?.className ?? '';
    const match = /language-([\w+-]+)/.exec(className);
    const raw = child?.props?.children;
    const text = (Array.isArray(raw) ? raw.join('') : String(raw ?? '')).replace(/\n$/, '');
    return { text, language: (match?.[1] ?? '').toLowerCase() };
}

export default function MarkdownContent({ text }: { text: string }) {
    if (!text.trim()) return null;

    return (
        <div className="tooltip-rich">
            <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                    p: ({ children }) => <p className="my-[6px]">{children}</p>,
                    h1: ({ children }) => <h1 className="font-subheading my-[8px]">{children}</h1>,
                    h2: ({ children }) => <h2 className="font-subheading my-[8px]">{children}</h2>,
                    h3: ({ children }) => <h3 className="font-content font-semibold my-[6px]">{children}</h3>,
                    ul: ({ children }) => <ul className="list-disc pl-[18px] my-[6px] flex flex-col gap-[2px]">{children}</ul>,
                    ol: ({ children }) => <ol className="list-decimal pl-[18px] my-[6px] flex flex-col gap-[2px]">{children}</ol>,
                    blockquote: ({ children }) => (
                        <blockquote className="border-l-4 border-gray-300 pl-[10px] my-[6px] text-[var(--text-muted)]">
                            {children}
                        </blockquote>
                    ),
                    hr: () => <hr className="my-[10px] border-gray-200" />,
                    a: ({ href, children }) => (
                        <a href={href} target="_blank" rel="noreferrer" className="text-blue-600 underline">
                            {children}
                        </a>
                    ),
                    img: ({ src, alt }) => (
                        <img src={typeof src === 'string' ? src : ''} alt={alt ?? ''} className="max-w-full rounded-[8px] my-[6px]" />
                    ),
                    table: ({ children }) => (
                        <div className="overflow-x-auto my-[6px]">
                            <table className="border-collapse text-[12px]">{children}</table>
                        </div>
                    ),
                    th: ({ children }) => <th className="border border-gray-300 px-[6px] py-[3px] bg-gray-50">{children}</th>,
                    td: ({ children }) => <td className="border border-gray-300 px-[6px] py-[3px]">{children}</td>,
                    code: ({ children }) => (
                        <code className="bg-gray-100 rounded-[4px] px-[4px] py-[1px] font-mono text-[12px]">{children}</code>
                    ),
                    pre: ({ children }) => {
                        const { text: code, language } = codeOf(children);
                        if (!PYTHON_LANGUAGES.has(language)) {
                            return (
                                <pre className="my-[6px] p-[10px] rounded-[8px] bg-gray-100 overflow-x-auto font-mono text-[12px]">
                                    {code}
                                </pre>
                            );
                        }
                        return (
                            <div className="my-[6px] rounded-[8px] border border-gray-200 overflow-hidden">
                                <CodeEditor value={code} onChange={() => {}} readOnly height="auto" />
                            </div>
                        );
                    },
                }}
            >
                {text}
            </ReactMarkdown>
        </div>
    );
}
