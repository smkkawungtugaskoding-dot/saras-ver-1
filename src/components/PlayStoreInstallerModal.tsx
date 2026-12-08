import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  Package,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface PlayStoreInstallerModalProps {
  open: boolean;
  onClose: () => void;
  defaultUrl?: string;
  schoolName?: string;
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const PlayStoreInstallerModal: React.FC<PlayStoreInstallerModalProps> = ({
  open,
  onClose,
  defaultUrl = '',
  schoolName = 'SARAS',
}) => {
  const [siteUrl, setSiteUrl] = useState(defaultUrl || (typeof window !== 'undefined' ? window.location.origin : ''));
  const [packageId, setPackageId] = useState('id.sch.saras.rapor');
  const [appName, setAppName] = useState(`SARAS — ${schoolName || 'Rapor Sekolah'}`.slice(0, 50));
  const [launcherName, setLauncherName] = useState('SARAS Rapor');
  const [versionCode, setVersionCode] = useState('1');
  const [versionName, setVersionName] = useState('1.0.0');
  const [sha256, setSha256] = useState('');
  const [swReady, setSwReady] = useState(false);
  const [manifestReady, setManifestReady] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (defaultUrl) {
      setSiteUrl(defaultUrl);
    } else if (typeof window !== 'undefined') {
      setSiteUrl(window.location.origin);
    }
    if (schoolName) {
      setAppName(`SARAS — ${schoolName}`.slice(0, 50));
    }

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => setSwReady(regs.length > 0))
        .catch(() => setSwReady(false));
    }

    fetch('/manifest.webmanifest')
      .then((res) => setManifestReady(res.ok))
      .catch(() => setManifestReady(false));
  }, [open, defaultUrl, schoolName]);

  if (!open) return null;

  const cleanUrl = siteUrl.trim().replace(/\/$/, '') || (typeof window !== 'undefined' ? window.location.origin : '');
  let parsedHost = 'saras-rapor.vercel.app';
  let isHttps = false;
  try {
    const u = new URL(cleanUrl);
    parsedHost = u.host;
    isHttps = u.protocol === 'https:';
  } catch {
    isHttps = cleanUrl.startsWith('https://');
  }

  const sanitizedPackageId = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(packageId.trim())
    ? packageId.trim()
    : 'id.sch.saras.rapor';
  const cleanLauncher = (launcherName.trim() || 'SARAS Rapor').slice(0, 12);
  const parsedVersionCode = Math.max(1, parseInt(versionCode, 10) || 1);
  const cleanVersionName = versionName.trim() || '1.0.0';
  const cleanSha256 =
    sha256.trim() ||
    '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';

  const pwabuilderUrl = `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(cleanUrl)}`;

  const handleDownloadTwaManifest = () => {
    const manifest = {
      packageId: sanitizedPackageId,
      host: parsedHost,
      name: appName.trim() || 'SARAS — Sistem Aplikasi Rapor Sekolah',
      launcherName: cleanLauncher,
      display: 'standalone',
      themeColor: '#1E3A8A',
      themeColorDark: '#0F172A',
      navigationColor: '#1E3A8A',
      navigationColorDark: '#0F172A',
      navigationDividerColor: '#1E3A8A',
      navigationDividerColorDark: '#0F172A',
      backgroundColor: '#F8FAFC',
      enableNotifications: true,
      startUrl: '/',
      iconUrl: `${cleanUrl}/pwa-512x512.png`,
      maskableIconUrl: `${cleanUrl}/pwa-maskable-512x512.png`,
      monochromeIconUrl: `${cleanUrl}/pwa-192x192.png`,
      splashScreenFadeOutDuration: 300,
      signingKey: {
        path: './android.keystore',
        alias: 'saras-key',
      },
      appVersionName: cleanVersionName,
      appVersionCode: parsedVersionCode,
      shortcuts: [],
      generatorApp: 'bubblewrap-cli',
      webManifestUrl: `${cleanUrl}/manifest.webmanifest`,
      fallbackType: 'customtabs',
      features: {
        locationDelegation: { enabled: false },
        playBilling: { enabled: false },
      },
      alphaDependencies: { enabled: false },
      enableSiteSettingsShortcut: true,
      isChromeOSOnly: false,
      isMetaQuest: false,
      fullScopeUrl: `${cleanUrl}/`,
      minSdkVersion: 21,
      orientation: 'default',
      fingerprints: sha256.trim() ? [{ name: 'PlayStoreSigning', value: sha256.trim() }] : [],
    };
    downloadTextFile('twa-manifest.json', JSON.stringify(manifest, null, 2), 'application/json;charset=utf-8');
  };

  const handleDownloadAssetLinks = () => {
    const payload = [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: sanitizedPackageId,
          sha256_cert_fingerprints: [cleanSha256],
        },
      },
    ];
    downloadTextFile('assetlinks.json', JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
  };

  const handleDownloadBuildScript = (platform: 'sh' | 'bat') => {
    if (platform === 'sh') {
      const sh = `#!/usr/bin/env bash
set -e
echo "=== SARAS Google Play Store Installer Builder (.AAB & .APK) ==="
echo "Pastikan Node.js >= 18 dan twa-manifest.json ada di folder ini."
if [ ! -f "twa-manifest.json" ]; then
  echo "File twa-manifest.json tidak ditemukan! Download dari aplikasi SARAS terlebih dahulu."
  exit 1
fi
npx --yes @bubblewrap/cli update
npx --yes @bubblewrap/cli build
echo ""
echo "BERHASIL! File siap:"
echo "1. app-release-bundle.aab -> Unggah ke Google Play Console"
echo "2. app-release-signed.apk -> Installer langsung Android"
`;
      downloadTextFile('build-playstore.sh', sh);
    } else {
      const bat = `@echo off
echo === SARAS Google Play Store Installer Builder (.AAB ^& .APK) ===
echo Pastikan Node.js ^>= 18 dan twa-manifest.json ada di folder ini.
if not exist twa-manifest.json (
  echo File twa-manifest.json tidak ditemukan! Download dari aplikasi SARAS terlebih dahulu.
  pause
  exit /b 1
)
call npx --yes @bubblewrap/cli update
call npx --yes @bubblewrap/cli build
echo.
echo BERHASIL! File siap:
echo 1. app-release-bundle.aab -^> Unggah ke Google Play Console
echo 2. app-release-signed.apk -^> Installer langsung Android
pause
`;
      downloadTextFile('build-playstore.bat', bat);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-900 via-blue-950 to-slate-900 px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-blue-700/70 flex items-center justify-center text-sky-200 shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white truncate">
                Installer Android &amp; Paket Google Play Store
              </h2>
              <p className="text-xs text-blue-200 truncate">
                Siapkan installer langsung HP maupun file .AAB / .APK untuk rilis ke Google Play Console.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-blue-800/60 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          {/* Status Kesiapan Play Store / PWA */}
          <div className="rounded-xl border border-blue-200 bg-sky-50/70 p-4">
            <div className="text-xs font-bold text-blue-950 mb-2.5 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              Status Kesiapan Aplikasi untuk Android &amp; Google Play Store
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="flex items-center gap-1.5 rounded-lg bg-white border border-blue-100 px-2.5 py-2">
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${manifestReady ? 'text-emerald-600' : 'text-amber-500'}`} />
                <span className="text-slate-700 font-medium">Web Manifest</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg bg-white border border-blue-100 px-2.5 py-2">
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${swReady ? 'text-emerald-600' : 'text-amber-500'}`} />
                <span className="text-slate-700 font-medium">Service Worker</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg bg-white border border-blue-100 px-2.5 py-2">
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${isHttps ? 'text-emerald-600' : 'text-amber-500'}`} />
                <span className="text-slate-700 font-medium">{isHttps ? 'HTTPS Aktif' : 'Butuh HTTPS'}</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg bg-white border border-blue-100 px-2.5 py-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span className="text-slate-700 font-medium">Ikon 192 &amp; 512px</span>
              </div>
            </div>
          </div>

          {/* Opsi 1: Install Langsung di HP / Perangkat */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                Opsi 1: Install Langsung ke HP Android / Desktop
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Pasang langsung ikon SARAS ke layar utama HP guru &amp; admin tanpa menunggu proses review Play Store.
              </p>
            </div>
            <div className="shrink-0">
              <PWAInstallButton />
            </div>
          </div>

          {/* Opsi 2 & 3: Konfigurasi Paket Play Store (.AAB & .APK) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-700" />
                Opsi 2: Generator Installer Google Play Store (.AAB &amp; .APK)
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                Atur identitas aplikasi Android di bawah ini, lalu generate paket via PWABuilder (tanpa coding) atau unduh file build Bubblewrap untuk menghasilkan file <strong>.aab</strong> (Google Play Console) &amp; <strong>.apk</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Aplikasi Produksi (HTTPS Vercel / Domain Sekolah)
                </label>
                <input
                  type="url"
                  value={siteUrl}
                  onChange={(e) => setSiteUrl(e.target.value)}
                  placeholder="https://saras-rapor.vercel.app"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Android Package ID (Unik di Play Store)
                </label>
                <input
                  type="text"
                  value={packageId}
                  onChange={(e) => setPackageId(e.target.value)}
                  placeholder="id.sch.saras.rapor"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-mono-tabular"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Aplikasi di Play Store
                </label>
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Ikon HP (Maks 12 Huruf)
                </label>
                <input
                  type="text"
                  maxLength={12}
                  value={launcherName}
                  onChange={(e) => setLauncherName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Version Code</label>
                  <input
                    type="number"
                    min={1}
                    value={versionCode}
                    onChange={(e) => setVersionCode(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Version Name</label>
                  <input
                    type="text"
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-mono-tabular"
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SHA-256 Fingerprint Keystore / Play App Signing (Opsional untuk Asset Links)
                </label>
                <input
                  type="text"
                  value={sha256}
                  onChange={(e) => setSha256(e.target.value)}
                  placeholder="AA:BB:CC:... (didapat dari Google Play Console -> App Integrity)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono-tabular"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex flex-wrap gap-2">
              <a
                href={pwabuilderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buat Paket .AAB via PWABuilder (1-Klik)
              </a>

              <button
                type="button"
                onClick={handleDownloadTwaManifest}
                className="px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                Download twa-manifest.json
              </button>

              <button
                type="button"
                onClick={handleDownloadAssetLinks}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download assetlinks.json
              </button>

              <button
                type="button"
                onClick={() => handleDownloadBuildScript('bat')}
                className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Terminal className="w-3.5 h-3.5" />
                Skrip Build Windows (.bat)
              </button>

              <button
                type="button"
                onClick={() => handleDownloadBuildScript('sh')}
                className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Terminal className="w-3.5 h-3.5" />
                Skrip Build Mac/Linux (.sh)
              </button>
            </div>

            {/* Panduan Singkat Play Store */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
              <div className="font-bold text-slate-900">Langkah Publikasi ke Google Play Store:</div>
              <ol className="list-decimal pl-4 space-y-1">
                <li>Pastikan aplikasi sudah di-deploy ke domain HTTPS (misal Vercel).</li>
                <li>
                  Klik <strong>Buat Paket .AAB via PWABuilder</strong> (atau unduh <code>twa-manifest.json</code> + skrip build untuk menjalankan Bubblewrap CLI secara lokal) hingga mendapat file <strong>.aab</strong> dan <strong>.apk</strong>.
                </li>
                <li>Unggah file <strong>.aab</strong> ke akun <strong>Google Play Console</strong> Anda.</li>
                <li>
                  Salin <strong>SHA-256 Certificate Fingerprint</strong> dari Play Console (<em>Setup -&gt; App signing</em>) lalu isi ke Environment Variable Vercel <code>ANDROID_PACKAGE_NAME</code> dan <code>ANDROID_SHA256_FINGERPRINT</code> agar bilah alamat Chrome otomatis hilang saat dibuka dari Play Store.
                </li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
