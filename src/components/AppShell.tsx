import React, { useState } from 'react';
import {
  BookOpen,
  CalendarCheck,
  CloudDownload,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Printer,
  School,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { AuthUser, SchoolSettings } from '../types';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface AppShellProps {
  user: AuthUser;
  settings: SchoolSettings | null;
  activeTab: string;
  onSelectTab: (id: string) => void;
  onLogout: () => void;
  onPullSpreadsheet?: () => void;
  pullingSync?: boolean;
  onOpenPlayStoreModal?: () => void;
  syncBanner?: { type: 'ok' | 'err'; text: string } | null;
  onClearSyncBanner?: () => void;
  isHomeroomTeacher?: boolean;
  homeroomClasses?: string[];
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  user,
  settings,
  activeTab,
  onSelectTab,
  onLogout,
  onPullSpreadsheet,
  pullingSync = false,
  onOpenPlayStoreModal,
  syncBanner = null,
  onClearSyncBanner,
  isHomeroomTeacher = false,
  homeroomClasses = [],
  children,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const adminNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'siswa', label: 'Menu Siswa', icon: <Users className="w-4 h-4" /> },
    { id: 'guru', label: 'Menu Guru', icon: <GraduationCap className="w-4 h-4" /> },
    { id: 'guru-mapel', label: 'Guru Mata Pelajaran', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'wali-kelas', label: 'Wali Kelas', icon: <UserCheck className="w-4 h-4" /> },
    { id: 'setting', label: 'Setting Profil', icon: <Settings className="w-4 h-4" /> },
  ];

  const teacherNav: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'jurnal', label: 'Jurnal Pembelajaran', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'penilaian', label: 'Rapor Online', icon: <FileSpreadsheet className="w-4 h-4" /> },
  ];

  if ((user.role === 'Guru' || user.role === 'Wali Kelas') && (isHomeroomTeacher || user.role === 'Wali Kelas')) {
    teacherNav.push(
      { id: 'absensi', label: 'Menu Absensi', icon: <CalendarCheck className="w-4 h-4" /> },
      { id: 'cetak-absen', label: 'Cetak Absen Siswa', icon: <Printer className="w-4 h-4" /> },
      { id: 'cetak-rapor', label: 'Cetak Rapor', icon: <GraduationCap className="w-4 h-4" /> }
    );
  }

  const navItems = user.role === 'Admin' ? adminNav : teacherNav;
  const activeItem = navItems.find((n) => n.id === activeTab) || navItems[0];

  const handleNavClick = (id: string) => {
    onSelectTab(id);
    setMobileDrawerOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="h-full flex flex-col justify-between bg-gradient-to-b from-blue-900 via-blue-950 to-slate-900 text-blue-50">
      <div>
        {/* School Logo & Identity */}
        <div className="p-4 border-b border-blue-800/80 flex items-center gap-3">
          {settings?.logo_data ? (
            <img
              src={settings.logo_data}
              alt="Logo Sekolah"
              referrerPolicy="no-referrer"
              className="w-10 h-10 object-contain rounded-lg border border-blue-700/60 bg-white p-1 shrink-0 shadow-xs"
            />
          ) : (
            <div className="w-10 h-10 rounded-lg bg-white border border-blue-700/60 text-blue-700 flex items-center justify-center shrink-0 shadow-xs">
              <School className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold text-white tracking-wide truncate">SARAS</div>
            <div className="text-xs text-sky-200 truncate">
              {settings?.school_name || 'Sistem Aplikasi Rapor Sekolah'}
            </div>
          </div>
        </div>

        {/* Teacher / User Profile in Sidebar */}
        <div className="px-4 py-3 border-b border-blue-800/80 bg-blue-900/50">
          <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
          <div className="text-[11px] text-blue-200 truncate mt-0.5">
            {user.role}
            {(user.role === 'Guru' || user.role === 'Wali Kelas') && isHomeroomTeacher && homeroomClasses.length > 0
              ? ` · Kelas ${homeroomClasses.join(', ')}`
              : ''}
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-blue-950 font-semibold shadow-sm'
                    : 'text-blue-100/90 font-medium hover:bg-blue-800/60 hover:text-white'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Logout Button */}
      <div className="p-3 border-t border-blue-800/80">
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-950/60 hover:text-rose-200 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Keluar Aplikasi</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-blue-900 bg-blue-950 transition-all duration-200 overflow-hidden no-print ${
          sidebarOpen ? 'w-64' : 'w-0 border-r-0'
        }`}
      >
        <div className="w-64 h-screen sticky top-0">{renderSidebarContent()}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full bg-blue-950 border-r border-blue-900 z-10">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Tutup menu"
              className="absolute right-3 top-3 p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-blue-800/60"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 min-w-0">
            {/* Desktop toggle */}
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Buka atau tutup sidebar"
              title="Buka / Tutup Menu"
              className="hidden lg:inline-flex p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            {/* Mobile toggle */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden inline-flex p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {activeItem?.label || 'Dashboard'}
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton compact className="hidden sm:inline-flex" />
            {onOpenPlayStoreModal && (
              <button
                type="button"
                onClick={onOpenPlayStoreModal}
                title="Buat Paket Installer Google Play Store (.AAB / .APK)"
                className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-sky-50 hover:bg-sky-100 text-blue-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Package className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span className="hidden sm:inline">Play Store</span>
              </button>
            )}
            {onPullSpreadsheet && (
              <button
                type="button"
                onClick={onPullSpreadsheet}
                disabled={pullingSync}
                title="Tarik data terbaru dari Google Spreadsheet"
                className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shadow-xs transition-colors"
              >
                <CloudDownload className={`w-3.5 h-3.5 shrink-0 ${pullingSync ? 'animate-pulse' : ''}`} />
                <span>{pullingSync ? 'Menarik Data...' : 'Tarik Data Spreadsheet'}</span>
              </button>
            )}
            <span className="hidden md:inline text-xs text-slate-500">
              {settings?.school_name || 'SARAS'}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {syncBanner && (
            <div
              className={`mb-4 p-3.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 no-print ${
                syncBanner.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <span>{syncBanner.text}</span>
              {onClearSyncBanner && (
                <button
                  type="button"
                  onClick={onClearSyncBanner}
                  aria-label="Tutup pemberitahuan"
                  className="p-1 rounded-lg hover:bg-black/5 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
};
