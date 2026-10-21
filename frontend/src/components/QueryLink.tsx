'use client';
import Link from 'next/link';
import type { ComponentProps, MouseEvent } from 'react';
import { navigateInPage, samePath } from '@/lib/utils/softNavigation';

export default function QueryLink({ href, onClick, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (!samePath(href)) return;
        event.preventDefault();
        navigateInPage(href);
    };
    return <Link href={href} prefetch={false} {...props} onClick={handleClick} />;
}
