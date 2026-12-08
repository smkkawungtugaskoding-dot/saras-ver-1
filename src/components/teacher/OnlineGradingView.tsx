import React, { useEffect, useState } from 'react';
import { Calculator, CheckCircle2, Plus, Save, XCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AuthUser, GradeSheetRow, SchoolSettings, TeacherContext } from '../../types';

interface OnlineGradingViewProps {
  token: string;
  user: AuthUser;
  settings: SchoolSettings | null;
  teacherContext: TeacherContext | null;
}

type GradeSubTab = 'ruang_lingkup' | 'akhir_semester' | 'hasil_sisipan' | 'hasil_akhir';

export const OnlineGradingView: React.FC<OnlineGradingViewProps> = ({
  token,
  user,
  settings,
  teacherContext,
}) => {
  const [academicYear, setAcademicYear] = useState('2025/2026');
  const [semester, setSemester] = useState('Ganjil');

  const assignments =
    teacherContext && teacherContext.myAssignments.length > 0
      ? teacherContext.myAssignments
      : teacherContext?.allAssignments || [];

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<number | null>(null);
  const selectedAssignment =
    assignments.find((a) => a.id === selectedAssignmentId) || assignments[0] || null;

  const [activeSubTab, setActiveSubTab] = useState<GradeSubTab>('ruang_lingkup');
  const [kktpInput, setKktpInput] = useState('75');
  const [kktpStatus, setKktpStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [tpList, setTpList] = useState<string[]>([
    'TP 1: Memahami konsep dasar materi',
    'TP 2: Menganalisis dan menerapkan konsep',
    'TP 3: Menyelesaikan masalah kontekstual',
  ]);
  const [rows, setRows] = useState<GradeSheetRow[]>([]);
  const [savedRows, setSavedRows] = useState<Record<number, boolean>>({});
  const [savedStsRows, setSavedStsRows] = useState<Record<number, boolean>>({});
  const [savedSasRows, setSavedSasRows] = useState<Record<number, boolean>>({});
  const [loadingSheet, setLoadingSheet] = useState(false);

  const curriculumName = settings?.curriculum || 'Kurikulum Merdeka';

  const loadGradeSheet = async (assignment: typeof selectedAssignment) => {
    if (!assignment) return;
    setLoadingSheet(true);
    try {
      const params = new URLSearchParams({
        teacherId: String(assignment.teacher_id),
        subjectName: assignment.subject_name,
        className: assignment.class_name,
        academicYear,
        semester,
      });
      const res = await apiFetch<{
        interval_value: number;
        tp_list: string[];
        rows: GradeSheetRow[];
      }>(`/api/grades/sheet?${params.toString()}`, {}, token);

      setKktpInput(String(res.interval_value ?? 75));
      setKktpStatus('idle');
      setTpList(res.tp_list.length > 0 ? res.tp_list : ['TP 1: Tujuan Pembelajaran Lingkup Materi']);
      setRows(res.rows);
      setSavedRows({});
      setSavedStsRows({});
      setSavedSasRows({});
    } catch {
      // Ignore
    } finally {
      setLoadingSheet(false);
    }
  };

  useEffect(() => {
    if (selectedAssignment) {
      void loadGradeSheet(selectedAssignment);
    }
  }, [selectedAssignment?.id, academicYear, semester]);

  const handleSaveKktp = async (rawValue?: string) => {
    if (!selectedAssignment) return;
    const valStr = rawValue !== undefined ? rawValue : kktpInput;
    const finalVal = valStr.trim() === '' ? 75 : Number(valStr);
    if (valStr.trim() === '') {
      setKktpInput('75');
    }
    if (Number.isNaN(finalVal) || finalVal < 0 || finalVal > 100) {
      setKktpStatus('error');
      return;
    }
    try {
      await apiFetch(
        '/api/grades/kktp',
        {
          method: 'PUT',
          body: JSON.stringify({
            teacherId: selectedAssignment.teacher_id,
            subjectName: selectedAssignment.subject_name,
            className: selectedAssignment.class_name,
            academicYear,
            semester,
            intervalValue: finalVal,
            tpList,
          }),
        },
        token
      );
      setKktpStatus('saved');
    } catch {
      setKktpStatus('error');
    }
  };

  const handleAddSumatifColumn = () => {
    setTpList((prev) => [...prev, `TP ${prev.length + 1}: Tujuan Pembelajaran ${prev.length + 1}`]);
  };

  const handleSumatifInputChange = (studentId: number, idx: number, value: string) => {
    setSavedRows((prev) => ({ ...prev, [studentId]: false }));
    const num = value === '' ? null : Number(value);
    setRows((prev) =>
      prev.map((r) => {
        if (r.student_id !== studentId) return r;
        const nextScores = [...r.sumatif_scores];
        while (nextScores.length < tpList.length) nextScores.push(null);
        nextScores[idx] = num;
        return { ...r, sumatif_scores: nextScores };
      })
    );
  };

  const handleSaveStudentSumatif = async (row: GradeSheetRow) => {
    if (!selectedAssignment) return;
    try {
      await apiFetch(
        '/api/grades/student',
        {
          method: 'PUT',
          body: JSON.stringify({
            studentId: row.student_id,
            teacherId: selectedAssignment.teacher_id,
            subjectName: selectedAssignment.subject_name,
            className: selectedAssignment.class_name,
            academicYear,
            semester,
            sumatifScores: row.sumatif_scores,
          }),
        },
        token
      );
      setSavedRows((prev) => ({ ...prev, [row.student_id]: true }));
    } catch {
      setSavedRows((prev) => ({ ...prev, [row.student_id]: false }));
    }
  };

  const handleStsSasChange = (studentId: number, field: 'sts' | 'sas', value: string) => {
    if (field === 'sts') setSavedStsRows((p) => ({ ...p, [studentId]: false }));
    if (field === 'sas') setSavedSasRows((p) => ({ ...p, [studentId]: false }));
    const num = value === '' ? null : Number(value);
    setRows((prev) =>
      prev.map((r) => (r.student_id === studentId ? { ...r, [field]: num } : r))
    );
  };

  const handleSaveStudentAssessment = async (row: GradeSheetRow, field: 'sts' | 'sas') => {
    if (!selectedAssignment) return;
    try {
      await apiFetch(
        '/api/grades/student',
        {
          method: 'PUT',
          body: JSON.stringify({
            studentId: row.student_id,
            teacherId: selectedAssignment.teacher_id,
            subjectName: selectedAssignment.subject_name,
            className: selectedAssignment.class_name,
            academicYear,
            semester,
            [field]: row[field],
          }),
        },
        token
      );
      if (field === 'sts') setSavedStsRows((p) => ({ ...p, [row.student_id]: true }));
      if (field === 'sas') setSavedSasRows((p) => ({ ...p, [row.student_id]: true }));
    } catch {
      // ignore
    }
  };

  const handleCalculate = async (mode: 'sisipan' | 'akhir') => {
    if (!selectedAssignment) return;
    await apiFetch(
      '/api/grades/calculate',
      {
        method: 'POST',
        body: JSON.stringify({
          teacherId: selectedAssignment.teacher_id,
          subjectName: selectedAssignment.subject_name,
          className: selectedAssignment.class_name,
          academicYear,
          semester,
          mode,
        }),
      },
      token
    );
    await loadGradeSheet(selectedAssignment);
  };

  return (
    <div className="space-y-6">
      {/* Header Filters + Wali Kelas Status */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Rapor Online — Data Penilaian</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih Tahun Pelajaran, Semester, dan Kelas mengajar Anda.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Tahun Pelajaran
              </label>
              <select
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="2024/2025">2024/2025</option>
                <option value="2025/2026">2025/2026</option>
                <option value="2026/2027">2026/2027</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Semester
              </label>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="Ganjil">Semester 1 (Ganjil)</option>
                <option value="Genap">Semester 2 (Genap)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Info Wali Kelas Otomatis dari Admin */}
        <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200 text-sm text-slate-800">
          <div className="font-semibold text-sky-900 mb-1">Informasi Wali Kelas (Otomatis dari Admin)</div>
          {teacherContext?.isHomeroomTeacher ? (
            <p>
              Anda ditunjuk sebagai <span className="font-bold">Wali Kelas</span>:{' '}
              {teacherContext.myHomerooms.map((h) => `${h.teacher_name} (Kelas ${h.class_name})`).join(', ')}.
            </p>
          ) : teacherContext && teacherContext.allHomerooms.length > 0 ? (
            <p>
              Daftar Wali Kelas yang ditunjuk Admin:{' '}
              {teacherContext.allHomerooms.map((h) => `${h.teacher_name} (Kelas ${h.class_name})`).join(' · ')}.
            </p>
          ) : (
            <p className="text-slate-600">
              Belum ada Wali Kelas yang ditetapkan di menu Admin &rarr; Wali Kelas.
            </p>
          )}
        </div>

        {/* Mengajar: Tombol Besar Berjajar ke Kanan (Kelas & Kurikulum) */}
        <div>
          <div className="text-xs font-semibold text-slate-700 mb-2">
            Mengajar — Pilih Kelas & Kurikulum:
          </div>
          {assignments.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 text-sm text-slate-500">
              Belum ada penugasan kelas mengajar untuk akun {user.fullName}. Silakan minta Admin menambahkan penugasan pada Menu Guru Mata Pelajaran.
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {assignments.map((a) => {
                const isActive = selectedAssignment?.id === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSelectedAssignmentId(a.id)}
                    className={`min-w-[170px] text-left px-5 py-3.5 rounded-2xl border transition-all ${
                      isActive
                        ? 'bg-sky-600 border-sky-700 text-white shadow-sm'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-sky-50 hover:border-sky-200'
                    }`}
                  >
                    <div className="text-base font-bold">Kelas {a.class_name}</div>
                    <div className={`text-xs mt-0.5 ${isActive ? 'text-sky-100' : 'text-slate-500'}`}>
                      {curriculumName}
                    </div>
                    <div className={`text-[11px] mt-1 font-medium ${isActive ? 'text-white' : 'text-sky-700'}`}>
                      {a.subject_name}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {selectedAssignment && (
        <>
          {/* Header Penilaian Untuk & Setting Interval KKTP */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 space-y-2">
                <h3 className="text-base font-bold text-slate-900">Penilaian untuk:</h3>
                <div className="grid grid-cols-2 gap-y-2 text-sm bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="text-slate-500">Mata Pelajaran</div>
                  <div className="font-semibold text-slate-900">{selectedAssignment.subject_name}</div>
                  <div className="text-slate-500">Pengajar</div>
                  <div className="font-semibold text-slate-900">{selectedAssignment.teacher_name}</div>
                  <div className="text-slate-500">Kurikulum</div>
                  <div className="font-semibold text-slate-900">{curriculumName}</div>
                  <div className="text-slate-500">Kelas</div>
                  <div className="font-semibold text-slate-900 font-mono-tabular">
                    {selectedAssignment.class_name}
                  </div>
                  <div className="text-slate-500">Semester</div>
                  <div className="font-semibold text-slate-900">
                    {semester} ({academicYear})
                  </div>
                </div>
              </div>

              {/* Setting Interval KKTP */}
              <div className="lg:col-span-6 space-y-3">
                <h3 className="text-base font-bold text-slate-900">Setting Interval KKTP</h3>
                <ul className="text-xs text-slate-600 space-y-1 list-disc pl-4">
                  <li>Cara menyimpan nilai: isikan nilai Interval KKTP, klik di manapun (di luar kotak pengisian) atau klik tombol Simpan.</li>
                  <li>Nilai Default / ketika kosong adalah <span className="font-semibold">75</span>.</li>
                  <li>Jika berwarna HIJAU maka <span className="font-semibold text-emerald-700">Nilai BERHASIL DISIMPAN</span>.</li>
                  <li>Jika berwarna MERAH maka <span className="font-semibold text-rose-700">Nilai GAGAL DISIMPAN</span>.</li>
                </ul>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={kktpInput}
                    onChange={(e) => {
                      setKktpInput(e.target.value);
                      setKktpStatus('idle');
                    }}
                    onBlur={(e) => void handleSaveKktp(e.target.value)}
                    className={`w-28 rounded-xl border px-3.5 py-2 text-sm font-mono-tabular font-bold focus:outline-none ${
                      kktpStatus === 'saved'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                        : kktpStatus === 'error'
                        ? 'bg-rose-50 border-rose-500 text-rose-900'
                        : 'bg-white border-slate-200 text-slate-900'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveKktp()}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    Simpan KKTP
                  </button>
                  {kktpStatus === 'saved' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      Nilai BERHASIL DISIMPAN
                    </span>
                  )}
                  {kktpStatus === 'error' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                      <XCircle className="w-4 h-4" />
                      Nilai GAGAL DISIMPAN
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Tabel Keterangan Batas Nilai */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
                    <th className="px-3 py-2.5 w-28">Batas Nilai</th>
                    <th className="px-3 py-2.5">Capaian Kompetensi Nilai Tertinggi</th>
                    <th className="px-3 py-2.5">Capaian Kompetensi Nilai Terendah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold">93-100</td>
                    <td className="px-3 py-2">Menunjukkan penguasaan yang sangat baik dalam Tujuan Pembelajaran Lingkup Materi</td>
                    <td className="px-3 py-2">Perlu penguatan dalam Tujuan Pembelajaran Lingkup Materi</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold">83-92</td>
                    <td className="px-3 py-2">Menunjukkan penguasaan yang baik dalam Tujuan Pembelajaran Lingkup Materi</td>
                    <td className="px-3 py-2">Perlu peningkatan dalam Tujuan Pembelajaran Lingkup Materi</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold">75-82</td>
                    <td className="px-3 py-2">Menunjukkan penguasaan cukup baik dalam Tujuan Pembelajaran Lingkup Materi</td>
                    <td className="px-3 py-2">Perlu bimbingan dalam Tujuan Pembelajaran Lingkup Materi</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-mono-tabular font-semibold">0-74</td>
                    <td className="px-3 py-2">Kurang menguasai dalam Tujuan Pembelajaran Lingkup Materi</td>
                    <td className="px-3 py-2">Perlu pendampingan dalam Tujuan Pembelajaran Lingkup Materi</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 4 Tab Penilaian */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2">
              {[
                { id: 'ruang_lingkup', label: '1. Ruang Lingkup' },
                { id: 'akhir_semester', label: '2. Akhir Semester (Asesmen)' },
                { id: 'hasil_sisipan', label: '3. Hasil Sisipan' },
                { id: 'hasil_akhir', label: '4. Hasil Akhir' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id as GradeSubTab)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeSubTab === tab.id
                      ? 'bg-sky-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-5">
              {loadingSheet ? (
                <div className="py-8 text-center text-sm text-slate-400">Memuat daftar nilai siswa...</div>
              ) : rows.length === 0 ? (
                <div className="py-8 text-center text-sm text-slate-500">
                  Belum ada siswa terdaftar di Kelas {selectedAssignment.class_name} pada Menu Siswa Admin.
                </div>
              ) : activeSubTab === 'ruang_lingkup' ? (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        Nilai Sumatif Ruang Lingkup & Tujuan Pembelajaran (TP)
                      </h4>
                      <p className="text-xs text-slate-500">
                        Isi nilai rentang 0–100 lalu klik Simpan pada tiap siswa. Kotak nilai berubah hijau setelah tersimpan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddSumatifColumn}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 self-start"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Sumatif
                    </button>
                  </div>

                  {/* TP Editors */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {tpList.map((tp, idx) => (
                      <div key={idx}>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          TP Sumatif {idx + 1}
                        </label>
                        <input
                          type="text"
                          value={tp}
                          onChange={(e) => {
                            const next = [...tpList];
                            next[idx] = e.target.value;
                            setTpList(next);
                          }}
                          onBlur={() => void handleSaveKktp()}
                          className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="px-3 py-2.5 w-12">No</th>
                          <th className="px-3 py-2.5">Nama Siswa</th>
                          {tpList.map((_, idx) => (
                            <th key={idx} className="px-3 py-2.5 text-center w-28">
                              Sumatif {idx + 1}
                            </th>
                          ))}
                          <th className="px-3 py-2.5 text-right w-32">Simpan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rows.map((row, rIdx) => {
                          const isSaved = Boolean(savedRows[row.student_id]);
                          return (
                            <tr key={row.student_id}>
                              <td className="px-3 py-2 font-mono-tabular text-slate-500">{rIdx + 1}</td>
                              <td className="px-3 py-2 font-medium text-slate-900">{row.student_name}</td>
                              {tpList.map((_, cIdx) => {
                                const val = row.sumatif_scores[cIdx] ?? '';
                                return (
                                  <td key={cIdx} className="px-2 py-2 text-center">
                                    <input
                                      type="number"
                                      min={0}
                                      max={100}
                                      value={val === null ? '' : val}
                                      onChange={(e) =>
                                        handleSumatifInputChange(row.student_id, cIdx, e.target.value)
                                      }
                                      className={`w-20 text-center rounded-lg border px-2 py-1.5 text-sm font-mono-tabular ${
                                        isSaved
                                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                                          : 'bg-white border-slate-200 text-slate-900'
                                      }`}
                                    />
                                  </td>
                                );
                              })}
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleSaveStudentSumatif(row)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                                    isSaved
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-sky-600 hover:bg-sky-700 text-white'
                                  }`}
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  {isSaved ? 'Tersimpan' : 'Simpan'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : activeSubTab === 'akhir_semester' ? (
                <div className="space-y-6">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Penilaian Akhir Semester (Asesmen STS & SAS)
                    </h4>
                    <p className="text-xs text-slate-500">
                      Isikan nilai STS dan SAS rentang 0–100 dan klik Simpan pada tiap siswa. Kotak nilai berubah warna hijau jika tersimpan.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Tabel STS */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                        Sumatif Tengah Semester (STS)
                      </div>
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="px-3 py-2 w-10">No</th>
                            <th className="px-3 py-2">Siswa</th>
                            <th className="px-3 py-2 text-center">Nilai STS</th>
                            <th className="px-3 py-2 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rows.map((row, idx) => {
                            const isSaved = Boolean(savedStsRows[row.student_id]);
                            return (
                              <tr key={row.student_id}>
                                <td className="px-3 py-2 font-mono-tabular text-slate-500">{idx + 1}</td>
                                <td className="px-3 py-2 font-medium text-slate-900">{row.student_name}</td>
                                <td className="px-3 py-2 text-center">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={row.sts === null ? '' : row.sts}
                                    onChange={(e) =>
                                      handleStsSasChange(row.student_id, 'sts', e.target.value)
                                    }
                                    className={`w-20 text-center rounded-lg border px-2 py-1.5 text-sm font-mono-tabular ${
                                      isSaved
                                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                                        : 'bg-white border-slate-200 text-slate-900'
                                    }`}
                                  />
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveStudentAssessment(row, 'sts')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                      isSaved
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-sky-600 hover:bg-sky-700 text-white'
                                    }`}
                                  >
                                    {isSaved ? 'Tersimpan' : 'Simpan'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Tabel SAS */}
                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                        Sumatif Akhir Semester (SAS)
                      </div>
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs text-slate-500">
                            <th className="px-3 py-2 w-10">No</th>
                            <th className="px-3 py-2">Siswa</th>
                            <th className="px-3 py-2 text-center">Nilai SAS</th>
                            <th className="px-3 py-2 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rows.map((row, idx) => {
                            const isSaved = Boolean(savedSasRows[row.student_id]);
                            return (
                              <tr key={row.student_id}>
                                <td className="px-3 py-2 font-mono-tabular text-slate-500">{idx + 1}</td>
                                <td className="px-3 py-2 font-medium text-slate-900">{row.student_name}</td>
                                <td className="px-3 py-2 text-center">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={row.sas === null ? '' : row.sas}
                                    onChange={(e) =>
                                      handleStsSasChange(row.student_id, 'sas', e.target.value)
                                    }
                                    className={`w-20 text-center rounded-lg border px-2 py-1.5 text-sm font-mono-tabular ${
                                      isSaved
                                        ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                                        : 'bg-white border-slate-200 text-slate-900'
                                    }`}
                                  />
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveStudentAssessment(row, 'sas')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                                      isSaved
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-sky-600 hover:bg-sky-700 text-white'
                                    }`}
                                  >
                                    {isSaved ? 'Tersimpan' : 'Simpan'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : activeSubTab === 'hasil_sisipan' ? (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-xl bg-amber-50 border border-amber-200">
                    <ul className="text-xs text-amber-900 space-y-1 list-disc pl-4">
                      <li>Nilai diambil dari (rata-rata lingkup materi (NA Sumatif) + STS) / 2</li>
                      <li>
                        Jika Capaian Kompetensi tidak muncul bisa klik Hitung ulang nilai akhir atau klik Tab Hasil Sisipan lagi.
                      </li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => void handleCalculate('sisipan')}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Calculator className="w-4 h-4" />
                      Hitung Nilai Akhir
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="px-4 py-3 w-12">No</th>
                          <th className="px-4 py-3">Siswa</th>
                          <th className="px-4 py-3 w-36 text-center">Nilai Sisipan</th>
                          <th className="px-4 py-3">Capaian Kompetensi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rows.map((row, idx) => (
                          <tr key={row.student_id}>
                            <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                            <td className="px-4 py-2.5 font-medium text-slate-900">{row.student_name}</td>
                            <td className="px-4 py-2.5 text-center font-mono-tabular font-bold text-slate-900">
                              {row.sisipan_score !== null ? row.sisipan_score : '-'}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-700">
                              {row.sisipan_competency || 'Klik "Hitung Nilai Akhir" untuk memproses capaian.'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-xl bg-sky-50 border border-sky-200">
                    <ul className="text-xs text-sky-900 space-y-1 list-disc pl-4">
                      <li>Hasil yg ditampilkan adalah data perhitungan sebelum ada perubahan nilai.</li>
                      <li>Klik tombol Hitung ulang nilai akhir, untuk memperbarui nilai.</li>
                      <li>
                        Nilai diambil dari (rata-rata lingkup materi (NA Sumatif) + Rata-rata akhir semester (NA Sumatif Akhir Semester)) / 2
                      </li>
                      <li>Jika Capaian Kompetensi tidak muncul bisa klik Hitung ulang nilai akhir.</li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => void handleCalculate('akhir')}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Calculator className="w-4 h-4" />
                      Hitung Nilai Akhir
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="px-4 py-3 w-12">No</th>
                          <th className="px-4 py-3">Siswa</th>
                          <th className="px-4 py-3 w-36 text-center">Nilai Akhir</th>
                          <th className="px-4 py-3">Capaian Kompetensi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rows.map((row, idx) => (
                          <tr key={row.student_id}>
                            <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                            <td className="px-4 py-2.5 font-medium text-slate-900">{row.student_name}</td>
                            <td className="px-4 py-2.5 text-center font-mono-tabular font-bold text-slate-900">
                              {row.final_score !== null ? row.final_score : '-'}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-700">
                              {row.final_competency || 'Klik "Hitung Nilai Akhir" untuk memproses capaian.'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
};
