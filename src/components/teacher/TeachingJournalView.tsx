import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { AuthUser, TeachingJournal } from '../../types';

interface TeachingJournalViewProps {
  token: string;
  user: AuthUser;
}

const ALL_CLASSES = ['7A', '7B', '7C', '7D', '8A', '8B', '8C', '8D', '9A', '9B', '9C', '9D'];

export const TeachingJournalView: React.FC<TeachingJournalViewProps> = ({ token, user }) => {
  const [journals, setJournals] = useState<TeachingJournal[]>([]);
  const [filterClass, setFilterClass] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [className, setClassName] = useState('7A');
  const [subjectName, setSubjectName] = useState('');
  const [lessonHour, setLessonHour] = useState('1-2');
  const [learningOutcome, setLearningOutcome] = useState('');
  const [learningObjective, setLearningObjective] = useState('');
  const [kbm, setKbm] = useState('');
  const [reflection, setReflection] = useState('');
  const [absentStudents, setAbsentStudents] = useState('-');

  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadJournals = async () => {
    try {
      const params = new URLSearchParams();
      if (filterClass) params.set('className', filterClass);
      if (filterDate) params.set('date', filterDate);
      const data = await apiFetch<TeachingJournal[]>(`/api/journals?${params.toString()}`, {}, token);
      setJournals(data);
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat jurnal.' });
    }
  };

  useEffect(() => {
    void loadJournals();
  }, [filterClass, filterDate]);

  const resetForm = () => {
    setEditingId(null);
    setDate(new Date().toISOString().slice(0, 10));
    setClassName('7A');
    setSubjectName('');
    setLessonHour('1-2');
    setLearningOutcome('');
    setLearningObjective('');
    setKbm('');
    setReflection('');
    setAbsentStudents('-');
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const payload = {
      teacher_name: user.fullName,
      date,
      class_name: className,
      subject_name: subjectName,
      lesson_hour: lessonHour,
      learning_outcome: learningOutcome,
      learning_objective: learningObjective,
      kbm,
      reflection_assessment: reflection,
      absent_students: absentStudents || '-',
    };
    try {
      if (editingId) {
        await apiFetch(`/api/journals/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) }, token);
        setStatusMsg({ type: 'ok', text: 'Jurnal pembelajaran diperbarui.' });
      } else {
        await apiFetch('/api/journals', { method: 'POST', body: JSON.stringify(payload) }, token);
        setStatusMsg({ type: 'ok', text: 'Jurnal pembelajaran harian berhasil disimpan.' });
      }
      resetForm();
      void loadJournals();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan jurnal.' });
    }
  };

  const handleEdit = (j: TeachingJournal) => {
    setEditingId(j.id);
    setDate(j.date);
    setClassName(j.class_name);
    setSubjectName(j.subject_name);
    setLessonHour(j.lesson_hour);
    setLearningOutcome(j.learning_outcome);
    setLearningObjective(j.learning_objective);
    setKbm(j.kbm);
    setReflection(j.reflection_assessment);
    setAbsentStudents(j.absent_students);
    setShowForm(true);
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/journals/${id}`, { method: 'DELETE' }, token);
      setStatusMsg({ type: 'ok', text: 'Jurnal dihapus.' });
      void loadJournals();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus jurnal.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Jurnal Pembelajaran & Jadwal Mengajar</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengisian jadwal pelajaran dan jurnal mengajar harian guru mata pelajaran.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (showForm ? resetForm() : setShowForm(true))}
          className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Isi Jurnal Mengajar
        </button>
      </div>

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

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-sky-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {editingId ? 'Edit Jurnal Pembelajaran' : 'Tambah Jurnal Pembelajaran Harian'}
            </h3>
            <button type="button" onClick={resetForm} className="p-1 text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Hari / Tanggal</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
              <select
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                {ALL_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    Kelas {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Pelajaran</label>
              <input
                type="text"
                required
                value={subjectName}
                onChange={(e) => setSubjectName(e.target.value)}
                placeholder="Contoh: Matematika"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Ke-</label>
              <input
                type="text"
                required
                value={lessonHour}
                onChange={(e) => setLessonHour(e.target.value)}
                placeholder="Contoh: 1-2"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Capaian Pembelajaran</label>
              <textarea
                rows={2}
                required
                value={learningOutcome}
                onChange={(e) => setLearningOutcome(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tujuan Pembelajaran</label>
              <textarea
                rows={2}
                required
                value={learningObjective}
                onChange={(e) => setLearningObjective(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kegiatan Belajar Mengajar (KBM)</label>
              <textarea
                rows={2}
                required
                value={kbm}
                onChange={(e) => setKbm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Refleksi Guru dan Asesmen Pembelajaran
              </label>
              <textarea
                rows={2}
                required
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Siswa Tidak Hadir</label>
            <input
              type="text"
              value={absentStudents}
              onChange={(e) => setAbsentStudents(e.target.value)}
              placeholder="Nama siswa tidak hadir atau '-' jika hadir semua"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              Simpan Jurnal
            </button>
          </div>
        </form>
      )}

      {/* Filter & Journal Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap gap-3">
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="">Semua Kelas</option>
            {ALL_CLASSES.map((c) => (
              <option key={c} value={c}>
                Kelas {c}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          {(filterClass || filterDate) && (
            <button
              type="button"
              onClick={() => {
                setFilterClass('');
                setFilterDate('');
              }}
              className="px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Reset Filter
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="px-3 py-3 w-12">No</th>
                <th className="px-3 py-3">Hari/Tanggal</th>
                <th className="px-3 py-3">Kelas</th>
                <th className="px-3 py-3">Jam Ke-</th>
                <th className="px-3 py-3">Capaian Pembelajaran</th>
                <th className="px-3 py-3">Tujuan Pembelajaran</th>
                <th className="px-3 py-3">KBM</th>
                <th className="px-3 py-3">Refleksi Guru & Asesmen</th>
                <th className="px-3 py-3">Siswa Tidak Hadir</th>
                <th className="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {journals.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Belum ada catatan jurnal pembelajaran.
                  </td>
                </tr>
              ) : (
                journals.map((j, idx) => (
                  <tr key={j.id} className="hover:bg-slate-50/70 align-top">
                    <td className="px-3 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-medium text-slate-900 tabular-nums">
                        {new Date(j.date + 'T00:00:00').toLocaleDateString('id-ID', {
                          weekday: 'long',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {j.teacher_name} {j.subject_name ? `· ${j.subject_name}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular font-semibold">{j.class_name}</td>
                    <td className="px-3 py-2.5 font-mono-tabular">{j.lesson_hour}</td>
                    <td className="px-3 py-2.5 text-slate-700">{j.learning_outcome}</td>
                    <td className="px-3 py-2.5 text-slate-700">{j.learning_objective}</td>
                    <td className="px-3 py-2.5 text-slate-700">{j.kbm}</td>
                    <td className="px-3 py-2.5 text-slate-700">{j.reflection_assessment}</td>
                    <td className="px-3 py-2.5 text-slate-700">{j.absent_students}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEdit(j)}
                        className="p-1.5 text-sky-700 hover:bg-sky-50 rounded-lg mr-1"
                        title="Edit"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(j.id)}
                        className="p-1.5 text-rose-700 hover:bg-rose-50 rounded-lg"
                        title="Hapus"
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
      </div>
    </div>
  );
};
