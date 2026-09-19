export default function Loading() {
    return (
        <div className="p-6 w-full">
            <div className="flex items-center gap-[12px] mb-6">
                <h1 className="text-2xl font-bold">Теория</h1>
                <div className="flex gap-[6px]">
                    <div className="h-[33px] w-[90px] rounded-[10px] bg-gray-200 animate-pulse" />
                    <div className="h-[33px] w-[110px] rounded-[10px] bg-gray-100 animate-pulse" />
                </div>
            </div>
            {[0, 1, 2].map((i) => (
                <section key={i} className="mb-8">
                    <div className="h-[28px] w-[280px] mb-3 rounded bg-gray-200 animate-pulse" />
                    <div className="flex gap-4">
                        {[0, 1, 2].map((j) => (
                            <div
                                key={j}
                                className="flex-1 max-w-[24rem] aspect-[4/3] rounded-lg bg-gray-200 animate-pulse"
                            />
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}
