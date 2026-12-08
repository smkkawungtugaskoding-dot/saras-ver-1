import React, { useEffect, useState } from 'react';
import { CloudDownload, Code2, Copy, Download, Link2, Package, RefreshCw, Save, Upload } from 'lucide-react';
import { apiFetch, getSavedAppsScriptUrl, setSavedAppsScriptUrl } from '../../lib/api';
import { PWAInstallButton } from '../PWAInstallButton';
import type { SchoolSettings } from '../../types';

interface ProfileSettingsManagerProps {
  token: string;
  onSettingsUpdated: (settings: SchoolSettings) => void;
  onDataPulled?: () => void;
  onOpenPlayStoreModal?: () => void;
  syncVersion?: number;
}

export const ProfileSettingsManager: React.FC<ProfileSettingsManagerProps> = ({
  token,
  onSettingsUpdated,
  onDataPulled,
  onOpenPlayStoreModal,
  syncVersion = 0,
}) => {
  const [form, setForm] = useState<SchoolSettings>({
    school_name: '',
    principal_name: '',
    nuptk: '',
    npsn: '',
    accreditation: 'A',
    curriculum: 'Kurikulum Merdeka',
    postal_code: '',
    address: '',
    phone: '',
    logo_data: '',
    apps_script_url: '',
    spreadsheet_url: '',
    vercel_url: '',
  });
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const data = await apiFetch<SchoolSettings>('/api/settings', {}, token);
        const autoOrigin =
          !data.vercel_url && window.location.hostname.endsWith('.vercel.app')
            ? window.location.origin
            : data.vercel_url;
        const resolvedGasUrl = data.apps_script_url || getSavedAppsScriptUrl();
        if (resolvedGasUrl) {
          setSavedAppsScriptUrl(resolvedGasUrl);
        }
        setForm({ ...data, apps_script_url: resolvedGasUrl, vercel_url: autoOrigin || '' });
      } catch (err) {
        setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memuat profil.' });
      }
    };
    void load();
  }, [token, syncVersion]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg'].includes(file.type)) {
      setStatusMsg({ type: 'err', text: 'Format logo harus JPEG, JPG, atau PNG.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, logo_data: reader.result as string }));
        setStatusMsg({ type: 'ok', text: 'Logo berhasil dipilih. Klik Simpan Profil untuk menerapkan.' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await apiFetch<SchoolSettings>(
        '/api/settings',
        { method: 'PUT', body: JSON.stringify(form) },
        token
      );
      setForm(updated);
      setSavedAppsScriptUrl(updated.apps_script_url);
      onSettingsUpdated(updated);
      setStatusMsg({
        type: 'ok',
        text: 'Profil sekolah & integrasi berhasil disimpan! Logo tampil di halaman Login dan Sidebar.',
      });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan profil.' });
    } finally {
      setSaving(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ success: boolean; status: number; spreadsheetUrl?: string }>(
        '/api/sync/apps-script',
        { method: 'POST' },
        token
      );
      if (res.success) {
        if (res.spreadsheetUrl && !form.spreadsheet_url) {
          setForm((prev) => ({ ...prev, spreadsheet_url: res.spreadsheetUrl || prev.spreadsheet_url }));
        }
        setStatusMsg({ type: 'ok', text: 'Seluruh data & nilai berhasil dikirim ke Google Spreadsheet via Apps Script!' });
      } else {
        setStatusMsg({ type: 'err', text: `Apps Script merespons status ${res.status}. Pastikan Web App di-deploy "Anyone".` });
      }
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal sinkronisasi Apps Script.' });
    } finally {
      setSyncing(false);
    }
  };

  const handlePullFromSpreadsheet = async () => {
    setPulling(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{
        success: boolean;
        pulled: boolean;
        counts?: { students: number; teachers: number; grades: number; journals: number };
        settings?: SchoolSettings;
      }>(
        '/api/sync/pull',
        {
          method: 'POST',
          body: JSON.stringify({
            appsScriptUrl: form.apps_script_url || getSavedAppsScriptUrl(),
          }),
        },
        token
      );
      if (res.settings) {
        setForm(res.settings);
        setSavedAppsScriptUrl(res.settings.apps_script_url);
        onSettingsUpdated(res.settings);
      }
      onDataPulled?.();
      const c = res.counts;
      setStatusMsg({
        type: 'ok',
        text: res.pulled && c
          ? `Data berhasil ditarik dari Spreadsheet (${c.students} siswa, ${c.teachers} guru, ${c.grades} nilai, ${c.journals} jurnal).`
          : 'Terhubung ke Spreadsheet, data aplikasi sudah sesuai dengan Spreadsheet.',
      });
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menarik data dari Spreadsheet.' });
    } finally {
      setPulling(false);
    }
  };

  const handleCopyCrossDeviceLink = async () => {
    if (!form.apps_script_url) return;
    const baseUrl = (form.vercel_url || window.location.origin).replace(/\/$/, '');
    const shareLink = `${baseUrl}?gas=${encodeURIComponent(form.apps_script_url.trim())}`;
    try {
      await navigator.clipboard.writeText(shareLink);
      setStatusMsg({
        type: 'ok',
        text: 'Link koneksi perangkat lain disalin! Buka link ini di HP/laptop lain atau Vercel untuk terhubung otomatis ke Spreadsheet.',
      });
    } catch {
      setStatusMsg({ type: 'ok', text: `Link koneksi perangkat lain: ${shareLink}` });
    }
  };

  const handleDownloadGasFile = async (filename: 'Code.gs' | 'Index.html') => {
    try {
      const content = await apiFetch<string>(`/api/gas-template/${filename}`, {}, token);
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setStatusMsg({ type: 'err', text: err instanceof Error ? err.message : `Gagal mengunduh ${filename}.` });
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

      <form onSubmit={handleSave} className="space-y-6">
        {/* Identitas Sekolah */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Setting Profil Sekolah</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Data Kepala Sekolah, identitas sekolah, dan logo akan terhubung otomatis ke Login, Sidebar, Cetak Absen, dan Cetak Rapor.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Sekolah</label>
              <input
                type="text"
                required
                value={form.school_name}
                onChange={(e) => setForm({ ...form, school_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
              <input
                type="text"
                value={form.principal_name}
                onChange={(e) => setForm({ ...form, principal_name: e.target.value })}
                placeholder="Nama lengkap & gelar"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NUPTK</label>
              <input
                type="text"
                value={form.nuptk}
                onChange={(e) => setForm({ ...form, nuptk: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NPSN</label>
              <input
                type="text"
                value={form.npsn}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Akreditasi</label>
              <select
                value={form.accreditation}
                onChange={(e) => setForm({ ...form, accreditation: e.target.value as 'A' | 'B' | 'C' })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="A">A (Unggul)</option>
                <option value="B">B (Baik)</option>
                <option value="C">C (Cukup)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kurikulum</label>
              <select
                value={form.curriculum}
                onChange={(e) => setForm({ ...form, curriculum: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="Kurikulum Merdeka">Kurikulum Merdeka</option>
                <option value="Kurikulum 2013">Kurikulum 2013</option>
                <option value="Kurikulum Nasional">Kurikulum Nasional</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Pos</label>
              <input
                type="text"
                value={form.postal_code}
                onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Telp</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div className="md:col-span-2 lg:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Sekolah</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Upload Logo Sekolah */}
          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-4">
            {form.logo_data ? (
              <img
                src={form.logo_data}
                alt="Preview Logo Sekolah"
                referrerPolicy="no-referrer"
                className="w-20 h-20 object-contain rounded-xl border border-slate-200 bg-white p-1.5 shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-400 text-center p-2 shrink-0">
                Belum ada logo
              </div>
            )}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                Upload Logo Sekolah (JPEG, JPG, PNG)
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-sky-600" />
                  Pilih File Logo
                  <input
                    type="file"
                    accept=".jpeg,.jpg,.png,image/jpeg,image/png"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {form.logo_data && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, logo_data: '' })}
                    className="px-3 py-2 rounded-xl text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    Hapus Logo
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Integrasi Google Spreadsheet, Apps Script & Vercel */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Link2 className="w-4 h-4 text-sky-600" />
                Integrasi Spreadsheet, Apps Script & Vercel.app
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Semua data siswa, guru, jurnal, absensi, dan nilai rapor tersinkron otomatis dua arah dengan Google Spreadsheet via Apps Script dan siap digunakan lintas perangkat maupun Vercel.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadGasFile('Code.gs')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <Code2 className="w-3.5 h-3.5 text-sky-600" />
                Download Code.gs
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadGasFile('Index.html')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                Download Index.html
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL Web App Google Apps Script (hasil deploy Code.gs)
              </label>
              <input
                type="url"
                value={form.apps_script_url}
                onChange={(e) => setForm({ ...form, apps_script_url: e.target.value })}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Google Spreadsheet
                </label>
                <input
                  type="url"
                  value={form.spreadsheet_url}
                  onChange={(e) => setForm({ ...form, spreadsheet_url: e.target.value })}
                  placeholder="Terisi otomatis setelah sinkronisasi atau isi manual"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    URL Aplikasi Vercel (vercel.app)
                  </label>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, vercel_url: window.location.origin })}
                    className="text-[11px] font-semibold text-sky-600 hover:text-sky-700"
                  >
                    Gunakan URL Aktif
                  </button>
                </div>
                <input
                  type="url"
                  value={form.vercel_url}
                  onChange={(e) => setForm({ ...form, vercel_url: e.target.value })}
                  placeholder="https://saras-rapor.vercel.app"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleManualSync}
                disabled={syncing || pulling || !form.apps_script_url}
                className="px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Mengirim...' : 'Kirim ke Spreadsheet'}
              </button>

              <button
                type="button"
                onClick={handlePullFromSpreadsheet}
                disabled={pulling || syncing || (!form.apps_script_url && !getSavedAppsScriptUrl())}
                className="px-4 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 text-sky-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CloudDownload className={`w-4 h-4 ${pulling ? 'animate-pulse' : ''}`} />
                {pulling ? 'Menarik Data...' : 'Tarik Data Spreadsheet'}
              </button>

              <button
                type="button"
                onClick={() => void handleCopyCrossDeviceLink()}
                disabled={!form.apps_script_url}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Copy className="w-4 h-4 text-slate-600" />
                Salin Link Perangkat Lain
              </button>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Profil & Pengaturan'}
            </button>
          </div>
        </section>
      </form>

      {/* Installer Android & Google Play Store */}
      <section className="bg-gradient-to-br from-blue-50 via-sky-50 to-white border border-blue-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-blue-950 flex items-center gap-2">
            <Package className="w-4 h-4 text-blue-700" />
            Installer Aplikasi Android &amp; Google Play Store (.AAB / .APK)
          </h3>
          <p className="text-xs text-slate-600 max-w-2xl">
            Pasang SARAS langsung di HP guru/wali kelas atau buat paket <strong>.aab</strong> &amp; <strong>.apk</strong> siap rilis ke Google Play Console lengkap dengan file verifikasi Digital Asset Links.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <PWAInstallButton />
          {onOpenPlayStoreModal && (
            <button
              type="button"
              onClick={onOpenPlayStoreModal}
              className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-xs transition-colors"
            >
              <Package className="w-4 h-4" />
              Buka Generator Play Store
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
