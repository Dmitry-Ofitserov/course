import { Flame, ListChecks, Trophy, Video } from 'lucide-react'
import { FaYoutube } from 'react-icons/fa'

export default function Miscellaneous({
    goals,
    tests,
    leaderboard,
    videos
} :{
    goals: {
        streak: number,
        scoreBefore: number,
        scoreAfter: number,
        scoreTest: number,
    } ,
    tests: [
        {
            score: number,
            title: string,
            date: string,
        }
    ] ,
    leaderboard: {
        place: string,
        completionCount: string,
    } ,
    videos: {
        test: string,
        task: string,
    }
}) {
    return (

        <div className="flex flex-col gap-[15px] w-[250px]">
            <div className="bg-white shadow-md rounded-xl p-4 w-full space-y-30">
                <div className="flex items-center space-x-2">
                    <div className="relative w-6 h-6 text-gray-400">
                    <Flame className="absolute top-0 left-0 w-6 h-6 text-gray-400" />
                    <span className="absolute top-0 left-2 text-xs font-bold text-white">3</span>
                    </div>
                    <h2 className="text-lg font-semibold">Недельные цели</h2>
                </div>
                <ul className="text-sm space-y-2">
                    <li className="flex justify-between">
                    <span>повысить балл:</span>
                    <span>{goals.scoreBefore} → {goals.scoreAfter}</span>
                    </li>
                    <li className="flex justify-between">
                    <span>набрать баллов за пробник:</span>
                    <span>{goals.scoreTest}</span>
                    </li>
                </ul>
            </div>


            <div className="bg-white shadow-md rounded-xl p-4 space-y-3">
                {/* Header */}
                <div className="flex items-center space-x-2">
                    <ListChecks className="text-black w-6 h-6" />
                    <h2 className="text-lg font-semibold">Пробники</h2>
                </div>

                {/* Exam Entries */}
                <div className="space-y-2 text-sm">
                    {tests.map((test, i) => (
                        <div key={i}>
                            <div className="flex items-center justify-between space-x-2">
                                <div className="flex justify-center w-[28px] bg-green-400 text-white font-bold px-2 py-1 rounded-lg text-sm">{test.score}</div>       
                                <div className="flex flex-col items-end">
                                    <div className="">{test.title}</div>
                                    <div className="text-gray-400 text-xs">{test.date}</div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="bg-white shadow-md rounded-xl p-4 w-full space-y-3">
                <div className="flex items-center space-x-2">
                    <div className="relative w-6 h-6 text-gray-400">
                    <Trophy className="absolute top-0 left-0 w-6 h-6 text-gray-400" />
                    <span className="absolute top-0 left-2 text-xs font-bold text-white">3</span>
                    </div>
                    <h2 className="text-lg font-semibold">Таблица лидеров</h2>
                </div>
                <ul className="text-sm space-y-2">
                    <li className="flex justify-between">
                    <span>Место в топе:</span>
                    <span>{leaderboard.place}</span>
                    </li>
                    <li className="flex justify-between">
                    <span>учеников прошло курс:</span>
                    <span>{leaderboard.completionCount}</span>
                    </li>
                </ul>
            </div>

            {/* Последние видео */}
            <div className="bg-white shadow-md rounded-xl p-4 space-y-3">
                <div className="flex items-center space-x-2">
                <Video className="text-black w-6 h-6" />
                <h2 className="text-lg font-semibold">Последние видео</h2>
                </div>

                {/* Видео списки */}
                <div className="space-y-2 text-sm">
                    <div className="flex items-center space-x-2">
                        <div><FaYoutube className="text-red-500 w-5 h-5" /></div>
                        <img 
                            src="/VK_Video.svg"
                            className="w-5 h-5"
                        />
                        <div className="text-right ml-auto">Разбор еженедельного пробника #15</div>
                    </div>
                    <div className="flex items-center space-x-2">
                        <FaYoutube className="text-red-500 w-5 h-5" />
                        <img 
                            src="/VK_Video.svg"
                            className="w-5 h-5"
                        />
                        <span className="text-right ml-auto">Разбор задания 7</span>
                    </div>
                </div>

                {/* Время
                <div className="text-sm pt-2 space-y-1">
                <div className="flex justify-between">
                    <span className="flex items-center">Разбор пробника:</span>
                    <span className="text-right">суббота<br />17:00 мск</span>
                </div>
                <div className="flex justify-between">
                    <span className="flex items-center">Разбор задания:</span>
                    <span className="text-right">воскресенье<br />17:00 мск</span>
                </div>
                </div>
                */}
            </div>
            
        </div>
    )
}