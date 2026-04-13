'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, PlusCircle, History, Settings } from 'lucide-react';
import clsx from 'clsx';
import { useAuth } from '@/contexts/auth-context';

const navItems = [
  { href: '/workflows', label: 'Automations', icon: LayoutGrid },
  { href: '/create', label: 'Create New', icon: PlusCircle },
  { href: '/runs', label: 'All Runs', icon: History },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const { apiKey, logout } = useAuth();

  return (
    <aside className="flex flex-col w-60 min-h-screen bg-slate-900 text-white">
      <div className="flex items-center gap-2 px-5 py-5">
        <span className="text-xl font-bold">Pokant</span>
        <span className="text-xs bg-blue-600 rounded px-2 py-0.5">Enterprise</span>
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {navItems.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={clsx(
              'flex items-center gap-3 px-3 py-2 rounded text-sm transition-colors',
              pathname.startsWith(href)
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
            )}
          >
            <Icon size={18} />
            {label}
          </Link>
        ))}
      </nav>

      <div className="px-4 py-4 border-t border-slate-800">
        <div className="flex items-center gap-2 text-xs text-slate-400 mb-2">
          <span className="w-2 h-2 rounded-full bg-green-500" />
          <span>Connected</span>
          {apiKey && (
            <span className="ml-auto font-mono truncate max-w-[80px]">
              ...{apiKey.slice(-8)}
            </span>
          )}
        </div>
        <button
          onClick={logout}
          className="text-xs text-slate-500 hover:text-white transition-colors"
        >
          Disconnect
        </button>
      </div>
    </aside>
  );
}
