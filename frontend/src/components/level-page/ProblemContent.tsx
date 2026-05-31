'use client'

import { AttemptData } from "@/app/tasks/[id]/variations/[VariationOrder]/levels/[level]/page"
import { TASKS_TYPES } from "@/lib/constants";
import { useEffect, useState } from "react";
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

const API_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000';

const DescriptionTab = ({ content }: { content: string }) => (
    <div dangerouslySetInnerHTML={{ __html: content }} />
);

const AnalyticalTab = ({ content }: { content: string[] }) => (
    <div className="space-y-4">
        { content.map((filename, idx) => (
            <img
                key={ idx }
                src={ `${API_URL}/uploads/correct-solutions/analytical/${filename}` }
                alt={ `Solution ${idx+1}` }
                className="max-w-full h-auto border rounded"
                onError={(e) => {
                    e.currentTarget.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="%23f0f0f0"/><text x="10" y="55" font-family="Arial" font-size="14" fill="%23999">Image not found</text></svg>';
                }}
            />
        ))}
    </div>
)

const SpreadsheetTab = ({ content }: { content: string[] }) => (
    <div className="space-y-2">
        {content.map((filename, idx) => {
            const displayName = filename.split('_').slice(3).join('_') || filename;
            
            return (
                <a
                    key={idx}
                    href={`${API_URL}/uploads/correct-solutions/spreadsheet/${filename}`}
                    download
                    className="flex items-center gap-2 p-3 bg-gray-100 rounded hover:bg-gray-200 transition-colors"
                >
                    <span className="text-xl">📊</span>
                    <span className="flex-1">{displayName}</span>
                    <span className="text-sm text-gray-500">
                        {filename.endsWith('.xlsx') ? 'Excel' : 'Spreadsheet'}
                    </span>
                </a>
            );
        })}
    </div>
);

const CodeTab = ({ content }: { content: string }) => (
    <div className="rounded overflow-hidden">
        <SyntaxHighlighter
            language="python"
            style={vscDarkPlus}
            customStyle={{
                margin: 0,
                padding: "12px",
                fontSize: "14px",
                borderRadius: "8px",
            }}
            codeTagProps={{
                style: {
                    fontSize: "14px",
                    lineHeight: "1.1",
                }
            }}
        >
            {content}
        </SyntaxHighlighter>
    </div>
);

const tabComponents = {
    description: DescriptionTab,
    code: CodeTab,
    analytical: AnalyticalTab,
    spreadsheet: SpreadsheetTab,
}



