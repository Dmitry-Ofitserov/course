export default function Loading() {
    return (
        <div className="flex h-full p-[40px] overflow-hidden">
            <div className="flex flex-col h-full min-w-0 flex-1">
                <div className="h-[42px] mb-[10px] rounded-[8px] bg-gray-200 animate-pulse" />
                <div className="flex-1 min-h-0 flex flex-col">
                    <div className="shrink-0 h-[calc(50%-14px)] rounded-[8px] bg-gray-200 animate-pulse" />
                    <div className="h-[28px]" />
                    <div className="flex-1 rounded-[8px] bg-gray-200 animate-pulse" />
                </div>
            </div>
            <div className="w-[320px] ml-[20px] rounded-[8px] bg-gray-200 animate-pulse" />
        </div>
    );
}
