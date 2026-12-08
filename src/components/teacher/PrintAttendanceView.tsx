import React, { useEffect, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, Printer } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { SchoolSettings, TeacherContext } from '../../types';

interface PrintAttendanceViewProps {
  token: string;
  settings: SchoolSettings | null;
  teacherContext: TeacherContext | null;
}

interface RecapRow {
  student_id: number;
  student_name: string;
  gender: string;
  class_name: string;
  H: number;
  S: number;
  I: number;
  A: number;
  total: number;
}

export const PrintAttendanceView: React.FC<PrintAttendanceViewProps> = ({
  token,
  settings,
  teacherContext,
}) => {
  const homeroomClasses =
    teacherContext?.myHomerooms && teacherContext.myHomerooms.length > 0
      ? teacherContext.myHomerooms.map((h) => h.class_name)
      : teacherContext?.allHomerooms && teacherContext.allHomerooms.length > 0
        ? teacherContext.allHomerooms.map((h) => h.class_name)
        : ['7A', '7B', '7C', '7D', '8A', '8B', '8C', '8D', '9A', '9B', '9C', '9D'];
  const [selectedClass, setSelectedClass] = useState(homeroomClasses[0] || '');
  const [mode, setMode] = useState<'mingguan' | 'bulanan'>('bulanan');
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [weekStart, setWeekStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [studentNameFilter, setStudentNameFilter] = useState('');
  const [summary, setSummary] = useState<RecapRow[]>([]);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    if (!selectedClass && homeroomClasses.length > 0) {
      setSelectedClass(homeroomClasses[0]);
    }
  }, [homeroomClasses.join(',')]);

  const loadRecap = async () => {
    if (!selectedClass) return;
    const params = new URLSearchParams({
      className: selectedClass,
      mode,
      month,
      weekStart,
      studentName: studentNameFilter,
    });
    const res = await apiFetch<{ summary: RecapRow[] }>(`/api/attendance/recap?${params.toString()}`, {}, token);
    setSummary(res.summary);
  };

  useEffect(() => {
    void loadRecap();
  }, [selectedClass, mode, month, weekStart, studentNameFilter]);

  const homeroomTeacherName =
    teacherContext?.myHomerooms.find((h) => h.class_name === selectedClass)?.teacher_name || 'Wali Kelas';

  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(settings?.school_name || 'Sekolah', 14, 16);
    doc.setFontSize(11);
    doc.text(`Rekap Absensi Siswa (${mode === 'mingguan' ? 'Mingguan' : 'Bulanan'}) — Kelas ${selectedClass}`, 14, 23);
    doc.setFontSize(9);
    doc.text(
      `Periode: ${mode === 'mingguan' ? `Minggu mulai ${weekStart}` : `Bulan ${month}`}`,
      14,
      29
    );

    autoTable(doc, {
      startY: 34,
      head: [['No', 'Nama Siswa', 'Kelas', 'Hadir (H)', 'Sakit (S)', 'Ijin (I)', 'Alpha (A)']],
      body: summary.map((r, i) => [i + 1, r.student_name, r.class_name, r.H, r.S, r.I, r.A]),
    });

    const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
    doc.setFontSize(10);
    doc.text('Mengetahui,', 14, finalY);
    doc.text('Kepala Sekolah', 14, finalY + 6);
    doc.text(settings?.principal_name || '________________________', 14, finalY + 26);
    if (settings?.nuptk) {
      doc.setFontSize(8);
      doc.text(`NUPTK. ${settings.nuptk}`, 14, finalY + 31);
    }

    doc.setFontSize(10);
    doc.text(`Wali Kelas ${selectedClass}`, 135, finalY + 6);
    doc.text(homeroomTeacherName, 135, finalY + 26);

    doc.save(`Rekap_Absen_Kelas_${selectedClass}.pdf`);
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Menu Cetak Absen Siswa</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rekap kehadiran mingguan & bulanan dengan tanda tangan otomatis Kepala Sekolah.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4 text-sky-600" />
              {showPreview ? 'Tutup Print Preview' : 'Print Preview'}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Cetak / Download PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {homeroomClasses.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Periode Rekap</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as 'mingguan' | 'bulanan')}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="bulanan">Bulanan</option>
              <option value="mingguan">Mingguan</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {mode === 'mingguan' ? 'Mulai Minggu Tanggal' : 'Pilih Bulan'}
            </label>
            {mode === 'mingguan' ? (
              <input
                type="date"
                value={weekStart}
                onChange={(e) => setWeekStart(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            ) : (
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Filter Nama Siswa</label>
            <input
              type="text"
              value={studentNameFilter}
              onChange={(e) => setStudentNameFilter(e.target.value)}
              placeholder="Cari nama siswa..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* Preview & Printable Sheet */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
        {showPreview && (
          <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {settings?.logo_data && (
                <img
                  src={settings.logo_data}
                  alt="Logo"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 object-contain"
                />
              )}
              <div>
                <div className="text-base font-bold text-slate-900">
                  {settings?.school_name || 'Nama Sekolah'}
                </div>
                <div className="text-xs text-slate-500">
                  {settings?.address || ''} {settings?.phone ? `· Telp. ${settings.phone}` : ''}
                </div>
              </div>
            </div>
            <div className="text-right text-xs text-slate-600">
              <div className="font-bold">REKAP ABSENSI SISWA</div>
              <div>
                Kelas {selectedClass} · {mode === 'mingguan' ? `Mingguan (${weekStart})` : `Bulanan (${month})`}
              </div>
            </div>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">Nama Siswa</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3 text-center">Hadir (H)</th>
                <th className="px-4 py-3 text-center">Sakit (S)</th>
                <th className="px-4 py-3 text-center">Ijin (I)</th>
                <th className="px-4 py-3 text-center">Alpha (A)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Tidak ada data siswa untuk ditampilkan.
                  </td>
                </tr>
              ) : (
                summary.map((r, idx) => (
                  <tr key={r.student_id}>
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{r.student_name}</td>
                    <td className="px-4 py-2.5 font-mono-tabular">{r.class_name}</td>
                    <td className="px-4 py-2.5 text-center font-mono-tabular text-emerald-700 font-semibold">{r.H}</td>
                    <td className="px-4 py-2.5 text-center font-mono-tabular text-amber-700 font-semibold">{r.S}</td>
                    <td className="px-4 py-2.5 text-center font-mono-tabular text-sky-700 font-semibold">{r.I}</td>
                    <td className="px-4 py-2.5 text-center font-mono-tabular text-rose-700 font-semibold">{r.A}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mengetahui Kepala Sekolah */}
        <div className="pt-6 grid grid-cols-2 gap-8 text-sm">
          <div>
            <div>Mengetahui,</div>
            <div className="font-semibold">Kepala Sekolah</div>
            <div className="h-16" />
            <div className="font-bold underline">
              {settings?.principal_name || 'Nama Kepala Sekolah (Belum Diisi di Setting)'}
            </div>
            {settings?.nuptk && (
              <div className="text-xs text-slate-500 font-mono-tabular">NUPTK. {settings.nuptk}</div>
            )}
          </div>
          <div className="text-right">
            <div>&nbsp;</div>
            <div className="font-semibold">Wali Kelas {selectedClass}</div>
            <div className="h-16" />
            <div className="font-bold underline">{homeroomTeacherName}</div>
          </div>
        </div>
      </section>
    </div>
  );
};