export default function ProblemContent(
{ 
    taskId,
    currentAttemptData
}: {
    taskId: number, 
    currentAttemptData: AttemptData,
}) {
    const [ activeIndex, setActiveIndex ] = useState(0);

    useEffect(() => {
        setActiveIndex(0);
    }, [currentAttemptData]);
    
    const taskType = TASKS_TYPES[taskId];
    const solutionsData = currentAttemptData?.content?.correctSolutions || {}
    const isSolved = currentAttemptData?.content?.correctAnswer?.length > 0;

    const tabsArray = [{ type: "description", content: currentAttemptData?.content?.text || "" }];
    ["analytical", "spreadsheet", "code"].forEach((type) => {
        for (let i = 0; i < (solutionsData[type]?.len || 0); i++) {
            tabsArray.push({
                type: type,
                content: isSolved ? solutionsData[type].content[i] : null
            });
        }
    })

    if (activeIndex >= tabsArray.length) {
        setActiveIndex(0);
    }

    const activeTab = tabsArray[activeIndex];
    if (!activeTab) return null;
    const TabComponent = tabComponents[activeTab.type as keyof typeof tabComponents];

    const getIcon = (type: string) => {
        switch(type) {
            case 'description':
                return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M8.5 17.5H15.5V16.5H8.5V17.5ZM8.5 13.5H15.5V12.5H8.5V13.5ZM6.6155 21C6.15517 21 5.77083 20.8458 5.4625 20.5375C5.15417 20.2292 5 19.8448 5 19.3845V4.6155C5 4.15517 5.15417 3.77083 5.4625 3.4625C5.77083 3.15417 6.15517 3 6.6155 3H14.5L19 7.5V19.3845C19 19.8448 18.8458 20.2292 18.5375 20.5375C18.2292 20.8458 17.8448 21 17.3845 21H6.6155ZM14 8V4H6.6155C6.4615 4 6.32042 4.06408 6.19225 4.19225C6.06408 4.32042 6 4.4615 6 4.6155V19.3845C6 19.5385 6.06408 19.6796 6.19225 19.8078C6.32042 19.9359 6.4615 20 6.6155 20H17.3845C17.5385 20 17.6796 19.9359 17.8078 19.8078C17.9359 19.6796 18 19.5385 18 19.3845V8H14Z" fill="black" stroke="black" strokeWidth="0.5"/>
                    </svg>

            case 'analytical':
                return <svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#000000"><path d="M80 0v-80h800V0H80Zm160-286.92h42.92l352-351.77-21.3-22.08-21.85-21.08-351.77 352v42.93Zm-40 40v-100l448.77-448.54q6.38-6.39 13.96-9.31 7.58-2.92 15.44-2.92 7.86 0 15.23 2.92t13.98 9.54l41.16 41.38q6.61 6.39 9.42 13.82 2.81 7.44 2.81 15.37 0 7.43-2.93 15.13-2.92 7.7-9.3 14.07L300-246.92H200Zm520.77-477.85-42.92-42.92 42.92 42.92Zm-85.85 86.08-21.3-22.08-21.85-21.08 43.15 43.16Z"/></svg>                
            case 'spreadsheet':
                return <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <g clipPath="url(#clip0_1509_698)">
                            <path d="M11.5501 6.32275e-05C11.5422 0.00318823 11.5329 0.00787575 11.5251 0.0125632L0.325052 2.13756C0.134427 2.1735 -0.0030728 2.34225 5.22039e-05 2.53756V17.4626C-0.0030728 17.6579 0.134427 17.8266 0.325052 17.8626L11.5251 19.9876C11.6407 20.0094 11.761 19.9797 11.8532 19.9048C11.9438 19.8298 11.9985 19.7188 12.0001 19.6001V17.6001H18.8001C19.2376 17.6001 19.6001 17.2376 19.6001 16.8001V3.20006C19.6001 2.76256 19.2376 2.40006 18.8001 2.40006H12.0001V0.400063C12.0016 0.284438 11.9516 0.175063 11.8657 0.0985008C11.7797 0.0219382 11.6641 -0.0139993 11.5501 6.32275e-05ZM11.2001 0.875063V2.61256C11.1469 2.7235 11.1469 2.85163 11.2001 2.96256V17.1251C11.1891 17.1782 11.1891 17.2344 11.2001 17.2876V19.1251L0.800052 17.1376V2.86256L11.2001 0.875063ZM12.0001 3.20006H18.8001V16.8001H12.0001V14.8001H13.6001V14.0001H12.0001V11.6001H13.6001V10.8001H12.0001V8.80006H13.6001V8.00006H12.0001V6.00006H13.6001V5.20006H12.0001V3.20006ZM14.4001 5.20006V6.00006H17.6001V5.20006H14.4001ZM2.67505 6.27506L4.86255 10.0126L2.47505 13.7501H4.47505L5.77505 11.3376C5.86568 11.1048 5.92505 10.9266 5.95005 10.8126H5.96255C6.01411 11.0563 6.06411 11.2219 6.11255 11.3126L7.41255 13.7501H9.40005L7.10005 9.97506L9.33755 6.27506H7.46255L6.27505 8.48756C6.16099 8.77663 6.07974 9.00475 6.03755 9.15006H6.02505C5.95943 8.90631 5.88443 8.68913 5.80005 8.51256L4.72505 6.27506H2.67505ZM14.4001 8.00006V8.80006H17.6001V8.00006H14.4001ZM14.4001 10.8001V11.6001H17.6001V10.8001H14.4001ZM14.4001 14.0001V14.8001H17.6001V14.0001H14.4001Z" fill="black" stroke="black"/>
                        </g>
                        <defs>
                            <clipPath id="clip0_1509_698">
                                <rect width="20" height="20" fill="white"/>
                            </clipPath>
                        </defs>
                    </svg>
                    
            case 'code':
                return <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <g clipPath="url(#clip0_1509_707)">
                            <path d="M10 0.800049C8.37661 0.800049 7.27505 1.18755 6.57505 1.75005C5.87505 2.31255 5.60005 3.03599 5.60005 3.63755V5.60005H9.60005V6.00005H3.63755C2.9063 6.00005 2.16411 6.31724 1.63755 6.98755C1.11099 7.65786 0.800049 8.65786 0.800049 10C0.800049 11.3422 1.11099 12.3422 1.63755 13.0125C2.16411 13.6829 2.9063 14 3.63755 14H5.60005V16.3625C5.60005 16.9641 5.87505 17.6875 6.57505 18.25C7.27505 18.8125 8.37661 19.2 10 19.2C11.6235 19.2 12.725 18.8125 13.425 18.25C14.125 17.6875 14.4 16.9641 14.4 16.3625V14.4H10.4V14H16.3625C17.0938 14 17.836 13.6829 18.3625 13.0125C18.8891 12.3422 19.2 11.3422 19.2 10C19.2 8.65786 18.8891 7.65786 18.3625 6.98755C17.836 6.31724 17.0938 6.00005 16.3625 6.00005H14.4V3.63755C14.4 3.02036 14.1266 2.29536 13.425 1.73755C12.7235 1.17974 11.6219 0.800049 10 0.800049ZM10 1.60005C11.4985 1.60005 12.4063 1.95005 12.925 2.36255C13.4438 2.77505 13.6 3.25474 13.6 3.63755V8.40005C13.6 9.06255 13.0625 9.60005 12.4 9.60005H7.60005C6.77661 9.60005 6.06724 10.1079 5.76255 10.825C5.71099 10.9438 5.66411 11.0704 5.63755 11.2C5.61099 11.3297 5.60005 11.4625 5.60005 11.6V13.2H3.63755C3.12974 13.2 2.65942 13.0016 2.27505 12.5125C1.89067 12.0235 1.60005 11.2172 1.60005 10C1.60005 8.78286 1.89067 7.97661 2.27505 7.48755C2.65942 6.99849 3.12974 6.80005 3.63755 6.80005H10.4V4.80005H6.40005V3.63755C6.40005 3.27974 6.55474 2.79224 7.07505 2.37505C7.59536 1.95786 8.50317 1.60005 10 1.60005ZM8.00005 2.80005C7.55942 2.80005 7.20005 3.15942 7.20005 3.60005C7.20005 4.04067 7.55942 4.40005 8.00005 4.40005C8.44067 4.40005 8.80005 4.04067 8.80005 3.60005C8.80005 3.15942 8.44067 2.80005 8.00005 2.80005ZM14.4 6.80005H16.3625C16.8704 6.80005 17.3407 6.99849 17.725 7.48755C18.1094 7.97661 18.4 8.78286 18.4 10C18.4 11.2172 18.1094 12.0235 17.725 12.5125C17.3407 13.0016 16.8704 13.2 16.3625 13.2H9.60005V15.2H13.6V16.3625C13.6 16.7204 13.4454 17.2079 12.925 17.625C12.4047 18.0422 11.4969 18.4 10 18.4C8.50317 18.4 7.59536 18.0422 7.07505 17.625C6.55474 17.2079 6.40005 16.7204 6.40005 16.3625V11.6C6.40005 11.5172 6.40942 11.4407 6.42505 11.3625C6.53755 10.8157 7.02036 10.4 7.60005 10.4H12.4C13.4985 10.4 14.4 9.49849 14.4 8.40005V6.80005ZM12 15.6C11.5594 15.6 11.2 15.9594 11.2 16.4C11.2 16.8407 11.5594 17.2 12 17.2C12.4407 17.2 12.8 16.8407 12.8 16.4C12.8 15.9594 12.4407 15.6 12 15.6Z" fill="black" stroke="black" strokeWidth="0.5"/>
                        </g>
                        <defs>
                        <clipPath id="clip0_1509_707">
                        <rect width="20" height="20" fill="white"/>
                            </clipPath>
                        </defs>
                    </svg>
            default:
                return null;
        }
    };

    return (
        <>
            <div 
                className="common-container text-[#000] bg-[var(--bg-light)] rounded-[10px] prose max-w-none min-h-[30px] overflow-hidden"
            >
                <div 
                    className={` type-${taskType} flex h-[30px] w-fit rounded-br-[20px] overflow-hidden`}
                    style={{
                        backgroundColor: isSolved ? "var(--type-color-light)" : "transparent"
                    }}
                >
                    { tabsArray.map(( tab, index ) => {
                        const isLocked = !isSolved && index !== 0;
                        return (
                            <button
                                key={ index }
                                onClick={ () => !isLocked && setActiveIndex(index) }
                                className="px-[10px] font-medium transition-colors whitespace-nowrap"
                                style={{
                                    backgroundColor: activeIndex === index ? "var(--type-color)" : "",
                                    cursor: isLocked ? "default" : "pointer",
                                    opacity: isLocked ? 0.5 : 1,
                                }}
                                disabled={ isLocked }
                            >
                                { getIcon(tab?.type) }
                            </button>
                        )
                    })}
                </div>
                <div className="p-[10px]" >
                    <TabComponent content={activeTab.content as string & string[]} />
                </div>
                
            </div>
            
        </>
    )
}