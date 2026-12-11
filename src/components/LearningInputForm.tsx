import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  FileUp,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  FASE_BY_JENJANG,
  JENJANG_OPTIONS,
  MAPEL_BY_JENJANG,
  MODEL_PEMBELAJARAN_OPTIONS,
  OFFICIAL_CP_BANK,
  PENDEKATAN_OPTIONS,
} from '../data/officialCpBank';
import { apiFetch } from '../lib/apiClient';
import { AiProvider, CpEntryRecord, Fase, Jenjang, LearningInput } from '../types/curriculum';

interface LearningInputFormProps {
  value: LearningInput;
  onChange: (next: LearningInput) => void;
  userCpEntries: CpEntryRecord[];
  aiProvider: AiProvider;
}

export const LearningInputForm: React.FC<LearningInputFormProps> = ({
  value,
  onChange,
  userCpEntries,
  aiProvider,
}) => {
  const [analyzingCp, setAnalyzingCp] = useState(false);
  const [searchingCp, setSearchingCp] = useState(false);
  const [uploadingCp, setUploadingCp] = useState(false);
  const [cpFeedback, setCpFeedback] = useState<string | null>(null);
  const [cpError, setCpError] = useState<string | null>(null);
  const [analisisInfo, setAnalisisInfo] = useState<{ kompetensi?: string; materi?: string; atp?: string[] } | null>(
    null
  );
  const [newTpDraft, setNewTpDraft] = useState('');

  const availableFases = FASE_BY_JENJANG[value.jenjang] || FASE_BY_JENJANG.SMP;
  const activeFaseObj = availableFases.find((f) => f.fase === value.fase) || availableFases[0];
  const availableMapels = MAPEL_BY_JENJANG[value.jenjang] || MAPEL_BY_JENJANG.SMP;

  const allCpOptions = [...OFFICIAL_CP_BANK, ...userCpEntries].filter(
    (c) => c.jenjang === value.jenjang || c.fase === value.fase
  );

  const handleJenjangChange = (newJenjang: Jenjang) => {
    const firstFase = FASE_BY_JENJANG[newJenjang][0];
    const firstMapel = MAPEL_BY_JENJANG[newJenjang][0];
    onChange({
      ...value,
      jenjang: newJenjang,
      fase: firstFase.fase,
      kelas: firstFase.kelas[0],
      mataPelajaran: firstMapel,
    });
  };

  const handleFaseChange = (newFase: Fase) => {
    const found = availableFases.find((f) => f.fase === newFase);
    onChange({
      ...value,
      fase: newFase,
      kelas: found?.kelas[0] || value.kelas,
    });
  };

  const handleSelectBankCp = (cpId: string) => {
    const found = [...OFFICIAL_CP_BANK, ...userCpEntries].find((c) => c.id === cpId);
    if (!found) return;
    onChange({
      ...value,
      cpMode: 'bank',
      cpTeks: found.bunyiCp,
      cpSumber: found.sumberDokumen,
      cpTahun: found.tahun,
      cpStatusVerifikasi: found.statusVerifikasi,
      tujuanPembelajaran: found.tujuanPembelajaran?.length ? found.tujuanPembelajaran : value.tujuanPembelajaran,
    });
    setCpFeedback(`CP dari "${found.sumberDokumen}" berhasil dimuat.`);
    setCpError(null);
  };

  const handleSearchCpWithAi = async () => {
    setSearchingCp(true);
    setCpError(null);
    setCpFeedback(null);
    try {
      const res = await apiFetch<{
        bunyiCp: string;
        sumberDokumen: string;
        tahun: string;
        statusVerifikasi: 'terverifikasi' | 'referensi_ai';
        catatanVerifikasi: string;
      }>('/api/ai/analyze-cp', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'search_cp',
          jenjang: value.jenjang,
          fase: value.fase,
          kelas: value.kelas,
          mataPelajaran: value.mataPelajaran,
          topik: value.topik,
        }),
      });
      onChange({
        ...value,
        cpMode: 'ai_search',
        cpTeks: res.bunyiCp,
        cpSumber: res.sumberDokumen,
        cpTahun: res.tahun,
        cpStatusVerifikasi: res.statusVerifikasi,
      });
      setCpFeedback(res.catatanVerifikasi || 'Referensi CP berhasil ditemukan dari penelusuran.');
    } catch (err: any) {
      setCpError(err?.message || 'Gagal menelusuri CP.');
    } finally {
      setSearchingCp(false);
    }
  };

  const handleUploadCpFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCp(true);
    setCpError(null);
    setCpFeedback(null);

    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
        reader.readAsDataURL(file);
      });

      const res = await apiFetch<{ extractedText: string; fileName: string }>('/api/ai/parse-cp-file', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data: base64,
          jenjang: value.jenjang,
          fase: value.fase,
          mataPelajaran: value.mataPelajaran,
        }),
      });

      onChange({
        ...value,
        cpMode: 'upload',
        cpTeks: res.extractedText,
        cpSumber: `Dokumen Unggahan Guru: ${res.fileName}`,
        cpTahun: new Date().getFullYear().toString(),
        cpStatusVerifikasi: 'unggah_guru',
      });
      setCpFeedback(`Dokumen "${res.fileName}" berhasil diekstrak menjadi referensi CP.`);
    } catch (err: any) {
      setCpError(err?.message || 'Gagal membaca dokumen CP yang diunggah.');
    } finally {
      setUploadingCp(false);
      e.target.value = '';
    }
  };

  const handleAnalyzeCpToTp = async () => {
    if (!value.cpTeks.trim()) {
      setCpError('Isi atau pilih bunyi Capaian Pembelajaran (CP) terlebih dahulu.');
      return;
    }
    setAnalyzingCp(true);
    setCpError(null);
    try {
      const res = await apiFetch<{
        analisisKompetensi: string;
        analisisLingkupMateri: string;
        tujuanPembelajaran: string[];
        alurTujuanPembelajaran: string[];
      }>('/api/ai/analyze-cp', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'analyze_tp',
          jenjang: value.jenjang,
          fase: value.fase,
          kelas: value.kelas,
          mataPelajaran: value.mataPelajaran,
          topik: value.topik,
          cpTeks: value.cpTeks,
          provider: aiProvider,
        }),
      });
      setAnalisisInfo({
        kompetensi: res.analisisKompetensi,
        materi: res.analisisLingkupMateri,
        atp: res.alurTujuanPembelajaran,
      });
      onChange({
        ...value,
        tujuanPembelajaran: res.tujuanPembelajaran || [],
      });
      setCpFeedback('AI berhasil menganalisis CP dan menyusun Tujuan Pembelajaran & ATP.');
    } catch (err: any) {
      setCpError(err?.message || 'Gagal menganalisis CP menjadi TP.');
    } finally {
      setAnalyzingCp(false);
    }
  };

  const handleAddTp = () => {
    if (!newTpDraft.trim()) return;
    onChange({
      ...value,
      tujuanPembelajaran: [...value.tujuanPembelajaran, newTpDraft.trim()],
    });
    setNewTpDraft('');
  };

  const handleUpdateTp = (idx: number, text: string) => {
    const next = [...value.tujuanPembelajaran];
    next[idx] = text;
    onChange({ ...value, tujuanPembelajaran: next });
  };

  const handleRemoveTp = (idx: number) => {
    onChange({
      ...value,
      tujuanPembelajaran: value.tujuanPembelajaran.filter((_, i) => i !== idx),
    });
  };

  return (
    <div className="space-y-8">
      {/* Bagian 1: Identitas & Parameter Pembelajaran */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <h3 className="text-base font-bold text-slate-900">1. Data Identitas &amp; Konteks Pembelajaran</h3>
          <p className="text-xs text-slate-500 mt-1">
            Lengkapi seluruh data berikut agar AI menyesuaikan kedalaman materi, strategi Pembelajaran Mendalam, dan bahasa sesuai karakteristik siswa.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">1. Jenjang Pendidikan *</label>
            <select
              value={value.jenjang}
              onChange={(e) => handleJenjangChange(e.target.value as Jenjang)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {JENJANG_OPTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">2. Fase Kurikulum *</label>
            <select
              value={value.fase}
              onChange={(e) => handleFaseChange(e.target.value as Fase)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {availableFases.map((f) => (
                <option key={f.fase} value={f.fase}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">3. Kelas *</label>
            <select
              value={value.kelas}
              onChange={(e) => onChange({ ...value, kelas: e.target.value })}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {activeFaseObj.kelas.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">4. Semester</label>
            <select
              value={value.semester}
              onChange={(e) => onChange({ ...value, semester: e.target.value })}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              <option value="Ganjil">Ganjil (Semester 1)</option>
              <option value="Genap">Genap (Semester 2)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">5. Tahun Ajaran</label>
            <input
              type="text"
              value={value.tahunAjaran}
              onChange={(e) => onChange({ ...value, tahunAjaran: e.target.value })}
              placeholder="2025/2026"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">6. Mata Pelajaran *</label>
            <input
              list="mapel-suggestions"
              value={value.mataPelajaran}
              onChange={(e) => onChange({ ...value, mataPelajaran: e.target.value })}
              placeholder="Pilih atau ketik nama mata pelajaran..."
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
            <datalist id="mapel-suggestions">
              {availableMapels.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">8. Alokasi Waktu</label>
            <input
              type="text"
              value={value.alokasiWaktu}
              onChange={(e) => onChange({ ...value, alokasiWaktu: e.target.value })}
              placeholder="2 x 40 menit"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">7. Materi atau Topik Pembelajaran *</label>
            <input
              type="text"
              value={value.topik}
              onChange={(e) => onChange({ ...value, topik: e.target.value })}
              placeholder="Contoh: Interaksi Makhluk Hidup dan Perubahan Lingkungan"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">9. Jumlah Pertemuan</label>
            <input
              type="number"
              min={1}
              max={12}
              value={value.jumlahPertemuan}
              onChange={(e) => onChange({ ...value, jumlahPertemuan: Math.max(1, Number(e.target.value) || 1) })}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm tabular-nums focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">14. Jumlah Peserta Didik</label>
            <input
              type="number"
              min={1}
              max={100}
              value={value.jumlahPesertaDidik}
              onChange={(e) => onChange({ ...value, jumlahPesertaDidik: Math.max(1, Number(e.target.value) || 30) })}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm tabular-nums focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">10. Model Pembelajaran</label>
            <select
              value={value.modelPembelajaran}
              onChange={(e) => onChange({ ...value, modelPembelajaran: e.target.value })}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {MODEL_PEMBELAJARAN_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">11. Pendekatan Pembelajaran</label>
            <select
              value={value.pendekatanPembelajaran}
              onChange={(e) => onChange({ ...value, pendekatanPembelajaran: e.target.value })}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              {PENDEKATAN_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">12. Karakteristik Peserta Didik</label>
            <textarea
              rows={2}
              value={value.karakteristikPesertaDidik}
              onChange={(e) => onChange({ ...value, karakteristikPesertaDidik: e.target.value })}
              placeholder="Contoh: Kemampuan awal beragam, dominan visual-kinestetik, antusias diskusi kelompok."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">13. Sarana dan Prasarana</label>
            <textarea
              rows={2}
              value={value.saranaPrasarana}
              onChange={(e) => onChange({ ...value, saranaPrasarana: e.target.value })}
              placeholder="Contoh: LCD Proyektor, papan tulis, alat peraga sederhana, gawai siswa / lab IPA."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-4">
            <label className="block text-xs font-semibold text-slate-700">15. Kondisi Lingkungan Sekolah</label>
            <input
              type="text"
              value={value.kondisiLingkunganSekolah}
              onChange={(e) => onChange({ ...value, kondisiLingkunganSekolah: e.target.value })}
              placeholder="Contoh: Sekolah berada di wilayah perdesaan pertanian dengan akses internet terbatas / perkotaan dengan Wi-Fi kelas."
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Bagian 2: Sistem CP & TP Cerdas */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">2. Analisis Capaian Pembelajaran (CP) &amp; Tujuan Pembelajaran (TP)</h3>
            <p className="text-xs text-slate-500 mt-1">
              Pilih sumber CP resmi, unggah dokumen CP sekolah, ketik manual, atau cari referensi CP dengan AI.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer transition-colors whitespace-nowrap">
              {uploadingCp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              <span>Upload CP (PDF/DOCX/TXT)</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleUploadCpFile}
                className="hidden"
                disabled={uploadingCp}
              />
            </label>
            <button
              type="button"
              onClick={handleSearchCpWithAi}
              disabled={searchingCp}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {searchingCp ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>Cari CP dengan AI</span>
            </button>
          </div>
        </div>

        {/* Pilih dari Bank CP */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-end">
          <div className="lg:col-span-2 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Database className="w-3.5 h-3.5 text-blue-700" />
              <span>Pilih CP dari Bank Data Resmi &amp; Pribadi ({value.jenjang})</span>
            </label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) handleSelectBankCp(e.target.value);
              }}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
            >
              <option value="">-- Pilih CP tersimpan sesuai jenjang/fase --</option>
              {allCpOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  [{c.statusVerifikasi === 'terverifikasi' ? 'Resmi BSKAP' : 'Unggahan Guru'}] {c.mataPelajaran} ({c.fase}) — {c.elemen}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleAnalyzeCpToTp}
            disabled={analyzingCp || !value.cpTeks.trim()}
            className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {analyzingCp ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>Analisis CP &amp; Susun TP</span>
          </button>
        </div>

        {cpError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cpError}</span>
          </div>
        )}
        {cpFeedback && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{cpFeedback}</span>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">Bunyi Capaian Pembelajaran (CP)</span>
            <div className="flex items-center gap-2">
              <span>Sumber: {value.cpSumber || 'Input Manual'}</span>
              <span aria-hidden="true">·</span>
              <span>Tahun: {value.cpTahun || '2024'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-blue-700">
                {value.cpStatusVerifikasi === 'terverifikasi'
                  ? 'Terverifikasi Resmi'
                  : value.cpStatusVerifikasi === 'unggah_guru'
                  ? 'Dokumen Unggahan Guru'
                  : 'Referensi Bantuan AI'}
              </span>
            </div>
          </div>
          <textarea
            rows={4}
            value={value.cpTeks}
            onChange={(e) =>
              onChange({
                ...value,
                cpTeks: e.target.value,
                cpMode: 'manual',
                cpSumber: value.cpSumber || 'Input Manual Guru',
              })
            }
            placeholder="Tempelkan atau ketik Capaian Pembelajaran resmi di sini, atau pilih dari Bank CP / unggah dokumen..."
            className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm leading-relaxed focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
        </div>

        {analisisInfo && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs text-slate-700">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-blue-700" />
              <span>Hasil Analisis Kompetensi &amp; Lingkup Materi</span>
            </div>
            <p>
              <strong>Kompetensi:</strong> {analisisInfo.kompetensi}
            </p>
            <p>
              <strong>Lingkup Materi:</strong> {analisisInfo.materi}
            </p>
          </div>
        )}

        {/* Daftar Tujuan Pembelajaran (Editable) */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              Tujuan Pembelajaran (TP) &amp; Alur Terurut ({value.tujuanPembelajaran.length})
            </label>
          </div>

          <div className="space-y-2">
            {value.tujuanPembelajaran.map((tp, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <span className="text-xs font-mono-tabular font-semibold text-slate-500 pt-2.5 w-6 shrink-0">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  value={tp}
                  onChange={(e) => handleUpdateTp(idx, e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveTp(idx)}
                  title="Hapus TP"
                  className="p-2 text-slate-400 hover:text-red-600 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newTpDraft}
              onChange={(e) => setNewTpDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddTp();
                }
              }}
              placeholder="Tambah Tujuan Pembelajaran secara manual..."
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddTp}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah TP</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
