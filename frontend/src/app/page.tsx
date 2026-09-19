import TaskBoard from '@/components/home-page/TaskBoard';
import DataInitializer from './providers/DataInitializer';

export default function HomePage() {

    return (
        <DataInitializer>
            <div className="flex justify-center items-center relative w-full h-full overflow-auto p-10">
                <TaskBoard />
            </div>
        </DataInitializer>
    );
}
