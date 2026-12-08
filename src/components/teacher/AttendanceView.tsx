import React, { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { TeacherContext } from '../../types';

interface AttendanceViewProps {
  token: string;
  teacherContext: TeacherContext | null;
}

interface AttendanceRow {
  student_id: number;
  student_name: string;
  gender: string;
  class_name: string;
  status: 'H' | 'S' | 'I' | 'A';
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({ token, teacherContext }) => {
  const homeroomClasses =
    teacherContext?.myHomerooms && teacherContext.myHomerooms.length > 0
      ? teacherContext.myHomerooms.map((h) => h.class_name)
      : teacherContext?.allHomerooms && teacherContext.allHomerooms.length > 0
        ? teacherContext.allHomerooms.map((h) => h.class_name)
        : ['7A', '7B', '7C', '7D', '8A', '8B', '8C', '8D', '9A', '9B', '9C', '9D'];
  const [selectedClass, setSelectedClass] = useState(homeroomClasses[0] || '');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [savedMap, setSavedMap] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedClass && homeroomClasses.length > 0) {
      setSelectedClass(homeroomClasses[0]);
    }
  }, [homeroomClasses.join(',')]);

  const loadAttendance = async () => {
    if (!selectedClass || !date) return;
    setLoading(true);
    try {
      const data = await apiFetch<AttendanceRow[]>(
        `/api/attendance?className=${encodeURIComponent(selectedClass)}&date=${encodeURIComponent(date)}`,
        {},
        token
      );
      setRows(data);
      setSavedMap({});
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAttendance();
  }, [selectedClass, date]);

  const handleStatusChange = (studentId: number, status: 'H' | 'S' | 'I' | 'A') => {
    setSavedMap((prev) => ({ ...prev, [studentId]: false }));
    setRows((prev) => prev.map((r) => (r.student_id === studentId ? { ...r, status } : r)));
  };

  const handleSaveOne = async (row: AttendanceRow) => {
    await apiFetch(
      '/api/attendance',
      {
        method: 'PUT',
        body: JSON.stringify({
          studentId: row.student_id,
          className: selectedClass,
          date,
          status: row.status,
        }),
      },
      token
    );
    setSavedMap((prev) => ({ ...prev, [row.student_id]: true }));
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Menu Absensi Siswa Harian</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Khusus Wali Kelas. Catat kehadiran siswa setiap hari (Hadir, Sakit, Ijin, Alpha).
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            {homeroomClasses.map((c) => (
              <option key={c} value={c}>
                Kelas {c}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">Nama Siswa</th>
                <th className="px-4 py-3 text-center">Hadir</th>
                <th className="px-4 py-3 text-center">Sakit</th>
                <th className="px-4 py-3 text-center">Ijin</th>
                <th className="px-4 py-3 text-center">Alpha</th>
                <th className="px-4 py-3 text-right">Simpan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Memuat data absensi...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Belum ada siswa di Kelas {selectedClass}.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => {
                  const isSaved = Boolean(savedMap[row.student_id]);
                  return (
                    <tr key={row.student_id} className={isSaved ? 'bg-emerald-50/40' : ''}>
                      <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{row.student_name}</td>
                      {(['H', 'S', 'I', 'A'] as const).map((code) => (
                        <td key={code} className="px-4 py-2.5 text-center">
                          <input
                            type="radio"
                            name={`att-${row.student_id}`}
                            checked={row.status === code}
                            onChange={() => handleStatusChange(row.student_id, code)}
                            className="w-4 h-4 text-sky-600 cursor-pointer"
                          />
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleSaveOne(row)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                            isSaved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-sky-600 hover:bg-sky-700 text-white'
                          }`}
                        >
                          {isSaved ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                          {isSaved ? 'Tersimpan' : 'Simpan'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
