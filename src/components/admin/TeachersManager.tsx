import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Teacher } from '../../types';
import { ConfirmModal } from '../ConfirmModal';

interface TeachersManagerProps {
  token: string;
}

export const TeachersManager: React.FC<TeachersManagerProps> = ({ token }) => {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [subject, setSubject] = useState('');

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadTeachers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const data = await apiFetch<Teacher[]>(`/api/teachers?${params.toString()}`, {}, token);
      setTeachers(data);
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat data guru.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTeachers();
  }, [searchQuery]);

  const resetForm = () => {
    setName('');
    setGender('Laki-laki');
    setSubject('');
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      if (editingId) {
        await apiFetch(
          `/api/teachers/${editingId}`,
          { method: 'PUT', body: JSON.stringify({ name, gender, subject }) },
          token
        );
        setStatusMsg({ type: 'ok', text: 'Data guru berhasil diperbarui.' });
      } else {
        await apiFetch(
          '/api/teachers',
          { method: 'POST', body: JSON.stringify({ name, gender, subject }) },
          token
        );
        setStatusMsg({ type: 'ok', text: 'Guru berhasil ditambahkan dan diurutkan sesuai abjad.' });
      }
      resetForm();
      void loadTeachers();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan data guru.' });
    }
  };

  const handleEdit = (t: Teacher) => {
    setEditingId(t.id);
    setName(t.name);
    setGender(t.gender);
    setSubject(t.subject);
    setShowForm(true);
  };

  const handleDeleteOne = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/teachers/${deleteTarget.id}`, { method: 'DELETE' }, token);
      setDeleteTarget(null);
      setStatusMsg({ type: 'ok', text: 'Data guru dihapus.' });
      void loadTeachers();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus data guru.' });
    }
  };

  const handleDeleteAll = async () => {
    try {
      await apiFetch('/api/teachers/all', { method: 'DELETE' }, token);
      setConfirmDeleteAll(false);
      setStatusMsg({ type: 'ok', text: 'Seluruh data guru telah dihapus.' });
      void loadTeachers();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus semua guru.' });
    }
  };

  const handleExportXlsx = () => {
    const rows = teachers.map((t, idx) => ({
      No: idx + 1,
      'Nama Guru': t.name,
      'Jenis Kelamin': t.gender,
      'Guru Mata Pelajaran': t.subject,
    }));
    const worksheet = XLSX.utils.json_to_sheet(
      rows.length > 0
        ? rows
        : [{ No: 1, 'Nama Guru': 'Contoh Guru, S.Pd', 'Jenis Kelamin': 'Perempuan', 'Guru Mata Pelajaran': 'Matematika' }]
    );
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Guru');
    XLSX.writeFile(workbook, 'Data_Guru_SARAS.xlsx');
  };

  const handleImportXlsx = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      const mapped = rawRows.map((r) => ({
        name: String(r['Nama Guru'] ?? r['nama'] ?? r['Nama'] ?? '').trim(),
        gender: String(r['Jenis Kelamin'] ?? r['L/P'] ?? 'Laki-laki').trim(),
        subject: String(r['Guru Mata Pelajaran'] ?? r['Mata Pelajaran'] ?? r['Mapel'] ?? '').trim(),
      }));

      const res = await apiFetch<{ inserted: number }>(
        '/api/teachers/bulk',
        { method: 'POST', body: JSON.stringify({ teachers: mapped }) },
        token
      );
      setStatusMsg({ type: 'ok', text: `Berhasil mengimpor ${res.inserted} data guru.` });
      void loadTeachers();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal membaca file XLSX.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Data Guru</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daftar guru tersimpan otomatis secara berurutan sesuai abjad.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (showForm ? resetForm() : setShowForm(true))}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Tambah Guru
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            Export XLSX
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-4 h-4 text-sky-600" />
            Import XLSX
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            onChange={handleImportXlsx}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setConfirmDeleteAll(true)}
            disabled={teachers.length === 0}
            className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            Hapus Semua Data
          </button>
        </div>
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
              {editingId ? 'Edit Data Guru' : 'Tambah Guru Baru'}
            </h3>
            <button type="button" onClick={resetForm} className="p-1 text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Guru</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Drs. Ahmad Fauzi"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Kelamin</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Laki-laki' | 'Perempuan')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Guru Mata Pelajaran</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Contoh: Matematika"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              {editingId ? 'Simpan Perubahan' : 'Simpan Guru'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter nama guru..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3 w-14">No</th>
                <th className="px-4 py-3">Nama Guru</th>
                <th className="px-4 py-3">Jenis Kelamin</th>
                <th className="px-4 py-3">Guru Mata Pelajaran</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Memuat data guru...
                  </td>
                </tr>
              ) : teachers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Belum ada data guru.
                  </td>
                </tr>
              ) : (
                teachers.map((t, idx) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{t.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{t.gender}</td>
                    <td className="px-4 py-2.5 text-slate-700">{t.subject}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEdit(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-sky-700 hover:bg-sky-50 mr-1"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(t)}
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
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Data Guru"
        message={`Hapus guru "${deleteTarget?.name || ''}"? Penugasan mapel dan wali kelas terkait akan ikut terhapus.`}
        confirmLabel="Hapus Guru"
        onConfirm={handleDeleteOne}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={confirmDeleteAll}
        title="Hapus Semua Data Guru"
        message="Semua data guru akan dihapus permanen. Lanjutkan?"
        confirmLabel="Ya, Hapus Semua"
        onConfirm={handleDeleteAll}
        onCancel={() => setConfirmDeleteAll(false)}
      />
    </div>
  );
};
