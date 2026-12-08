import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already running as an installed standalone PWA or Play Store TWA
  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Install SARAS langsung ke HP Android / Desktop"
        className={`inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors whitespace-nowrap shadow-xs ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install Aplikasi</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        title="Cara pasang SARAS sebagai aplikasi di Android / iPhone"
        className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold transition-colors whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${className}`}
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span>{isIOS ? 'Install di iPhone' : 'Install di HP'}</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-5 shadow-xl">
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-700" />
                {isIOS ? 'Install SARAS di iPhone / iPad' : 'Install SARAS di Android / Chrome'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-xs sm:text-sm text-slate-600 space-y-2 list-decimal pl-4 leading-relaxed">
                <li>Buka halaman SARAS ini menggunakan browser <strong>Safari</strong>.</li>
                <li>Ketuk tombol <strong>Bagikan (Share)</strong> pada bilah Safari.</li>
                <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
              </ol>
            ) : (
              <ol className="text-xs sm:text-sm text-slate-600 space-y-2 list-decimal pl-4 leading-relaxed">
                <li>Buka URL aplikasi SARAS di browser <strong>Google Chrome</strong> Android / Desktop.</li>
                <li>Ketuk menu titik tiga (⋮) di pojok kanan atas browser.</li>
                <li>Pilih <strong>Instal Aplikasi / Tambahkan ke Layar Utama</strong> agar berjalan layar penuh seperti aplikasi Play Store.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-blue-700 hover:bg-blue-800 py-2 text-xs sm:text-sm font-semibold text-white transition-colors"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
