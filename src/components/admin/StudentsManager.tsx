import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { Student } from '../../types';
import { ConfirmModal } from '../ConfirmModal';

interface StudentsManagerProps {
  token: string;
}

export const StudentsManager: React.FC<StudentsManagerProps> = ({ token }) => {
  const [students, setStudents] = useState<Student[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [name, setName] = useState('');
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>('Laki-laki');
  const [grade, setGrade] = useState<'7' | '8' | '9'>('7');
  const [rombel, setRombel] = useState<'A' | 'B' | 'C' | 'D'>('A');

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (classFilter) params.set('className', classFilter);
      const data = await apiFetch<Student[]>(`/api/students?${params.toString()}`, {}, token);
      setStudents(data);
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat data siswa.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStudents();
  }, [searchQuery, classFilter]);

  const resetForm = () => {
    setName('');
    setGender('Laki-laki');
    setGrade('7');
    setRombel('A');
    setEditingId(null);
    setShowForm(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      if (editingId) {
        await apiFetch(
          `/api/students/${editingId}`,
          {
            method: 'PUT',
            body: JSON.stringify({ name, gender, grade, rombel }),
          },
          token
        );
        setStatusMsg({ type: 'ok', text: 'Data siswa berhasil diperbarui.' });
      } else {
        await apiFetch(
          '/api/students',
          {
            method: 'POST',
            body: JSON.stringify({ name, gender, grade, rombel }),
          },
          token
        );
        setStatusMsg({ type: 'ok', text: 'Siswa berhasil ditambahkan dan diurutkan sesuai abjad.' });
      }
      resetForm();
      void loadStudents();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan data siswa.' });
    }
  };

  const handleEdit = (st: Student) => {
    setEditingId(st.id);
    setName(st.name);
    setGender(st.gender);
    setGrade(st.grade);
    setRombel(st.rombel);
    setShowForm(true);
  };

  const handleDeleteOne = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/students/${deleteTarget.id}`, { method: 'DELETE' }, token);
      setDeleteTarget(null);
      setStatusMsg({ type: 'ok', text: 'Siswa berhasil dihapus.' });
      void loadStudents();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus siswa.' });
    }
  };

  const handleDeleteAll = async () => {
    try {
      await apiFetch('/api/students/all', { method: 'DELETE' }, token);
      setConfirmDeleteAll(false);
      setStatusMsg({ type: 'ok', text: 'Semua data siswa telah dihapus.' });
      void loadStudents();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus semua siswa.' });
    }
  };

  const handleExportXlsx = () => {
    const rows = students.map((s, idx) => ({
      No: idx + 1,
      'Nama Siswa': s.name,
      'Jenis Kelamin': s.gender,
      Kelas: s.class_name,
    }));
    const worksheet = XLSX.utils.json_to_sheet(
      rows.length > 0
        ? rows
        : [{ No: 1, 'Nama Siswa': 'Contoh Siswa', 'Jenis Kelamin': 'Laki-laki', Kelas: '7A' }]
    );
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Siswa');
    XLSX.writeFile(workbook, 'Data_Siswa_SARAS.xlsx');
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
        name: String(r['Nama Siswa'] ?? r['nama'] ?? r['Nama'] ?? r['name'] ?? '').trim(),
        gender: String(r['Jenis Kelamin'] ?? r['L/P'] ?? r['gender'] ?? 'Laki-laki').trim(),
        className: String(r['Kelas'] ?? r['kelas'] ?? r['class'] ?? '7A').trim(),
      }));

      const res = await apiFetch<{ inserted: number }>(
        '/api/students/bulk',
        { method: 'POST', body: JSON.stringify({ students: mapped }) },
        token
      );
      setStatusMsg({ type: 'ok', text: `Berhasil mengimpor ${res.inserted} data siswa dari spreadsheet.` });
      void loadStudents();
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal membaca file XLSX.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Data Siswa</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daftar siswa otomatis tersimpan dan diurutkan berdasarkan abjad (Kelas 7, 8, 9 · Rombel A–D).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                resetForm();
              } else {
                setShowForm(true);
              }
            }}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Tambah Siswa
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
            disabled={students.length === 0}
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

      {/* Add/Edit Student Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-sky-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {editingId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Siswa</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap siswa"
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas (Tingkat)</label>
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
            <div>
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
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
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
              {editingId ? 'Simpan Perubahan' : 'Simpan Siswa'}
            </button>
          </div>
        </form>
      )}

      {/* Search Filter & Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter nama siswa..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
          >
            <option value="">Semua Kelas</option>
            {['7', '8', '9'].flatMap((g) =>
              ['A', 'B', 'C', 'D'].map((r) => (
                <option key={`${g}${r}`} value={`${g}${r}`}>
                  Kelas {g}{r}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="px-4 py-3 w-14">No</th>
                <th className="px-4 py-3">Nama Siswa</th>
                <th className="px-4 py-3">Jenis Kelamin</th>
                <th className="px-4 py-3">Kelas</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Memuat data siswa...
                  </td>
                </tr>
              ) : students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    Belum ada data siswa. Klik "Tambah Siswa" atau "Import XLSX" untuk memulai.
                  </td>
                </tr>
              ) : (
                students.map((st, idx) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono-tabular text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{st.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{st.gender}</td>
                    <td className="px-4 py-2.5 font-mono-tabular font-semibold text-slate-700">
                      {st.class_name}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleEdit(st)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-sky-700 hover:bg-sky-50 mr-1"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(st)}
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
        title="Hapus Data Siswa"
        message={`Apakah Anda yakin ingin menghapus siswa "${deleteTarget?.name || ''}"?`}
        confirmLabel="Hapus Siswa"
        onConfirm={handleDeleteOne}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={confirmDeleteAll}
        title="Hapus Semua Data Siswa"
        message="Tindakan ini akan menghapus seluruh data siswa beserta nilai dan absensinya. Lanjutkan?"
        confirmLabel="Ya, Hapus Semua"
        onConfirm={handleDeleteAll}
        onCancel={() => setConfirmDeleteAll(false)}
      />
    </div>
  );
};
