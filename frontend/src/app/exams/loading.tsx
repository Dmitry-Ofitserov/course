export default function Loading() {
    return (
        <div className="p-6">
            <h1 className="text-2xl font-bold mb-6">Экзамены</h1>
            <div className="flex gap-6 items-start">
                <div className="w-[280px] shrink-0">
                    <div className="h-[180px] rounded-xl border border-gray-200 bg-white animate-pulse" />
                </div>
                <div className="flex-1 min-w-0 grid grid-cols-2 gap-4 items-start">
                    {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-[220px] rounded-xl border border-gray-200 bg-white animate-pulse" />
                    ))}
                </div>
                <div className="w-[440px] shrink-0 flex flex-col gap-4">
                    {[0, 1].map((i) => (
                        <div key={i} className="h-[220px] rounded-xl border border-gray-200 bg-white animate-pulse" />
                    ))}
                </div>
            </div>
        </div>
    );
}
