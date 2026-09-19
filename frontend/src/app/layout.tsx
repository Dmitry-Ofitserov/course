import './globals.css';
import AuthProvider from '@/components/auth/AuthProvider';
import AppShell from '@/components/AppShell';
import StoreHydrator from '@/components/StoreHydrator';
import { loadBootstrap } from '@/lib/server/bootstrap';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
    const bootstrap = await loadBootstrap();

    return (
        <html lang="ru">
            <body className="h-screen">
                <StoreHydrator data={bootstrap} />
                <AuthProvider>
                    <AppShell>{children}</AppShell>
                </AuthProvider>
            </body>
        </html>
    );
}
