import HomeSidePanels from '@/components/home-page/HomeSidePanels';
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
                        <img src="group-icons/spreadsheet.svg" className="absolute left-1/2 -translate-x-1/2 -translate-y-9 w-8"/>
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
                            { id: "5", title: 'алгоритмы в разных системах', progress: 50, medals: [0, 1, 2] },
                            { id: "15", title: 'Сдвиги процессов', progress: 50, medals: [0, 1, 2] },
                        ]} />
                    </div>
                    <div className="flex justify-center absolute top-0 left-[630px]">
                        <img src="group-icons/python.svg" className="absolute left-1/2 -translate-x-1/2 -translate-y-9 w-8"/>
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
                    <div className="absolute left-[1090px] top-[0px]">
                        <HomeSidePanels />
                    </div>
                </div>
            </div>
        </DataInitializer>
    );
}
