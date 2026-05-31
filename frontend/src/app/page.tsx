import Miscellaneous from '@/components/home-page/Miscellaneous';
import TaskColumn from '@/components/home-page/TaskColumn';
import DataInitializer from './providers/DataInitializer';

export default function HomePage() {

    return (
        <DataInitializer>
            <div className="flex justify-center items-center relative w-full h-full overflow-auto p-10">
                <div className="relative h-[541px] w-[1350px]">
                    <div className="absolute top-0 left-0">
                        <img src="group-icons/analitic.svg" className="absolute left-1/2 -translate-x-1/2 -translate-y-9 w-8"/>
                        <TaskColumn type="analytical" title="Аналитическое решение" tasks={[
                            { id: "1", title: 'Дороги', progress: 50, medals: [0, 1, 2]},
                            { id: "4", title: 'Условие Фано', progress: 50, medals: [0, 1, 2] },
                            { id: "7", title: 'Вес картинки и звука', progress: 50, medals: [0, 1, 2] },
                            { id: "11", title: 'Вес текста', progress: 50, medals: [0, 1, 2] },
                            { id: "10", title: 'Поиск слов в тексте', progress: 50, medals: [0, 1, 2] },
                        ]} />
                    </div>
                    <div className="flex justify-center absolute top-0 left-[210px]">
                        <div className="flex absolute -translate-y-9">
                            <img 
                                src="group-icons/spreadsheet.svg" 
                                className="w-8"
                            />
                            <div className="h-[32px] bg-white rounded-[6px] flex flex-1 border-2 border-gray-200 ml-[10px]">
                                <div className="flex justify-center items-center bg-white text-[10px] h-full w-[34px] text-green-600 rounded-l-[6px] border-r-2 border-gray-200">
                                    {50}%
                                </div>
                                <div className="w-full">
                                    <div className="h-[22px] flex items-center justify-center px-2 text-[11px] font-medium text-center overflow-hidden break-words text-ellipsis text-black">
                                        Введение
                                    </div>
                                    <div className="flex justify-center">
                                        <div className="w-[90%] h-[4px] bg-gray-200 rounded">
                                            <div className="h-full bg-green-500 rounded" style={{ width: `${50}%` }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <TaskColumn type="spreadsheet" title="Электронные таблицы" tasks={[
                            { id: "3", title: 'Таблицы товаров', progress: 50, medals: [0, 1, 2] },
                            { id: "9", title: 'Условия для строки чисел', progress: 50, medals: [0, 1, 2] },
                            { id: "18", title: 'Ходы по клеткам', progress: 50, medals: [0, 1, 2] },
                            { id: "22", title: 'Сдвиги процессов', progress: 50, medals: [0, 1, 2] }
                        ]} />
                    </div>
                    <div className="absolute top-0 left-[420px]">
                        <TaskColumn type="code" title="Основы Python" tasks={[
                            { id: "2", title: 'Таблица истинности', progress: 50, medals: [0, 1, 2] },
                            { id: "8", title: 'Комбинаторика', progress: 50, medals: [0, 1, 2] },
                            { id: "12", title: 'Замена символов строки', progress: 50, medals: [0, 1, 2] },
                            { id: "14", title: 'Системы счисления', progress: 50, medals: [0, 1, 2] },
                            { id: "5", title: '', progress: 50, medals: [0, 1, 2] },
                            { id: "15", title: 'Сдвиги процессов', progress: 50, medals: [0, 1, 2] },
                        ]} />
                    </div>
                    <div className="flex justify-center absolute top-0 left-[630px]">
                        <div className="flex absolute -translate-y-9">
                            <img 
                                src="group-icons/python.svg" 
                                className="w-8"
                            />
                            <div className="h-[32px] bg-white rounded-[6px] flex flex-1 border-2 border-gray-200 ml-[10px]">
                                <div className="flex justify-center items-center bg-white text-[10px] h-full w-[34px] text-green-600 rounded-l-[6px] border-r-2 border-gray-200">
                                    {50}%
                                </div>
                                <div className="w-full">
                                    <div className="h-[22px] flex items-center justify-center px-2 text-[11px] font-medium text-center overflow-hidden break-words text-ellipsis text-black">
                                        Введение
                                    </div>
                                    <div className="flex justify-center">
                                        <div className="w-[90%] h-[4px] bg-gray-200 rounded">
                                            <div className="h-full bg-green-500 rounded" style={{ width: `${50}%` }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <TaskColumn type="code" title="Рекурсивные функции" tasks={[
                            { id: "16", title: 'Переписывание функции', progress: 50, medals: [0, 1, 2] },
                            { id: "23", title: 'Ходы из числа в число', progress: 50, medals: [0, 1, 2] },
                            { id: "19-21", title: 'Кучи камней', progress: 50, medals: [0, 1, 2] },
                        ]} />
                    </div>
                    <div className="absolute top-0 left-[840px]">
                        <TaskColumn type="code" title="Сложные алгоритмы" tasks={[
                            { id: "25", title: 'Маски и делители', progress: 50, medals: [0, 1, 2] },
                            { id: "13", title: 'IP-адреса', progress: 50, medals: [0, 1, 2] },
                            { id: "17", title: 'Пары/тройки чисел в файле', progress: 50, medals: [0, 1, 2] },
                            { id: "27", title: 'Кластеры звезд', progress: 50, medals: [0, 1, 2] },
                            { id: "24", title: 'Строка в файле', progress: 50, medals: [0, 1, 2] },
                            { id: "26", title: 'Уникальные условия для файла', progress: 50, medals: [0, 1, 2] }
                        ]} />
                    </div>
                    <div className="absolute top-0 left-[630px] top-[425px]">
                        <TaskColumn type="code" title="Переписывание кода" tasks={[
                            { id: "6", title: 'Черепаха', progress: 50, medals: [0, 1, 2] },
                        ]} />
                    </div>
                    <div className="absolute left-[1100px] top-[0px]">
                        <Miscellaneous 
                            goals={{
                                streak: 0,
                                scoreBefore: 0,
                                scoreAfter: 0,
                                scoreTest: 0
                            }}
                            tests={[{
                                score: 83,
                                title: "Основная волна 2024",
                                date: "16.03.2025"
                            }]}
                            leaderboard={{
                                place: "0",
                                completionCount: "0"
                            }}
                            videos={{
                                test: "",
                                task: ""
                            }}
                        />
                    </div>
                </div>
            </div>
        </DataInitializer>
    );
}
