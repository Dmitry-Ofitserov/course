const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export async function fetchProgress(userId: number) {
    const res = await fetch(`${NEXT_PUBLIC_API_BASE_URL}/users/${userId}/progress`);
    return res.json();
}