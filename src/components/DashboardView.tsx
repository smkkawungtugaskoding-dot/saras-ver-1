import React, { useEffect, useState } from 'react';
import { BarChart3, BookOpen, CloudDownload, GraduationCap, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AuthUser, DashboardStats, SchoolSettings } from '../types';

interface DashboardViewProps {
  token: string;
  user: AuthUser;
  settings: SchoolSettings | null;
  syncVersion?: number;
  onPullSpreadsheet?: () => void;
  pullingSync?: boolean;
}

const PASTEL_PALETTE = [
  'bg-sky-50 border-sky-200 text-sky-900',
  'bg-emerald-50 border-emerald-200 text-emerald-900',
  'bg-amber-50 border-amber-200 text-amber-900',
  'bg-violet-50 border-violet-200 text-violet-900',
  'bg-rose-50 border-rose-200 text-rose-900',
  'bg-teal-50 border-teal-200 text-teal-900',
  'bg-indigo-50 border-indigo-200 text-indigo-900',
  'bg-cyan-50 border-cyan-200 text-cyan-900',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  token,
  user,
  settings,
  syncVersion = 0,
  onPullSpreadsheet,
  pullingSync = false,
}) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await apiFetch<DashboardStats>('/api/dashboard', {}, token);
        if (active) setStats(data);
      } catch {
        // Ignore
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, syncVersion]);

  const loginTimeStr = new Date(user.loginAt).toLocaleString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const maxPerClass = stats
    ? Math.max(1, ...stats.classBreakdown.map((c) => c.total))
    : 1;

  return (
    <div className="space-y-6">
      {/* Welcome & App Description */}
      <section className="bg-gradient-to-br from-blue-900 via-blue-950 to-slate-900 border border-blue-800 rounded-2xl p-6 shadow-md shadow-blue-950/15">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight text-balance">
              Hi, {user.fullName}
            </h2>
            <p className="text-xs text-blue-200 mt-1 tabular-nums">
              Waktu Login: {loginTimeStr} · Peran: {user.role}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onPullSpreadsheet && (
              <button
                type="button"
                onClick={onPullSpreadsheet}
                disabled={pullingSync}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 disabled:opacity-70 text-blue-950 text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap"
              >
                <CloudDownload className={`w-4 h-4 text-blue-700 ${pullingSync ? 'animate-pulse' : ''}`} />
                <span>{pullingSync ? 'Menarik Data...' : 'Tarik Data Spreadsheet'}</span>
              </button>
            )}
            <div className="text-xs font-medium text-sky-100 bg-blue-900/70 border border-blue-700/80 rounded-xl px-4 py-2.5">
              {settings?.school_name || 'Sekolah'} · {settings?.curriculum || 'Kurikulum Merdeka'}
            </div>
          </div>
        </div>
        <p className="text-sm text-blue-100/95 mt-4 leading-relaxed max-w-4xl">
          Selamat datang di <span className="font-semibold text-white">SARAS (Sistem Aplikasi Rapor Sekolah)</span>. Aplikasi ini dirancang untuk menyatukan pengelolaan data induk siswa, data guru mata pelajaran, wali kelas, jurnal pembelajaran harian, penilaian Kurikulum Merdeka (KKTP, Sumatif, STS, SAS), absensi siswa, serta pencetakan rapor dalam format PDF dan XLSX yang terhubung dengan Google Spreadsheet dan Apps Script.
        </p>
      </section>

      {/* Primary Summary Pastel Cards */}
      {loading || !stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-100 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5">
              <div className="flex items-center justify-between text-sky-700">
                <span className="text-xs font-semibold">Total Data Siswa</span>
                <Users className="w-4 h-4" />
              </div>
              <div className="text-3xl font-bold text-sky-950 mt-2 font-mono-tabular">
                {stats.totalStudents}
              </div>
              <div className="text-xs text-sky-700 mt-1.5 tabular-nums">
                Laki-laki: {stats.maleStudents} · Perempuan: {stats.femaleStudents}
              </div>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
              <div className="flex items-center justify-between text-emerald-700">
                <span className="text-xs font-semibold">Kelas Terisi (7A–9D)</span>
                <GraduationCap className="w-4 h-4" />
              </div>
              <div className="text-3xl font-bold text-emerald-950 mt-2 font-mono-tabular">
                {stats.totalClassesWithStudents} / 12
              </div>
              <div className="text-xs text-emerald-700 mt-1.5">
                Tingkat 7, 8, 9 · Rombel A, B, C, D
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-center justify-between text-amber-700">
                <span className="text-xs font-semibold">Data Guru Terdaftar</span>
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="text-3xl font-bold text-amber-950 mt-2 font-mono-tabular">
                {stats.totalTeachers}
              </div>
              <div className="text-xs text-amber-700 mt-1.5 tabular-nums">
                Mata Pelajaran: {stats.totalSubjects}
              </div>
            </div>

            <div className="rounded-2xl border border-violet-200 bg-violet-50 p-5">
              <div className="flex items-center justify-between text-violet-700">
                <span className="text-xs font-semibold">Wali Kelas Aktif</span>
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="text-3xl font-bold text-violet-950 mt-2 font-mono-tabular">
                {stats.totalHomerooms}
              </div>
              <div className="text-xs text-violet-700 mt-1.5">
                Terhubung ke Rapor & Absensi
              </div>
            </div>
          </section>

          {/* Detail Kelas Cards (Kotak Warna Pastel Terhubung Menu Siswa) */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Rincian Data Siswa per Kelas
                </h3>
                <p className="text-xs text-slate-500">
                  Terhubung otomatis dengan isian pada Menu Siswa (Kelas 7, 8, 9 · Rombel A–D).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {stats.classBreakdown.map((item, idx) => {
                const colorClass = PASTEL_PALETTE[(idx * 3 + Number(item.grade)) % PASTEL_PALETTE.length];
                return (
                  <div
                    key={item.className}
                    className={`rounded-xl border p-4 transition-transform duration-150 ${colorClass}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold">Kelas {item.className}</span>
                    </div>
                    <div className="text-2xl font-bold font-mono-tabular mt-2">
                      {item.total}
                    </div>
                    <div className="text-[11px] opacity-80 mt-1 tabular-nums">
                      L: {item.male} · P: {item.female}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Statistik Visual Siswa & Kelas */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              Statistik Sebaran Siswa & Kelas
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              Grafik perbandingan jumlah siswa di setiap rombongan belajar.
            </p>
            <div className="space-y-3">
              {stats.classBreakdown.map((item) => {
                const pct = Math.round((item.total / maxPerClass) * 100);
                return (
                  <div key={item.className} className="grid grid-cols-12 items-center gap-3">
                    <div className="col-span-3 sm:col-span-2 text-xs font-semibold text-slate-700">
                      Kelas {item.className}
                    </div>
                    <div className="col-span-7 sm:col-span-8 h-6 bg-slate-100 rounded-lg overflow-hidden flex items-center">
                      <div
                        className="h-full bg-sky-500/85 rounded-lg transition-all duration-300"
                        style={{ width: `${item.total > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                    <div className="col-span-2 text-right text-xs font-mono-tabular text-slate-700">
                      {item.total} siswa
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
