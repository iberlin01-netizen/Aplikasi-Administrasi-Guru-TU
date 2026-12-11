import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  BookmarkCheck,
  ExternalLink,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import { JENJANG_OPTIONS } from '../data/officialCpBank';
import { apiFetch } from '../lib/apiClient';
import { makeSafeId } from '../lib/firestoreService';
import { Jenjang, LearningDocumentRecord, MateriSearchResult } from '../types/curriculum';

interface MateriSearchViewProps {
  uid: string;
  defaultJenjang: Jenjang;
  initialResult?: MateriSearchResult | null;
  onSaveMateriDocument: (doc: LearningDocumentRecord, summary: string) => Promise<void>;
  onLogActivity: (action: string, category: string, details: string) => void;
}

export const MateriSearchView: React.FC<MateriSearchViewProps> = ({
  uid,
  defaultJenjang,
  initialResult,
  onSaveMateriDocument,
  onLogActivity,
}) => {
  const [topik, setTopik] = useState(initialResult?.topik || '');
  const [jenjang, setJenjang] = useState<Jenjang>(defaultJenjang);
  const [mataPelajaran, setMataPelajaran] = useState(initialResult?.mataPelajaran || 'Ilmu Pengetahuan Alam (IPA)');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MateriSearchResult | null>(initialResult || null);
  const [savedNotice, setSavedNotice] = useState(false);

  React.useEffect(() => {
    if (initialResult) {
      setResult(initialResult);
      setTopik(initialResult.topik || '');
      if (initialResult.mataPelajaran) setMataPelajaran(initialResult.mataPelajaran);
    }
  }, [initialResult]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topik.trim()) return;
    setLoading(true);
    setError(null);
    setSavedNotice(false);

    try {
      const data = await apiFetch<MateriSearchResult>('/api/ai/search-materi', {
        method: 'POST',
        body: JSON.stringify({
          topik: topik.trim(),
          jenjang,
          mataPelajaran,
        }),
      });
      setResult(data);
      onLogActivity('Pencarian Materi AI', 'materi', `Topik: ${topik.trim()} (${jenjang})`);
    } catch (err: any) {
      setError(err?.message || 'Gagal mencari materi pembelajaran.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToDocuments = async () => {
    if (!result) return;
    const newDoc: LearningDocumentRecord = {
      id: makeSafeId('mat'),
      ownerId: uid,
      type: 'materi',
      title: `Materi Ajar ${result.mataPelajaran} (${result.jenjang}) — ${result.topik}`,
      jenjang,
      fase: jenjang === 'SD' ? 'B' : jenjang === 'SMP' ? 'D' : jenjang === 'PAUD' ? 'Fondasi' : 'E',
      kelas: jenjang === 'SD' ? 'Kelas 4' : jenjang === 'SMP' ? 'Kelas 7' : 'Kelas 10',
      semester: 'Ganjil',
      tahunAjaran: '2025/2026',
      mataPelajaran: result.mataPelajaran || mataPelajaran,
      topik: result.topik,
      status: 'final',
      isTemplate: false,
      isShared: false,
      version: 1,
      paperConfig: {
        size: 'A4',
        orientation: 'portrait',
        marginMm: 20,
        showPageNumbers: true,
      },
      content: {
        input: {
          jenjang,
          fase: jenjang === 'SD' ? 'B' : jenjang === 'SMP' ? 'D' : jenjang === 'PAUD' ? 'Fondasi' : 'E',
          kelas: '-',
          semester: 'Ganjil',
          tahunAjaran: '2025/2026',
          mataPelajaran: result.mataPelajaran || mataPelajaran,
          topik: result.topik,
          alokasiWaktu: '2 x 40 menit',
          jumlahPertemuan: 1,
          modelPembelajaran: 'Discovery Learning',
          pendekatanPembelajaran: 'Pembelajaran Mendalam',
          karakteristikPesertaDidik: '-',
          saranaPrasarana: '-',
          jumlahPesertaDidik: 30,
          kondisiLingkunganSekolah: '-',
          cpMode: 'manual',
          cpTeks: result.kaitanCpTp || '-',
          cpSumber: result.sumberTerverifikasi?.[0]?.title || 'Penelusuran Materi AI',
          cpTahun: '2025',
          cpStatusVerifikasi: 'referensi_ai',
          tujuanPembelajaran: [],
        },
        materiResult: result,
      },
    };
    await onSaveMateriDocument(newDoc, 'Simpan hasil pencarian materi AI');
    setSavedNotice(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Pencari Materi Pembelajaran</h1>
        <p className="text-sm text-slate-600 mt-1">
          Telusuri penjelasan materi sesuai jenjang, bahan bacaan siswa, contoh nyata, slide presentasi, dan tautan sumber resmi pendidikan Indonesia.
        </p>
      </div>

      <form onSubmit={handleSearch} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-slate-700">Topik atau Pertanyaan Materi *</label>
            <input
              type="text"
              required
              value={topik}
              onChange={(e) => setTopik(e.target.value)}
              placeholder="Contoh: Fotosintesis tumbuhan hijau dan peran klorofil"
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Jenjang</label>
            <select
              value={jenjang}
              onChange={(e) => setJenjang(e.target.value as Jenjang)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white"
            >
              {JENJANG_OPTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Mata Pelajaran</label>
            <input
              type="text"
              value={mataPelajaran}
              onChange={(e) => setMataPelajaran(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>{loading ? 'Menelusuri Sumber Resmi & Menyusun Materi...' : 'Cari Materi Sekarang'}</span>
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{result.topik}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {result.jenjang} · {result.mataPelajaran} · Diakses {result.tanggalAkses}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveToDocuments}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap self-start"
              >
                <BookmarkCheck className="w-4 h-4" />
                <span>{savedNotice ? 'Tersimpan di Dokumen Saya' : 'Simpan ke Dokumen Saya'}</span>
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-blue-900">Penjelasan Materi Sesuai Jenjang</h3>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{result.penjelasanMateri}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-blue-900">Rangkuman Poin Inti</h3>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {(result.rangkuman || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-blue-900">Contoh dalam Kehidupan Sehari-hari</h3>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {(result.contohKehidupanSehariHari || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="text-sm font-bold text-emerald-800">Bahan Bacaan Peserta Didik (Siap Bagikan)</h3>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {result.bahanBacaanSiswa}
              </div>
            </div>

            {result.outlinePresentasi?.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <h3 className="text-sm font-bold text-blue-900">Kerangka Materi Presentasi (Slide Mengajar)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {result.outlinePresentasi.map((sl) => (
                    <div key={sl.slide} className="border border-slate-200 rounded-lg p-3.5 space-y-1.5">
                      <p className="text-xs font-bold text-blue-700">
                        Slide {sl.slide}: {sl.judul}
                      </p>
                      <ul className="list-disc pl-4 text-xs text-slate-600 space-y-0.5">
                        {(sl.poin || []).map((p, idx) => (
                          <li key={idx}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-blue-700" />
                <span>Sumber Referensi Terverifikasi &amp; Catatan Validasi</span>
              </h3>
              <p className="text-xs text-slate-600 flex items-start gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span>{result.catatanVerifikasi}</span>
              </p>
              {result.sumberTerverifikasi?.length > 0 ? (
                <div className="space-y-1.5 pt-1">
                  {result.sumberTerverifikasi.map((src, i) => (
                    <a
                      key={i}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 rounded-lg hover:bg-blue-50/50 text-xs transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-blue-800 truncate">{src.title}</p>
                        <p className="text-slate-500 truncate">{src.url}</p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Tidak ada tautan eksternal langsung yang dikembalikan; materi disintesis oleh AI berdasarkan pengetahuan kurikulum.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
