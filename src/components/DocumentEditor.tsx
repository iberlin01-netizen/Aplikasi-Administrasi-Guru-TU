import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  CloudOff,
  Download,
  FileDown,
  History,
  ImagePlus,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { exportDocumentToDocx, exportDocumentToPdf } from '../lib/documentExport';
import { listDocumentRevisions, uploadMediaFileToStorage } from '../lib/firestoreService';
import {
  EmbeddedMediaItem,
  LearningDocumentRecord,
  LkpdContent,
  LkpdSoalItem,
  ModulAjarContent,
  PaperOrientation,
  PaperSize,
} from '../types/curriculum';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'offline';

interface DocumentEditorProps {
  docRecord: LearningDocumentRecord;
  saveStatus: SaveStatus;
  uid: string;
  onChange: (updated: LearningDocumentRecord) => void;
  onSaveAsTemplate: (docRecord: LearningDocumentRecord) => Promise<void>;
  onRegenerate?: () => void;
  onRequestMediaPicker?: (target: 'modul' | 'lkpd') => void;
  regenerating?: boolean;
}

export const DocumentEditor: React.FC<DocumentEditorProps> = ({
  docRecord,
  saveStatus,
  uid,
  onChange,
  onSaveAsTemplate,
  onRegenerate,
  onRequestMediaPicker,
  regenerating,
}) => {
  const [activeTab, setActiveTab] = useState<'modul' | 'lkpd'>(
    docRecord.content.modulAjar ? 'modul' : 'lkpd'
  );
  const [exporting, setExporting] = useState<string | null>(null);
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  const [revisions, setRevisions] = useState<any[]>([]);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [templateSavedMsg, setTemplateSavedMsg] = useState<string | null>(null);

  const modul = docRecord.content.modulAjar;
  const lkpd = docRecord.content.lkpd;
  const paper = docRecord.paperConfig || {
    size: 'A4' as PaperSize,
    orientation: 'portrait' as PaperOrientation,
    marginMm: 20,
    showPageNumbers: true,
  };

  const updatePaper = (patch: Partial<typeof paper>) => {
    onChange({
      ...docRecord,
      paperConfig: { ...paper, ...patch },
    });
  };

  const updateModul = (patch: Partial<ModulAjarContent>) => {
    if (!modul) return;
    onChange({
      ...docRecord,
      content: {
        ...docRecord.content,
        modulAjar: { ...modul, ...patch },
      },
    });
  };

  const updateLkpd = (patch: Partial<LkpdContent>) => {
    if (!lkpd) return;
    onChange({
      ...docRecord,
      content: {
        ...docRecord.content,
        lkpd: { ...lkpd, ...patch },
      },
    });
  };

  const handleUploadSchoolLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadMediaFileToStorage(uid, file, 'logos');
      updatePaper({ schoolLogoUrl: url });
    } catch {
      // Fallback small local preview via FileReader if Storage bucket CORS is restricted
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.length < 180000) {
          updatePaper({ schoolLogoUrl: reader.result });
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleOpenRevisions = async () => {
    setRevisionsOpen(true);
    try {
      const list = await listDocumentRevisions(docRecord.id);
      setRevisions(list);
    } catch {
      setRevisions([]);
    }
  };

  const handleExportPdf = (scope: 'modul' | 'lkpd' | 'both') => {
    setExporting(`pdf_${scope}`);
    try {
      exportDocumentToPdf(docRecord, scope);
    } finally {
      setExporting(null);
    }
  };

  const handleExportDocx = async (scope: 'modul' | 'lkpd' | 'both') => {
    setExporting(`docx_${scope}`);
    try {
      await exportDocumentToDocx(docRecord, scope);
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    const styleId = 'gc-dynamic-print-page';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const sizeCss = paper.size === 'F4' ? '215mm 330mm' : 'A4';
    styleEl.textContent = `@page { size: ${sizeCss} ${paper.orientation}; margin: ${paper.marginMm || 20}mm; }`;
    window.print();
  };

  const handleSaveTemplateClick = async () => {
    await onSaveAsTemplate(docRecord);
    setTemplateSavedMsg('Disimpan ke Bank Template Pembelajaran.');
    setTimeout(() => setTemplateSavedMsg(null), 3500);
  };

  const handleUpdateMedia = (
    target: 'modul' | 'lkpd',
    idx: number,
    patch: Partial<EmbeddedMediaItem>
  ) => {
    const list = target === 'modul' ? modul?.mediaTersemat || [] : lkpd?.mediaTersemat || [];
    const next = list.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    if (target === 'modul') updateModul({ mediaTersemat: next });
    else updateLkpd({ mediaTersemat: next });
  };

  const handleRemoveMedia = (target: 'modul' | 'lkpd', idx: number) => {
    const list = target === 'modul' ? modul?.mediaTersemat || [] : lkpd?.mediaTersemat || [];
    const next = list.filter((_, i) => i !== idx);
    if (target === 'modul') updateModul({ mediaTersemat: next });
    else updateLkpd({ mediaTersemat: next });
  };

  const renderEmbeddedMediaList = (target: 'modul' | 'lkpd', items?: EmbeddedMediaItem[]) => {
    if (!items || items.length === 0) return null;
    return (
      <div className="space-y-4 my-4">
        {items.map((item, idx) => {
          const imgSrc =
            item.type === 'svg' && item.svgContent
              ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svgContent)}`
              : item.url;
          const alignClass =
            item.align === 'left'
              ? 'mr-auto'
              : item.align === 'right'
              ? 'ml-auto'
              : 'mx-auto';
          return (
            <div
              key={item.id}
              className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2 print:border-0 print:bg-white"
            >
              {item.type === 'video' ? (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">Video Pembelajaran: {item.title}</p>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-700 underline break-all"
                  >
                    {item.url}
                  </a>
                </div>
              ) : (
                <div style={{ width: `${item.widthPercent || 75}%` }} className={alignClass}>
                  <img
                    src={imgSrc}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full rounded border border-slate-200 bg-white object-contain"
                  />
                </div>
              )}

              <input
                type="text"
                value={item.caption || item.title}
                onChange={(e) => handleUpdateMedia(target, idx, { caption: e.target.value })}
                className="w-full text-center text-xs text-slate-600 bg-transparent border-b border-transparent focus:border-blue-500 focus:outline-none py-1"
              />

              <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600">
                {item.type !== 'video' && (
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5">
                      <span>Ukuran:</span>
                      <input
                        type="range"
                        min={30}
                        max={100}
                        step={5}
                        value={item.widthPercent || 75}
                        onChange={(e) =>
                          handleUpdateMedia(target, idx, { widthPercent: Number(e.target.value) })
                        }
                      />
                      <span className="tabular-nums">{item.widthPercent || 75}%</span>
                    </label>
                    <select
                      value={item.align || 'center'}
                      onChange={(e) =>
                        handleUpdateMedia(target, idx, {
                          align: e.target.value as 'left' | 'center' | 'right',
                        })
                      }
                      className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                    >
                      <option value="left">Rata Kiri</option>
                      <option value="center">Rata Tengah</option>
                      <option value="right">Rata Kanan</option>
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveMedia(target, idx)}
                  className="text-red-600 hover:underline inline-flex items-center gap-1 ml-auto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Media</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const paperWidthClass =
    paper.orientation === 'landscape' ? 'max-w-[1120px]' : 'max-w-[820px]';

  return (
    <div className="space-y-4">
      {/* Sticky Editor Control Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <input
              type="text"
              value={docRecord.title}
              onChange={(e) => onChange({ ...docRecord, title: e.target.value })}
              className="w-full text-lg font-bold text-slate-900 border-b border-transparent hover:border-slate-200 focus:border-blue-600 focus:outline-none py-0.5"
            />
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 mt-1">
              <span>{docRecord.jenjang}</span>
              <span aria-hidden="true">·</span>
              <span>Fase {docRecord.fase}</span>
              <span aria-hidden="true">·</span>
              <span>{docRecord.mataPelajaran}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Revisi v{docRecord.version}</span>
              <span aria-hidden="true">·</span>
              {saveStatus === 'saving' && (
                <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Menyimpan...
                </span>
              )}
              {saveStatus === 'saved' && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Tersimpan
                </span>
              )}
              {saveStatus === 'offline' && (
                <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                  <CloudOff className="w-3 h-3" />
                  Cache Lokal (Menunggu Koneksi)
                </span>
              )}
              {saveStatus === 'error' && (
                <span className="text-red-700 font-semibold">Gagal menyimpan</span>
              )}
            </div>
          </div>

          {/* Primary Export & Utility Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                disabled={regenerating}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {regenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Regenerasi AI</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenRevisions}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span>Riwayat</span>
            </button>
            <button
              type="button"
              onClick={handleSaveTemplateClick}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-emerald-700" />
              <span>Simpan Template</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Langsung</span>
            </button>
          </div>
        </div>

        {/* Paper Format, Logo & Download Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={paper.size}
              onChange={(e) => updatePaper({ size: e.target.value as PaperSize })}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium"
            >
              <option value="A4">Kertas A4</option>
              <option value="F4">Kertas F4 / Folio</option>
            </select>
            <select
              value={paper.orientation}
              onChange={(e) => updatePaper({ orientation: e.target.value as PaperOrientation })}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium"
            >
              <option value="portrait">Portrait (Tegak)</option>
              <option value="landscape">Landscape (Mendatar)</option>
            </select>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white">
              <span className="text-slate-600">Margin:</span>
              <input
                type="number"
                min={10}
                max={35}
                value={paper.marginMm || 20}
                onChange={(e) => updatePaper({ marginMm: Number(e.target.value) || 20 })}
                className="w-12 text-center tabular-nums focus:outline-none"
              />
              <span>mm</span>
            </label>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-semibold text-slate-700 whitespace-nowrap">
              {uploadingLogo ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>Logo Sekolah</span>
              <input type="file" accept="image/*" onChange={handleUploadSchoolLogo} className="hidden" />
            </label>
            {onRequestMediaPicker && (
              <button
                type="button"
                onClick={() => onRequestMediaPicker(activeTab)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg font-semibold whitespace-nowrap"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Sisipkan Gambar/Video</span>
              </button>
            )}
          </div>

          {/* Export Buttons (PDF & DOCX) */}
          <div className="flex flex-wrap items-center gap-2">
            {modul && (
              <>
                <button
                  type="button"
                  onClick={() => handleExportPdf('modul')}
                  disabled={exporting !== null}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Modul Ajar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportDocx('modul')}
                  disabled={exporting !== null}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Modul Ajar DOCX</span>
                </button>
              </>
            )}
            {lkpd && (
              <>
                <button
                  type="button"
                  onClick={() => handleExportPdf('lkpd')}
                  disabled={exporting !== null}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>LKPD PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportDocx('lkpd')}
                  disabled={exporting !== null}
                  className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>LKPD DOCX</span>
                </button>
              </>
            )}
            {modul && lkpd && (
              <button
                type="button"
                onClick={() => handleExportDocx('both')}
                disabled={exporting !== null}
                className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Paket Modul + LKPD DOCX</span>
              </button>
            )}
          </div>
        </div>

        {templateSavedMsg && (
          <div className="text-xs text-emerald-700 font-semibold">{templateSavedMsg}</div>
        )}
      </div>

      {/* Document Switcher when both exist */}
      {modul && lkpd && (
        <div className="no-print flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('modul')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'modul' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Editor Modul Ajar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('lkpd')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'lkpd' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Editor LKPD
          </button>
        </div>
      )}

      {/* Paper Canvas */}
      <div
        className={`print-only-sheet bg-white border border-slate-200 rounded-xl mx-auto shadow-sm transition-all ${paperWidthClass}`}
        style={{ padding: `${Math.max(16, paper.marginMm || 20)}px` }}
      >
        {/* Optional School Kop Header */}
        <div className="flex items-center gap-4 border-b-2 border-slate-900 pb-4 mb-6">
          {paper.schoolLogoUrl && (
            <img
              src={paper.schoolLogoUrl}
              alt="Logo Sekolah"
              referrerPolicy="no-referrer"
              className="w-16 h-16 object-contain shrink-0"
            />
          )}
          <div className="flex-1 text-center space-y-1">
            <input
              type="text"
              value={paper.headerSchoolName || modul?.identitasModul.instansi || 'SATUAN PENDIDIKAN INDONESIA'}
              onChange={(e) => updatePaper({ headerSchoolName: e.target.value })}
              className="w-full text-center font-bold text-base uppercase tracking-wide text-slate-900 focus:outline-none focus:bg-blue-50/40 rounded"
            />
            <p className="text-xs text-slate-600">
              {docRecord.mataPelajaran} · {docRecord.jenjang} Fase {docRecord.fase} ({docRecord.kelas}) · Tahun Ajaran {docRecord.tahunAjaran}
            </p>
          </div>
        </div>

        {/* MODUL AJAR PAPER VIEW */}
        {activeTab === 'modul' && modul && (
          <div className="space-y-6 text-sm text-slate-800 leading-relaxed">
            <div className="text-center space-y-1">
              <h2 className="text-xl font-bold text-blue-900">MODUL AJAR PEMBELAJARAN MENDALAM</h2>
              <p className="text-xs text-slate-500">Klik teks atau tabel mana saja untuk menyunting langsung</p>
            </div>

            {/* 1. Identitas Modul */}
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">1. Identitas Modul</h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <tbody>
                    {[
                      ['Penyusun', 'penyusun'],
                      ['Instansi / Sekolah', 'instansi'],
                      ['Tahun Penyusunan', 'tahunPenyusunan'],
                      ['Mata Pelajaran', 'mataPelajaran'],
                      ['Topik / Materi', 'topik'],
                      ['Alokasi Waktu', 'alokasiWaktu'],
                    ].map(([label, key]) => (
                      <tr key={key}>
                        <td className="border border-slate-300 bg-slate-50 font-semibold px-3 py-2 w-48">{label}</td>
                        <td className="border border-slate-300 px-3 py-1.5">
                          <input
                            type="text"
                            value={String((modul.identitasModul as any)[key] || '')}
                            onChange={(e) =>
                              updateModul({
                                identitasModul: { ...modul.identitasModul, [key]: e.target.value },
                              })
                            }
                            className="w-full bg-transparent focus:outline-none focus:bg-blue-50/40 px-1 py-0.5 rounded"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 2 & 3. Kesiapan & Karakteristik */}
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">2. Identifikasi Kesiapan Peserta Didik</h3>
              <textarea
                rows={3}
                value={modul.identifikasiKesiapanPesertaDidik}
                onChange={(e) => updateModul({ identifikasiKesiapanPesertaDidik: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">3. Karakteristik Materi</h3>
              <textarea
                rows={3}
                value={modul.karakteristikMateri}
                onChange={(e) => updateModul({ karakteristikMateri: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </section>

            {/* 4. Dimensi Profil Lulusan */}
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">4. Dimensi Profil Lulusan</h3>
              <input
                type="text"
                value={(modul.dimensiProfilLulusan || []).join(', ')}
                onChange={(e) =>
                  updateModul({
                    dimensiProfilLulusan: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </section>

            {/* 5, 6, 7. CP, TP, ATP */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">5. Capaian Pembelajaran (CP)</h3>
              <textarea
                rows={3}
                value={modul.capaianPembelajaran}
                onChange={(e) => updateModul({ capaianPembelajaran: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
              <p className="text-xs text-slate-500">Sumber CP: {modul.sumberCp}</p>

              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide pt-2">6. Tujuan Pembelajaran (TP)</h3>
              <div className="space-y-1.5">
                {(modul.tujuanPembelajaran || []).map((tp, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="font-mono-tabular text-xs font-semibold pt-2">{idx + 1}.</span>
                    <input
                      type="text"
                      value={tp}
                      onChange={(e) => {
                        const next = [...modul.tujuanPembelajaran];
                        next[idx] = e.target.value;
                        updateModul({ tujuanPembelajaran: next });
                      }}
                      className="flex-1 border border-slate-200 rounded px-2.5 py-1.5 text-sm"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* 8, 9, 10. Pemahaman Bermakna, Pemantik, Materi */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">8. Pemahaman Bermakna</h3>
              <textarea
                rows={2}
                value={modul.pemahamanBermakna}
                onChange={(e) => updateModul({ pemahamanBermakna: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm"
              />

              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">9. Pertanyaan Pemantik</h3>
              <textarea
                rows={3}
                value={(modul.pertanyaanPemantik || []).join('\n')}
                onChange={(e) =>
                  updateModul({ pertanyaanPemantik: e.target.value.split('\n').filter(Boolean) })
                }
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm"
              />

              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">10. Materi Pembelajaran</h3>
              <textarea
                rows={5}
                value={modul.materiPembelajaran}
                onChange={(e) => updateModul({ materiPembelajaran: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm"
              />
            </section>

            {renderEmbeddedMediaList('modul', modul.mediaTersemat)}

            {/* 11. Pembelajaran Mendalam */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">
                11. Implementasi Pembelajaran Mendalam (Deep Learning)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[
                  ['Prinsip Berkesadaran (Mindful)', 'prinsipBerkesadaran'],
                  ['Prinsip Bermakna (Meaningful)', 'prinsipBermakna'],
                  ['Prinsip Menggembirakan (Joyful)', 'prinsipMenggembirakan'],
                  ['Praktik Pedagogis', 'praktikPedagogis'],
                  ['Kemitraan Pembelajaran', 'kemitraanPembelajaran'],
                  ['Lingkungan Pembelajaran', 'lingkunganPembelajaran'],
                  ['Pemanfaatan Digital', 'pemanfaatanDigital'],
                ].map(([label, key]) => (
                  <div key={key} className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">{label}</label>
                    <textarea
                      rows={2}
                      value={(modul.pembelajaranMendalam as any)[key] || ''}
                      onChange={(e) =>
                        updateModul({
                          pembelajaranMendalam: {
                            ...modul.pembelajaranMendalam,
                            [key]: e.target.value,
                          },
                        })
                      }
                      className="w-full border border-slate-200 rounded-lg p-2 text-xs"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* 15. Langkah Pembelajaran */}
            <section className="space-y-4">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">15. Langkah-langkah Pembelajaran</h3>
              {(modul.langkahPembelajaran || []).map((step, sIdx) => (
                <div key={sIdx} className="border border-slate-200 rounded-lg p-4 space-y-3 print-break-avoid">
                  <div className="font-bold text-slate-900 text-sm">
                    Pertemuan Ke-{step.pertemuanKe}: {step.fokusTopik}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 text-xs">
                    {[
                      ['Pendahuluan — Salam & Pembukaan', 'pendahuluan', 'salamPembukaan'],
                      ['Pendahuluan — Apersepsi', 'pendahuluan', 'apersepsi'],
                      ['Pendahuluan — Motivasi', 'pendahuluan', 'motivasi'],
                      ['Pendahuluan — Penyampaian Tujuan', 'pendahuluan', 'penyampaianTujuan'],
                      ['Inti — Pengalaman Memahami', 'inti', 'memahami'],
                      ['Inti — Pengalaman Mengaplikasi', 'inti', 'mengaplikasi'],
                      ['Inti — Pengalaman Merefleksi', 'inti', 'merefleksi'],
                      ['Inti — Aktivitas Peserta Didik', 'inti', 'aktivitasPesertaDidik'],
                      ['Inti — Aktivitas Guru', 'inti', 'aktivitasGuru'],
                      ['Inti — Penggunaan Media & Digital', 'inti', 'integrasiDigital'],
                      ['Penutup — Kesimpulan', 'penutup', 'kesimpulan'],
                      ['Penutup — Refleksi & Umpan Balik', 'penutup', 'refleksi'],
                      ['Penutup — Tindak Lanjut', 'penutup', 'tindakLanjut'],
                    ].map(([label, group, field]) => (
                      <div key={`${group}-${field}`} className="space-y-1">
                        <label className="font-semibold text-slate-600">{label}</label>
                        <textarea
                          rows={2}
                          value={(step as any)[group][field] || ''}
                          onChange={(e) => {
                            const nextSteps = [...modul.langkahPembelajaran];
                            nextSteps[sIdx] = {
                              ...step,
                              [group]: { ...(step as any)[group], [field]: e.target.value },
                            };
                            updateModul({ langkahPembelajaran: nextSteps });
                          }}
                          className="w-full border border-slate-200 rounded p-2 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </section>

            {/* 16-20. Asesmen, Rubrik, Pengayaan, Remedial, Refleksi, Glosarium, Pustaka */}
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-blue-900 uppercase tracking-wide">16. Asesmen, Pengayaan &amp; Remedial</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {[
                  ['Asesmen Diagnostik', 'asesmenDiagnostik'],
                  ['Asesmen Formatif', 'asesmenFormatif'],
                  ['Asesmen Sumatif', 'asesmenSumatif'],
                ].map(([label, key]) => (
                  <div key={key} className="space-y-1">
                    <label className="font-semibold text-slate-700">{label}</label>
                    <textarea
                      rows={3}
                      value={(modul as any)[key] || ''}
                      onChange={(e) => updateModul({ [key]: e.target.value } as any)}
                      className="w-full border border-slate-200 rounded p-2 text-xs"
                    />
                  </div>
                ))}
              </div>

              {modul.instrumenDanRubrik?.length > 0 && (
                <div className="overflow-x-auto pt-2">
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-blue-50 text-slate-900">
                        <th className="border border-slate-300 p-2 text-left">Aspek Penilaian</th>
                        <th className="border border-slate-300 p-2 text-left">Skor 4</th>
                        <th className="border border-slate-300 p-2 text-left">Skor 3</th>
                        <th className="border border-slate-300 p-2 text-left">Skor 2</th>
                        <th className="border border-slate-300 p-2 text-left">Skor 1</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modul.instrumenDanRubrik.map((r, rIdx) => (
                        <tr key={rIdx}>
                          {(['aspek', 'skor4', 'skor3', 'skor2', 'skor1'] as const).map((col) => (
                            <td key={col} className="border border-slate-300 p-1.5">
                              <textarea
                                rows={2}
                                value={r[col]}
                                onChange={(e) => {
                                  const next = [...modul.instrumenDanRubrik];
                                  next[rIdx] = { ...r, [col]: e.target.value };
                                  updateModul({ instrumenDanRubrik: next });
                                }}
                                className="w-full bg-transparent text-xs focus:outline-none"
                              />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Pengayaan</label>
                  <textarea
                    rows={2}
                    value={modul.pengayaan}
                    onChange={(e) => updateModul({ pengayaan: e.target.value })}
                    className="w-full border border-slate-200 rounded p-2"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Remedial</label>
                  <textarea
                    rows={2}
                    value={modul.remedial}
                    onChange={(e) => updateModul({ remedial: e.target.value })}
                    className="w-full border border-slate-200 rounded p-2"
                  />
                </div>
              </div>
            </section>

            {/* Custom Sections Modul */}
            {(modul.customSections || []).map((sec, idx) => (
              <section key={sec.id} className="border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => {
                      const next = [...(modul.customSections || [])];
                      next[idx] = { ...sec, title: e.target.value };
                      updateModul({ customSections: next });
                    }}
                    className="font-bold text-blue-900 text-sm flex-1 focus:outline-none"
                  />
                  <div className="no-print flex items-center gap-1">
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...(modul.customSections || [])];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          updateModul({ customSections: next });
                        }}
                        className="p-1 text-slate-500 hover:text-slate-900"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {idx < (modul.customSections || []).length - 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...(modul.customSections || [])];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          updateModul({ customSections: next });
                        }}
                        className="p-1 text-slate-500 hover:text-slate-900"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        updateModul({
                          customSections: (modul.customSections || []).filter((_, i) => i !== idx),
                        });
                      }}
                      className="p-1 text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={sec.body}
                  onChange={(e) => {
                    const next = [...(modul.customSections || [])];
                    next[idx] = { ...sec, body: e.target.value };
                    updateModul({ customSections: next });
                  }}
                  className="w-full border border-slate-200 rounded p-2 text-sm"
                />
              </section>
            ))}

            <button
              type="button"
              onClick={() =>
                updateModul({
                  customSections: [
                    ...(modul.customSections || []),
                    { id: `sec_${Date.now()}`, title: 'Bagian Tambahan Guru', body: '' },
                  ],
                })
              }
              className="no-print px-3 py-2 text-xs font-semibold border border-dashed border-slate-300 rounded-lg text-slate-600 hover:text-blue-700 hover:border-blue-400 inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Bagian Modul</span>
            </button>
          </div>
        )}

        {/* LKPD PAPER VIEW */}
        {activeTab === 'lkpd' && lkpd && (
          <div className="space-y-6 text-sm text-slate-800 leading-relaxed">
            <div className="text-center space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Lembar Kerja Peserta Didik (LKPD)
              </p>
              <input
                type="text"
                value={lkpd.judulLkpd}
                onChange={(e) => updateLkpd({ judulLkpd: e.target.value })}
                className="w-full text-center text-xl font-bold text-slate-900 focus:outline-none focus:bg-blue-50/40 rounded"
              />
            </div>

            {/* Kotak Identitas Siswa */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-slate-300 rounded-lg p-4 bg-slate-50/70 text-xs">
              <div>Nama Peserta Didik: __________________________________</div>
              <div>Kelas / No. Absen: ____________________________________</div>
              <div>Kelompok: ___________________________________________</div>
              <div>Tanggal: _____________________________________________</div>
            </div>

            <section className="space-y-2">
              <h3 className="text-sm font-bold text-emerald-800 uppercase">Tujuan Pembelajaran &amp; Petunjuk</h3>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                {(lkpd.tujuanPembelajaran || []).map((tp, i) => (
                  <li key={i}>{tp}</li>
                ))}
              </ul>
              <textarea
                rows={3}
                value={(lkpd.petunjukPengerjaan || []).join('\n')}
                onChange={(e) =>
                  updateLkpd({ petunjukPengerjaan: e.target.value.split('\n').filter(Boolean) })
                }
                className="w-full border border-slate-200 rounded-lg p-2.5 text-xs"
              />
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-bold text-emerald-800 uppercase">Ringkasan Materi</h3>
              <textarea
                rows={4}
                value={lkpd.ringkasanMateri}
                onChange={(e) => updateLkpd({ ringkasanMateri: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2.5 text-sm"
              />
            </section>

            {renderEmbeddedMediaList('lkpd', lkpd.mediaTersemat)}

            <section className="space-y-2">
              <h3 className="text-sm font-bold text-emerald-800 uppercase">Langkah Kegiatan &amp; Tabel Pengamatan</h3>
              <textarea
                rows={4}
                value={(lkpd.langkahKegiatan || []).join('\n')}
                onChange={(e) =>
                  updateLkpd({ langkahKegiatan: e.target.value.split('\n').filter(Boolean) })
                }
                className="w-full border border-slate-200 rounded-lg p-2.5 text-xs"
              />

              {lkpd.tabelKerja?.kolom?.length > 0 && (
                <div className="overflow-x-auto pt-2">
                  <p className="text-xs font-bold text-slate-800 mb-1.5">{lkpd.tabelKerja.judulTabel}</p>
                  <table className="w-full border-collapse border border-slate-300 text-xs">
                    <thead>
                      <tr className="bg-emerald-50">
                        {lkpd.tabelKerja.kolom.map((col, cIdx) => (
                          <th key={cIdx} className="border border-slate-300 p-2 text-left">
                            <input
                              type="text"
                              value={col}
                              onChange={(e) => {
                                const nextCols = [...lkpd.tabelKerja.kolom];
                                nextCols[cIdx] = e.target.value;
                                updateLkpd({
                                  tabelKerja: { ...lkpd.tabelKerja, kolom: nextCols },
                                });
                              }}
                              className="w-full bg-transparent font-bold focus:outline-none"
                            />
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: Math.max(2, lkpd.tabelKerja.jumlahBarisKosong || 4) }).map((_, rIdx) => (
                        <tr key={rIdx}>
                          {lkpd.tabelKerja.kolom.map((_, cIdx) => (
                            <td key={cIdx} className="border border-slate-300 p-3 text-slate-400">
                              {cIdx === 0 ? rIdx + 1 : ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Soal Latihan & HOTS */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-emerald-800 uppercase">Soal Latihan &amp; Soal HOTS</h3>
                <button
                  type="button"
                  onClick={() =>
                    updateLkpd({
                      soalLatihan: [
                        ...(lkpd.soalLatihan || []),
                        {
                          nomor: (lkpd.soalLatihan?.length || 0) + 1,
                          jenis: 'Soal HOTS',
                          pertanyaan: 'Tuliskan pertanyaan HOTS baru di sini...',
                          ruangJawabanBaris: 3,
                        },
                      ],
                    })
                  }
                  className="no-print text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Soal</span>
                </button>
              </div>
              <div className="space-y-4">
                {(lkpd.soalLatihan || []).map((soal: LkpdSoalItem, idx: number) => (
                  <div key={idx} className="border border-slate-200 rounded-lg p-3.5 space-y-2 print-break-avoid">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-900">
                        Soal {soal.nomor} — {soal.jenis}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateLkpd({
                            soalLatihan: lkpd.soalLatihan.filter((_, i) => i !== idx),
                          })
                        }
                        className="no-print text-red-500 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      rows={2}
                      value={soal.pertanyaan}
                      onChange={(e) => {
                        const next = [...lkpd.soalLatihan];
                        next[idx] = { ...soal, pertanyaan: e.target.value };
                        updateLkpd({ soalLatihan: next });
                      }}
                      className="w-full border border-slate-200 rounded p-2 text-xs"
                    />
                    {soal.opsi && soal.opsi.length > 0 && (
                      <div className="pl-3 space-y-1 text-xs text-slate-700">
                        {soal.opsi.map((op, oIdx) => (
                          <div key={oIdx}>{op}</div>
                        ))}
                      </div>
                    )}
                    <div className="pt-2 space-y-3">
                      {Array.from({ length: Math.max(1, soal.ruangJawabanBaris || 2) }).map((_, lIdx) => (
                        <div key={lIdx} className="border-b border-dotted border-slate-400 h-4" />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Kesimpulan & Refleksi */}
            <section className="space-y-2">
              <h3 className="text-sm font-bold text-emerald-800 uppercase">Kesimpulan &amp; Refleksi Peserta Didik</h3>
              <textarea
                rows={2}
                value={lkpd.kesimpulan}
                onChange={(e) => updateLkpd({ kesimpulan: e.target.value })}
                className="w-full border border-slate-200 rounded-lg p-2 text-xs"
              />
              <div className="border border-dashed border-slate-300 rounded-lg h-16" />
            </section>
          </div>
        )}
      </div>

      {/* Modal Riwayat Revisi */}
      {revisionsOpen && (
        <div className="no-print fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Riwayat Perubahan Dokumen</h3>
              <button
                type="button"
                onClick={() => setRevisionsOpen(false)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                Tutup
              </button>
            </div>
            {revisions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">Belum ada catatan revisi tambahan.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {revisions.map((rev, i) => (
                  <div key={i} className="py-2.5 text-xs space-y-0.5">
                    <div className="font-semibold text-slate-900 tabular-nums">
                      Versi v{rev.version} — {rev.summary}
                    </div>
                    <div className="text-slate-500">{rev.snapshotTitle}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
