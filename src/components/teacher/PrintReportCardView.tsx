import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, Eye, FileSpreadsheet, Printer } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import type { SchoolSettings, Student, TeacherContext } from '../../types';

interface PrintReportCardViewProps {
  token: string;
  settings: SchoolSettings | null;
  teacherContext: TeacherContext | null;
}

interface ReportSubjectRow {
  subject_code: string;
  subject_name: string;
  teacher_name: string;
  final_score: number;
  competency: string;
}

interface StudentReport {
  student: Student;
  subjects: ReportSubjectRow[];
  attendance: { S: number; I: number; A: number };
}

interface RaporResponse {
  settings: SchoolSettings;
  homeroomTeacherName: string;
  academicYear: string;
  semester: string;
  className: string;
  reports: StudentReport[];
}

export const PrintReportCardView: React.FC<PrintReportCardViewProps> = ({
  token,
  settings,
  teacherContext,
}) => {
  const homeroomClasses =
    teacherContext?.myHomerooms && teacherContext.myHomerooms.length > 0
      ? teacherContext.myHomerooms.map((h) => h.class_name)
      : teacherContext?.allHomerooms && teacherContext.allHomerooms.length > 0
        ? teacherContext.allHomerooms.map((h) => h.class_name)
        : ['7A', '7B', '7C', '7D', '8A', '8B', '8C', '8D', '9A', '9B', '9C', '9D'];
  const [selectedClass, setSelectedClass] = useState(homeroomClasses[0] || '');
  const [academicYear, setAcademicYear] = useState('2025/2026');
  const [semester, setSemester] = useState('Ganjil');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [raporData, setRaporData] = useState<RaporResponse | null>(null);
  const [showPreview, setShowPreview] = useState(true);

  useEffect(() => {
    if (!selectedClass && homeroomClasses.length > 0) {
      setSelectedClass(homeroomClasses[0]);
    }
  }, [homeroomClasses.join(',')]);

  const loadRapor = async () => {
    if (!selectedClass) return;
    const params = new URLSearchParams({
      className: selectedClass,
      academicYear,
      semester,
    });
    if (selectedStudentId) params.set('studentId', selectedStudentId);
    const data = await apiFetch<RaporResponse>(`/api/rapor?${params.toString()}`, {}, token);
    setRaporData(data);
  };

  useEffect(() => {
    void loadRapor();
  }, [selectedClass, academicYear, semester, selectedStudentId]);

  const allStudentsInClass = raporData?.reports.map((r) => r.student) || [];
  const activeReports = raporData?.reports || [];

  const handleDownloadXlsx = () => {
    if (!raporData) return;
    const rows: Array<Record<string, unknown>> = [];
    for (const rep of raporData.reports) {
      if (rep.subjects.length === 0) {
        rows.push({
          'Nama Siswa': rep.student.name,
          Kelas: rep.student.class_name,
          'Mata Pelajaran': '-',
          'Nilai Akhir': 0,
          'Capaian Kompetensi': '-',
          Sakit: rep.attendance.S,
          Ijin: rep.attendance.I,
          Alpha: rep.attendance.A,
        });
      } else {
        for (const s of rep.subjects) {
          rows.push({
            'Nama Siswa': rep.student.name,
            Kelas: rep.student.class_name,
            'Kode Mapel': s.subject_code,
            'Mata Pelajaran': s.subject_name,
            'Guru Mapel': s.teacher_name,
            'Nilai Akhir': s.final_score,
            'Capaian Kompetensi': s.competency,
            Sakit: rep.attendance.S,
            Ijin: rep.attendance.I,
            Alpha: rep.attendance.A,
          });
        }
      }
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Rapor_${selectedClass}`);
    XLSX.writeFile(wb, `Rekap_Rapor_Kelas_${selectedClass}_${semester}.xlsx`);
  };

  const handleDownloadPdf = (rep: StudentReport) => {
    const doc = new jsPDF();
    const s = raporData?.settings || settings;

    doc.setFontSize(14);
    doc.text(s?.school_name || 'LAPORAN HASIL BELAJAR (RAPOR)', 14, 16);
    doc.setFontSize(9);
    doc.text(`${s?.address || ''} ${s?.postal_code ? `(${s.postal_code})` : ''}`, 14, 22);
    doc.setFontSize(11);
    doc.text('LAPORAN CAPAIAN HASIL BELAJAR PESERTA DIDIK', 14, 30);

    doc.setFontSize(9);
    doc.text(`Nama Peserta Didik : ${rep.student.name}`, 14, 38);
    doc.text(`Kelas               : ${rep.student.class_name}`, 14, 43);
    doc.text(`Tahun Pelajaran     : ${academicYear}`, 120, 38);
    doc.text(`Semester            : ${semester}`, 120, 43);

    autoTable(doc, {
      startY: 50,
      head: [['No', 'Mata Pelajaran', 'Nilai Akhir', 'Capaian Kompetensi']],
      body:
        rep.subjects.length > 0
          ? rep.subjects.map((sub, i) => [
              i + 1,
              sub.subject_name,
              sub.final_score,
              sub.competency,
            ])
          : [['-', 'Belum ada mata pelajaran pada kelas ini', '-', '-']],
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: { 0: { cellWidth: 10 }, 2: { cellWidth: 22, halign: 'center' } },
    });

    const afterTableY =
      (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

    autoTable(doc, {
      startY: afterTableY,
      head: [['Ketidakhadiran', 'Jumlah Hari']],
      body: [
        ['Sakit', `${rep.attendance.S} hari`],
        ['Ijin', `${rep.attendance.I} hari`],
        ['Tanpa Keterangan (Alpha)', `${rep.attendance.A} hari`],
      ],
      tableWidth: 90,
      styles: { fontSize: 8.5 },
    });

    const sigY =
      (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
    doc.setFontSize(9.5);
    doc.text('Mengetahui,', 14, sigY);
    doc.text('Kepala Sekolah', 14, sigY + 5);
    doc.text(s?.principal_name || '________________________', 14, sigY + 25);
    if (s?.nuptk) {
      doc.setFontSize(8);
      doc.text(`NUPTK. ${s.nuptk}`, 14, sigY + 30);
    }

    doc.setFontSize(9.5);
    doc.text(`Wali Kelas ${rep.student.class_name}`, 135, sigY + 5);
    doc.text(raporData?.homeroomTeacherName || 'Wali Kelas', 135, sigY + 25);

    doc.save(`Rapor_${rep.student.name.replace(/\s+/g, '_')}_${rep.student.class_name}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Menu Cetak Rapor (Wali Kelas)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rekap seluruh mata pelajaran otomatis dari Input Rapor Guru Mata Pelajaran untuk kelas binaan Anda.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Eye className="w-4 h-4 text-sky-600" />
              {showPreview ? 'Sembunyikan Print Preview' : 'Print Preview'}
            </button>
            <button
              type="button"
              onClick={handleDownloadXlsx}
              className="px-3.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-semibold text-emerald-800 inline-flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Download XLSX
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Cetak Rapor
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
            <select
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value);
                setSelectedStudentId('');
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {homeroomClasses.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Siswa</label>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">Semua Siswa ({allStudentsInClass.length})</option>
              {allStudentsInClass.map((st) => (
                <option key={st.id} value={String(st.id)}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Pelajaran</label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="2024/2025">2024/2025</option>
              <option value="2025/2026">2025/2026</option>
              <option value="2026/2027">2026/2027</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
        </div>
      </section>

      {/* Print Preview Cards */}
      {showPreview && (
        <div className="space-y-6">
          {activeReports.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
              Belum ada data siswa di Kelas {selectedClass}.
            </div>
          ) : (
            activeReports.map((rep) => {
              const s = raporData?.settings || settings;
              return (
                <article
                  key={rep.student.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 break-after-page"
                >
                  {/* Kop Sekolah */}
                  <div className="flex items-start justify-between gap-4 border-b-2 border-slate-800 pb-4">
                    <div className="flex items-center gap-4">
                      {s?.logo_data && (
                        <img
                          src={s.logo_data}
                          alt="Logo Sekolah"
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 object-contain"
                        />
                      )}
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          {s?.school_name || 'Nama Sekolah'}
                        </h3>
                        <p className="text-xs text-slate-600">
                          {s?.address || ''} {s?.postal_code ? `Kode Pos ${s.postal_code}` : ''}{' '}
                          {s?.phone ? `· Telp. ${s.phone}` : ''}
                        </p>
                        <p className="text-xs text-slate-500">
                          NPSN: {s?.npsn || '-'} · Akreditasi: {s?.accreditation || 'A'} ·{' '}
                          {s?.curriculum || 'Kurikulum Merdeka'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(rep)}
                      className="no-print px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF
                    </button>
                  </div>

                  {/* Identitas Siswa */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                    <div>
                      <span className="text-slate-500">Nama Siswa:</span>{' '}
                      <span className="font-bold text-slate-900">{rep.student.name}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Tahun Pelajaran:</span>{' '}
                      <span className="font-semibold text-slate-900">{academicYear}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Kelas:</span>{' '}
                      <span className="font-semibold font-mono-tabular text-slate-900">
                        {rep.student.class_name}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Semester:</span>{' '}
                      <span className="font-semibold text-slate-900">{semester}</span>
                    </div>
                  </div>

                  {/* Tabel Nilai Seluruh Mata Pelajaran */}
                  <div className="overflow-x-auto border border-slate-300 rounded-xl">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300 text-xs font-bold text-slate-800">
                          <th className="px-3 py-2.5 w-12 border-r border-slate-200">No</th>
                          <th className="px-3 py-2.5 border-r border-slate-200">Mata Pelajaran</th>
                          <th className="px-3 py-2.5 w-28 text-center border-r border-slate-200">
                            Nilai Akhir
                          </th>
                          <th className="px-3 py-2.5">Capaian Kompetensi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {rep.subjects.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400">
                              Belum ada mata pelajaran yang ditugaskan untuk Kelas {rep.student.class_name}.
                            </td>
                          </tr>
                        ) : (
                          rep.subjects.map((sub, idx) => (
                            <tr key={sub.subject_code + idx}>
                              <td className="px-3 py-2 font-mono-tabular border-r border-slate-200">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2 border-r border-slate-200">
                                <div className="font-semibold text-slate-900">{sub.subject_name}</div>
                                <div className="text-[11px] text-slate-500">Pengajar: {sub.teacher_name}</div>
                              </td>
                              <td className="px-3 py-2 text-center font-mono-tabular font-bold text-slate-900 border-r border-slate-200">
                                {sub.final_score}
                              </td>
                              <td className="px-3 py-2 text-xs text-slate-700">{sub.competency}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Ketidakhadiran */}
                  <div className="max-w-xs border border-slate-300 rounded-xl overflow-hidden text-xs">
                    <div className="bg-slate-100 px-3 py-2 font-bold border-b border-slate-300">
                      Ketidakhadiran
                    </div>
                    <div className="divide-y divide-slate-200">
                      <div className="px-3 py-1.5 flex justify-between">
                        <span>Sakit</span>
                        <span className="font-mono-tabular font-semibold">{rep.attendance.S} hari</span>
                      </div>
                      <div className="px-3 py-1.5 flex justify-between">
                        <span>Ijin</span>
                        <span className="font-mono-tabular font-semibold">{rep.attendance.I} hari</span>
                      </div>
                      <div className="px-3 py-1.5 flex justify-between">
                        <span>Tanpa Keterangan (Alpha)</span>
                        <span className="font-mono-tabular font-semibold">{rep.attendance.A} hari</span>
                      </div>
                    </div>
                  </div>

                  {/* Tanda Tangan Mengetahui Kepala Sekolah & Wali Kelas */}
                  <div className="pt-4 grid grid-cols-2 gap-8 text-sm">
                    <div>
                      <div>Mengetahui,</div>
                      <div className="font-semibold">Kepala Sekolah</div>
                      <div className="h-16" />
                      <div className="font-bold underline">
                        {s?.principal_name || 'Nama Kepala Sekolah (Belum Diisi)'}
                      </div>
                      {s?.nuptk && (
                        <div className="text-xs text-slate-500 font-mono-tabular">NUPTK. {s.nuptk}</div>
                      )}
                    </div>
                    <div className="text-right">
                      <div>&nbsp;</div>
                      <div className="font-semibold">Wali Kelas {rep.student.class_name}</div>
                      <div className="h-16" />
                      <div className="font-bold underline">
                        {raporData?.homeroomTeacherName || 'Wali Kelas'}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
