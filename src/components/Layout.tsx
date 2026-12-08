import React, { useState } from 'react';
import {
  LayoutDashboard,
  Clock,
  Wallet,
  FolderKanban,
  Calendar as CalendarIcon,
  FileBarChart2,
  Settings,
  Menu,
  X,
  Layers,
  Cloud,
  HardDrive,
} from 'lucide-react';
import { useTime } from '../context/TimeContext';

export type NavTab =
  | 'dashboard'
  | 'register'
  | 'timebank'
  | 'projects'
  | 'calendar'
  | 'reports'
  | 'settings';

interface LayoutProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

const MENU_ITEMS: { id: NavTab; label: string; icon: React.ElementType }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'register', label: 'Registrar Horas', icon: Clock },
  { id: 'timebank', label: 'Banco de Horas', icon: Wallet },
  { id: 'projects', label: 'Projetos', icon: FolderKanban },
  { id: 'calendar', label: 'Calendário', icon: CalendarIcon },
  { id: 'reports', label: 'Relatórios', icon: FileBarChart2 },
  { id: 'settings', label: 'Configurações', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({ activeTab, setActiveTab, children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { userEmail, isCloudMode } = useTime();

  return (
    <div className="min-h-screen flex bg-slate-50">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200/80 flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-sm">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 tracking-tight block leading-none">
                Layer Time
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                Controle de Jornada
              </span>
            </div>
          </div>
          <button className="lg:hidden text-slate-500" onClick={() => setMobileOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/60">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
              {isCloudMode ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Supabase Conectado</span>
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Armazenamento Local</span>
                </>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate mt-1">{userEmail}</p>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-16 bg-white/80 backdrop-blur border-b border-slate-200/80 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base lg:text-lg font-semibold text-slate-800">
              {MENU_ITEMS.find((m) => m.id === activeTab)?.label}
            </h1>
          </div>
          <div className="text-xs text-slate-500 hidden sm:block">
            Layer Corporate • Controle Inteligente de Jornada
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
