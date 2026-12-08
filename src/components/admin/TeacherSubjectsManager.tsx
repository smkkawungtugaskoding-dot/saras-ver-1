import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Student, Subject, Teacher, TeacherSubjectAssignment } from '../../types';

interface TeacherSubjectsManagerProps {
  token: string;
}

export const TeacherSubjectsManager: React.FC<TeacherSubjectsManagerProps> = ({ token }) => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assignments, setAssignments] = useState<TeacherSubjectAssignment[]>([]);

  // Subject form
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectName, setSubjectName] = useState('');

  // Assignment form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [grade, setGrade] = useState<'7' | '8' | '9'>('7');
  const [rombel, setRombel] = useState<'A' | 'B' | 'C' | 'D'>('A');

  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = async () => {
    try {
      const [subData, teachData, studData, assignData] = await Promise.all([
        apiFetch<Subject[]>('/api/subjects', {}, token),
        apiFetch<Teacher[]>('/api/teachers', {}, token),
        apiFetch<Student[]>('/api/students', {}, token),
        apiFetch<TeacherSubjectAssignment[]>('/api/teacher-subjects', {}, token),
      ]);
      setSubjects(subData);
      setTeachers(teachData);
      setStudents(studData);
      setAssignments(assignData);
      if (!teacherId && teachData.length > 0) setTeacherId(String(teachData[0].id));
      if (!subjectId && subData.length > 0) setSubjectId(String(subData[0].id));
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat data.' });
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const activeGrades = Array.from(new Set(students.map((s) => s.grade)));
  const activeRombels = Array.from(new Set(students.map((s) => s.rombel)));

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await apiFetch(
        '/api/subjects',
        { method: 'POST', body: JSON.stringify({ code: subjectCode, name: subjectName }) },
        token
      );
      setSubjectCode('');
      setSubjectName('');
      setStatusMsg({ type: 'ok', text: 'Mata pelajaran berhasil ditambahkan.' });
      void loadAll();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menambah mapel.' });
    }
  };

  const handleDeleteSubject = async (id: number) => {
    try {
      await apiFetch(`/api/subjects/${id}`, { method: 'DELETE' }, token);
      setStatusMsg({ type: 'ok', text: 'Mata pelajaran dihapus.' });
      void loadAll();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus mapel.' });
    }
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      if (editingId) {
        await apiFetch(
          `/api/teacher-subjects/${editingId}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              teacher_id: Number(teacherId),
              subject_id: Number(subjectId),
              grade,
              rombel,
            }),
          },
          token
        );
        setEditingId(null);
        setStatusMsg({ type: 'ok', text: 'Penugasan Guru Mata Pelajaran diperbarui.' });
      } else {
        await apiFetch(
          '/api/teacher-subjects',
          {
            method: 'POST',
            body: JSON.stringify({
              teacher_id: Number(teacherId),
              subject_id: Number(subjectId),
              grade,
              rombel,
            }),
          },
          token
        );
        setStatusMsg({ type: 'ok', text: 'Guru Mata Pelajaran berhasil ditambahkan ke kelas.' });
      }
      void loadAll();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan penugasan.' });
    }
  };

  const handleEditAssignment = (item: TeacherSubjectAssignment) => {
    setEditingId(item.id);
    setTeacherId(String(item.teacher_id));
    setSubjectId(String(item.subject_id));
    setGrade(item.grade);
    setRombel(item.rombel);
  };

  const handleDeleteAssignment = async (id: number) => {
    try {
      await apiFetch(`/api/teacher-subjects/${id}`, { method: 'DELETE' }, token);
      setStatusMsg({ type: 'ok', text: 'Penugasan guru mapel dihapus.' });
      void loadAll();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus penugasan.' });
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div
          className={`p-3.5 rounded-xl border text-sm ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel 1: Mata Pelajaran (Kode Mapel & Pelajaran) */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">1. Data Mata Pelajaran</h2>
            <p className="text-xs text-slate-500">Tambahkan Kode Mapel dan Nama Pelajaran.</p>
          </div>

          <form onSubmit={handleAddSubject} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              required
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              placeholder="Kode (cth: MTK)"
              className="sm:col-span-4 rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="Nama Pelajaran"
              className="sm:col-span-5 rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="sm:col-span-3 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Tambah
            </button>
          </form>

          <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-3 py-2">Kode Mapel</th>
                  <th className="px-3 py-2">Pelajaran</th>
                  <th className="px-3 py-2 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-4 text-center text-xs text-slate-400">
                      Belum ada mata pelajaran.
                    </td>
                  </tr>
                ) : (
                  subjects.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-mono-tabular font-semibold text-slate-700">{s.code}</td>
                      <td className="px-3 py-2 text-slate-900">{s.name}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteSubject(s.id)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Hapus Mapel"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Panel 2: Kelas & Penugasan Guru Mapel */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">2. Penugasan Kelas & Guru Mapel</h2>
            <p className="text-xs text-slate-500">
              Terhubung dengan kelas pada Menu Siswa ({activeGrades.length > 0 ? `Kelas aktif: ${Array.from(new Set(students.map((s) => s.class_name))).sort().join(', ')}` : '7A–9D'}).
            </p>
          </div>

          <form onSubmit={handleSaveAssignment} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Guru</label>
                <select
                  required
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- Pilih Guru --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Pelajaran</label>
                <select
                  required
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- Pilih Mapel --</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value as '7' | '8' | '9')}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {['7', '8', '9'].map((g) => (
                    <option key={g} value={g}>
                      Kelas {g} {activeGrades.includes(g as '7' | '8' | '9') ? '(Ada Siswa)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Rombel</label>
                <select
                  value={rombel}
                  onChange={(e) => setRombel(e.target.value as 'A' | 'B' | 'C' | 'D')}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {['A', 'B', 'C', 'D'].map((r) => (
                    <option key={r} value={r}>
                      Rombel {r} {activeRombels.includes(r as 'A' | 'B' | 'C' | 'D') ? '' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1 flex gap-2">
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  {editingId ? 'Simpan' : 'Tambah'}
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
                  >
                    Batal
                  </button>
                )}
              </div>
            </div>
          </form>
        </section>
      </div>

      {/* Table Output Sorted Alphabetically */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Daftar Guru Mata Pelajaran (Urut Abjad)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3">Nama Guru</th>
                <th className="px-4 py-3">Jenis Kelamin</th>
                <th className="px-4 py-3">Guru Mata Pelajaran</th>
                <th className="px-4 py-3">Tugas Tambahan</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {assignments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Belum ada penugasan Guru Mata Pelajaran.
                  </td>
                </tr>
              ) : (
                assignments.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{item.teacher_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{item.teacher_gender}</td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {item.subject_code} — {item.subject_name}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      Mengajar Kelas <span className="font-mono-tabular font-semibold">{item.class_name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEditAssignment(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-sky-700 hover:bg-sky-50 mr-1"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAssignment(item.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
