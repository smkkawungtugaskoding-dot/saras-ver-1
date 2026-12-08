import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { HomeroomTeacher, Teacher } from '../../types';

interface HomeroomTeachersManagerProps {
  token: string;
}

export const HomeroomTeachersManager: React.FC<HomeroomTeachersManagerProps> = ({ token }) => {
  const [homerooms, setHomerooms] = useState<HomeroomTeacher[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [grade, setGrade] = useState<'7' | '8' | '9'>('7');
  const [rombel, setRombel] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [teacherId, setTeacherId] = useState('');

  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = async () => {
    try {
      const [hData, tData] = await Promise.all([
        apiFetch<HomeroomTeacher[]>('/api/homeroom-teachers', {}, token),
        apiFetch<Teacher[]>('/api/teachers', {}, token),
      ]);
      setHomerooms(hData);
      setTeachers(tData);
      if (!teacherId && tData.length > 0) setTeacherId(String(tData[0].id));
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat wali kelas.' });
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      if (editingId) {
        await apiFetch(
          `/api/homeroom-teachers/${editingId}`,
          {
            method: 'PUT',
            body: JSON.stringify({ teacher_id: Number(teacherId), grade, rombel }),
          },
          token
        );
        setEditingId(null);
        setStatusMsg({ type: 'ok', text: 'Data Wali Kelas berhasil diperbarui.' });
      } else {
        await apiFetch(
          '/api/homeroom-teachers',
          {
            method: 'POST',
            body: JSON.stringify({ teacher_id: Number(teacherId), grade, rombel }),
          },
          token
        );
        setStatusMsg({ type: 'ok', text: 'Wali Kelas berhasil ditambahkan dan diurutkan sesuai abjad.' });
      }
      void loadAll();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan Wali Kelas.' });
    }
  };

  const handleEdit = (item: HomeroomTeacher) => {
    setEditingId(item.id);
    setTeacherId(String(item.teacher_id));
    setGrade(item.grade);
    setRombel(item.rombel);
  };

  const handleDelete = async (id: number) => {
    try {
      await apiFetch(`/api/homeroom-teachers/${id}`, { method: 'DELETE' }, token);
      setStatusMsg({ type: 'ok', text: 'Wali Kelas berhasil dihapus.' });
      void loadAll();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus Wali Kelas.' });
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

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Pengaturan Wali Kelas</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih Kode Kelas, Rombel, dan Nama Guru untuk menunjuk Wali Kelas secara otomatis pada menu Guru.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Kelas</label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value as '7' | '8' | '9')}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="7">Kelas 7</option>
              <option value="8">Kelas 8</option>
              <option value="9">Kelas 9</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Rombel</label>
            <select
              value={rombel}
              onChange={(e) => setRombel(e.target.value as 'A' | 'B' | 'C' | 'D')}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="A">Rombel A</option>
              <option value="B">Rombel B</option>
              <option value="C">Rombel C</option>
              <option value="D">Rombel D</option>
            </select>
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Guru</label>
            <select
              required
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">-- Pilih Guru --</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.subject})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2 flex gap-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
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

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">Daftar Wali Kelas (Urut Abjad)</h3>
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
              {homerooms.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    Belum ada Wali Kelas yang ditunjuk.
                  </td>
                </tr>
              ) : (
                homerooms.map((h, idx) => (
                  <tr key={h.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{h.teacher_name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{h.teacher_gender}</td>
                    <td className="px-4 py-2.5 text-slate-700">{h.teacher_subject}</td>
                    <td className="px-4 py-2.5 font-semibold text-sky-700">
                      Wali Kelas {h.class_name}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEdit(h)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-sky-700 hover:bg-sky-50 mr-1"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(h.id)}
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
