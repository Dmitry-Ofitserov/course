'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/stores/useAuthStore';
import Leaderboard from '@/components/account/Leaderboard';
import DeactivatedStudents from '@/components/account/DeactivatedStudents';
import PasswordChangeForm from '@/components/account/PasswordChangeForm';
import NameChangeForm from '@/components/account/NameChangeForm';
import StudentRegistrationForm from '@/components/account/StudentRegistrationForm';
import PasswordResetForm from '@/components/account/PasswordResetForm';
import ParentLinkPanel from '@/components/account/ParentLinkPanel';

export default function AccountPage() {
    const router = useRouter();
    const { user, status, logout, isTeacher } = useAuthStore();
    const [leaderboardKey, setLeaderboardKey] = useState(0);

    const handleLogout = async () => {
        await logout();
        router.replace('/login');
    };

    if (status === 'loading') {
        return <div className="p-10 text-gray-500">Загрузка...</div>;
    }

    const teacher = isTeacher();
    const guest = user?.role === 'guest';

    return (
        <div className="p-10 max-w-[1100px] mx-auto flex flex-col gap-6">
            <header className="flex items-center justify-between">
                <div className="text-gray-700">
                    <span className="text-gray-500">{teacher ? 'Преподаватель' : guest ? 'Пробный ученик' : 'Ученик'}:</span>{' '}
                    <span className="font-semibold">{user?.login}</span>
                </div>
                {!guest && (
                    <button
                        onClick={handleLogout}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-800 font-semibold rounded-lg px-4 py-2 transition-colors"
                    >
                        Выйти
                    </button>
                )}
            </header>

            <div className="grid grid-cols-[1.8fr_1fr] gap-8 items-start">
                <div className="flex flex-col gap-6 min-w-0">
                    <Leaderboard
                        refreshKey={leaderboardKey}
                        onDeactivated={() => setLeaderboardKey((k) => k + 1)}
                    />
                    {teacher && (
                        <DeactivatedStudents
                            refreshKey={leaderboardKey}
                            onActivated={() => setLeaderboardKey((k) => k + 1)}
                        />
                    )}
                </div>

                <div className="flex flex-col gap-6">
                    {teacher ? (
                        <>
                            <ParentLinkPanel />
                            <StudentRegistrationForm onCreated={() => setLeaderboardKey((k) => k + 1)} />
                            <PasswordResetForm />
                        </>
                    ) : guest ? (
                        <section className="bg-white rounded-2xl shadow-md p-6 text-sm text-gray-700 flex flex-col gap-2">
                            <h2 className="text-lg font-bold text-gray-800">Пробный аккаунт</h2>
                            <p className="m-0">Здесь у ученика ссылка для родителей, смена имени и пароля.</p>
                            <p className="m-0">В пробном аккаунте ответы всегда засчитываются, а вместо эталонных решений показаны примеры. Через 10 минут после ухода всё сотрётся. Начать заново или выйти можно кнопками внизу слева.</p>
                        </section>
                    ) : (
                        <>
                            <ParentLinkPanel />
                            <NameChangeForm />
                            <PasswordChangeForm />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
