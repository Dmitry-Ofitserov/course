import TaskBoard from '@/components/home-page/TaskBoard';
import DataInitializer from './providers/DataInitializer';

export default function HomePage() {

    return (
        <DataInitializer>
            <div className="relative w-full h-full overflow-hidden">
                <TaskBoard />
            </div>
        </DataInitializer>
    );
}
