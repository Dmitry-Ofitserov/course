// app/layout.tsx
import Sidebar from '@/components/home-page/Sidebar';
import Topbar from '@/components/home-page/Topbar';
import './globals.css';
import DataInitializer from './providers/DataInitializer';

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="ru">
            <body className="h-screen">
                <div className="flex flex-1 h-full">
                    <Sidebar className="border-r-2 border-gray-200"/>
                    <div className="flex flex-col overflow-hidden w-full">
                        <Topbar className="border-b-2 border-gray-200" />
                        <main className="flex-1 bg-gray-100 overflow-auto">
                            {children}
                        </main>
                    </div>
                </div>
            </body>
        </html>
    );
}
