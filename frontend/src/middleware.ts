import { NextRequest, NextResponse } from 'next/server';

const AUTH_COOKIE = 'course_auth';

export function middleware(req: NextRequest) {
    if (req.nextUrl.pathname.startsWith('/p/')) return NextResponse.next();
    const hasToken = req.cookies.has(AUTH_COOKIE);
    const isLoginPage = req.nextUrl.pathname === '/login';

    if (!hasToken && !isLoginPage) {
        const url = req.nextUrl.clone();
        url.pathname = '/login';
        return NextResponse.redirect(url);
    }

    if (hasToken && isLoginPage) {
        const url = req.nextUrl.clone();
        url.pathname = '/';
        return NextResponse.redirect(url);
    }

    return NextResponse.next();
}

export const config = {
    matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
