'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useMenuStore } from '@/store/menu-store';
import { fetchSidebarMenus } from '@/lib/api/menus';
import { ROUTES } from '@/lib/routes';
import type { MenuItem } from '@/types/menu';

/**
 * Pages every signed-in user may open even though they aren't a menu entry
 * (the landing dashboard and the pages beneath it). Add other menu-less pages here.
 */
const ALWAYS_ALLOWED: string[] = [ROUTES.home, ROUTES.account, '/accounts'];

const matches = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + '/');

function collectLinks(menus: MenuItem[]): string[] {
  const links: string[] = [];
  const add = (l?: string | null) => {
    if (l && l !== '#') links.push(l.length > 1 ? l.replace(/\/+$/, '') : l);
  };
  for (const m of menus) {
    add(m.link);
    for (const s of m.submenus ?? []) {
      add(s.link);
      for (const ss of s.subsubmenus ?? []) add(ss.link);
    }
  }
  return links;
}

/**
 * Blocks pages the signed-in user has no menu for — so typing or editing a URL in
 * the address bar can't open something their menus don't give them. The allowed
 * list is the same menu tree the sidebar shows (already filtered by the backend).
 *
 * This is a UI-level guard. The API must still enforce permissions on every request.
 */
export default function MenuAccessGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { menus, isLoaded, setMenus } = useMenuStore();
  const [failed, setFailed] = useState(false);

  const retry = useCallback(() => {
    setFailed(false);
    fetchSidebarMenus().then(setMenus).catch(() => setFailed(true));
  }, [setMenus]);

  useEffect(() => {
    if (isLoaded) return;
    let cancelled = false;
    fetchSidebarMenus()
      .then((m) => { if (!cancelled) setMenus(m); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [isLoaded, setMenus]);

  const allowed = useMemo(() => {
    if (ALWAYS_ALLOWED.some((p) => matches(pathname, p))) return true;
    return collectLinks(menus).some((l) => matches(pathname, l));
  }, [menus, pathname]);

  if (ALWAYS_ALLOWED.some((p) => matches(pathname, p))) return <>{children}</>;

  if (!isLoaded) {
    if (!failed) return null; // sidebar menus still loading
    return (
      <Notice
        title="Couldn't verify your access"
        text="We couldn't load your permissions. Check your connection and try again."
        action={<button onClick={retry} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: '#33907c', color: '#fff' }}>Retry</button>}
      />
    );
  }

  if (!allowed) {
    return (
      <Notice
        title="Access denied"
        text="You don't have access to this page. If you think you should, ask an administrator to assign you the right menu."
        action={
          <Link href={ROUTES.home} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: '#33907c', color: '#fff' }}>
            Back to dashboard
          </Link>
        }
      />
    );
  }

  return <>{children}</>;
}

function Notice({ title, text, action }: { title: string; text: string; action: React.ReactNode }) {
  return (
    <div className="flex items-center justify-center py-24 px-4">
      <div className="gv-card max-w-md w-full text-center flex flex-col items-center gap-3">
        <div className="gv-icon-box"><ShieldAlert size={20} className="text-[#33907c]" /></div>
        <h2 className="text-lg font-bold text-white">{title}</h2>
        <p className="text-sm" style={{ color: 'var(--gv-text-muted)' }}>{text}</p>
        <div className="mt-2">{action}</div>
      </div>
    </div>
  );
}
