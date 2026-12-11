import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { OFFICIAL_CP_BANK } from '../data/officialCpBank';
import { apiFetch } from '../lib/apiClient';
import { makeSafeId } from '../lib/firestoreService';
import {
  AiProvider,
  CpEntryRecord,
  LearningDocumentRecord,
  LearningInput,
  LkpdContent,
  ModulAjarContent,
  TeacherProfile,
} from '../types/curriculum';
import { DocumentEditor, SaveStatus } from './DocumentEditor';
import { LearningInputForm } from './LearningInputForm';

interface GeneratorWorkspaceProps {
  mode: 'buat_modul' | 'buat_lkpd' | 'buat_paket';
  profile: TeacherProfile | null;
  uid: string;
  userCpEntries: CpEntryRecord[];
  activeDocument: LearningDocumentRecord | null;
  saveStatus: SaveStatus;
  onSetActiveDocument: (doc: LearningDocumentRecord | null) => void;
  onPersistNewDocument: (doc: LearningDocumentRecord, summary: string) => Promise<void>;
  onUpdateDocument: (doc: LearningDocumentRecord) => void;
  onSaveAsTemplate: (doc: LearningDocumentRecord) => Promise<void>;
  onOpenMediaPicker: (target: 'modul' | 'lkpd') => void;
  onLogActivity: (action: string, category: string, details: string, docId?: string, docTitle?: string) => void;
}

export const GeneratorWorkspace: React.FC<GeneratorWorkspaceProps> = ({
  mode,
  profile,
  uid,
  userCpEntries,
  activeDocument,
  saveStatus,
  onSetActiveDocument,
  onPersistNewDocument,
  onUpdateDocument,
  onSaveAsTemplate,
  onOpenMediaPicker,
  onLogActivity,
}) => {
  const defaultCp = OFFICIAL_CP_BANK[3];
  const [input, setInput] = useState<LearningInput>({
    jenjang: profile?.jenjang || 'SMP',
    fase: profile?.jenjang === 'SD' ? 'B' : profile?.jenjang === 'SMA' || profile?.jenjang === 'SMK' ? 'E' : profile?.jenjang === 'PAUD' ? 'Fondasi' : 'D',
    kelas: profile?.jenjang === 'SD' ? 'Kelas 4' : profile?.jenjang === 'SMA' || profile?.jenjang === 'SMK' ? 'Kelas 10' : profile?.jenjang === 'PAUD' ? 'TK B (5-6 Tahun)' : 'Kelas 7',
    semester: 'Ganjil',
    tahunAjaran: '2025/2026',
    mataPelajaran: 'Ilmu Pengetahuan Alam (IPA)',
    topik: '',
    alokasiWaktu: '2 x 40 menit',
    jumlahPertemuan: 1,
    modelPembelajaran: 'Problem Based Learning (PBL)',
    pendekatanPembelajaran: 'Pembelajaran Mendalam (Deep Learning: Berkesadaran, Bermakna, Menggembirakan)',
    karakteristikPesertaDidik: 'Kemampuan awal beragam, antusias belajar kolaboratif dan eksplorasi kontekstual.',
    saranaPrasarana: 'Proyektor, papan tulis, alat peraga sederhana, dan gawai/internet kelas.',
    jumlahPesertaDidik: 30,
    kondisiLingkunganSekolah: 'Lingkungan sekolah kondusif dengan akses halaman sekolah dan ruang kelas kolaboratif.',
    namaGuru: profile?.namaGuru || 'Guru Mata Pelajaran',
    namaSekolah: profile?.namaSekolah || 'Satuan Pendidikan Indonesia',
    cpMode: 'bank',
    cpTeks: defaultCp.bunyiCp,
    cpSumber: defaultCp.sumberDokumen,
    cpTahun: defaultCp.tahun,
    cpStatusVerifikasi: 'terverifikasi',
    tujuanPembelajaran: defaultCp.tujuanPembelajaran,
  });

  const [lkpdMode, setLkpdMode] = useState('LKPD Terintegrasi Eksplorasi & Soal HOTS');
  const [provider, setProvider] = useState<AiProvider>(profile?.aiProvider || 'gemini');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setError(null);
    if (!input.mataPelajaran.trim() || !input.topik.trim()) {
      setError('Mohon lengkapi Mata Pelajaran dan Materi / Topik Pembelajaran sebelum membuat dokumen.');
      return;
    }
    if (!input.cpTeks.trim()) {
      setError('Capaian Pembelajaran (CP) wajib diisi atau dipilih dari Bank CP.');
      return;
    }

    setGenerating(true);
    try {
      const enrichedInput: LearningInput = {
        ...input,
        namaGuru: profile?.namaGuru || input.namaGuru || 'Guru Mata Pelajaran',
        namaSekolah: profile?.namaSekolah || input.namaSekolah || 'Satuan Pendidikan',
      };

      let modulAjar: ModulAjarContent | undefined;
      let lkpd: LkpdContent | undefined;

      if (mode === 'buat_modul' || mode === 'buat_paket') {
        const res = await apiFetch<{ modul: ModulAjarContent }>('/api/ai/generate-modul', {
          method: 'POST',
          body: JSON.stringify({ input: enrichedInput, provider }),
        });
        modulAjar = res.modul;
      }

      if (mode === 'buat_lkpd' || mode === 'buat_paket') {
        const res = await apiFetch<{ lkpd: LkpdContent }>('/api/ai/generate-lkpd', {
          method: 'POST',
          body: JSON.stringify({
            input: enrichedInput,
            modulAjar,
            lkpdMode,
            provider,
          }),
        });
        lkpd = res.lkpd;
      }

      const docType =
        mode === 'buat_modul' ? 'modul_ajar' : mode === 'buat_lkpd' ? 'lkpd' : 'modul_dan_lkpd';
      const titlePrefix =
        mode === 'buat_modul' ? 'Modul Ajar' : mode === 'buat_lkpd' ? 'LKPD' : 'Modul Ajar & LKPD';
      const newDoc: LearningDocumentRecord = {
        id: makeSafeId('doc'),
        ownerId: uid,
        type: docType,
        title: `${titlePrefix} ${enrichedInput.mataPelajaran} ${enrichedInput.kelas} — ${enrichedInput.topik}`,
        jenjang: enrichedInput.jenjang,
        fase: enrichedInput.fase,
        kelas: enrichedInput.kelas,
        semester: enrichedInput.semester,
        tahunAjaran: enrichedInput.tahunAjaran,
        mataPelajaran: enrichedInput.mataPelajaran,
        topik: enrichedInput.topik,
        status: 'draft',
        isTemplate: false,
        isShared: false,
        version: 1,
        content: {
          input: enrichedInput,
          ...(modulAjar ? { modulAjar } : {}),
          ...(lkpd ? { lkpd } : {}),
        },
        paperConfig: {
          size: 'A4',
          orientation: 'portrait',
          marginMm: 20,
          showPageNumbers: true,
          headerSchoolName: enrichedInput.namaSekolah,
        },
      };

      await onPersistNewDocument(newDoc, `Pembuatan awal dengan ${provider === 'gemini' ? 'Gemini AI' : 'ChatGPT'}`);
      onSetActiveDocument(newDoc);
      onLogActivity(
        `Membuat ${titlePrefix}`,
        docType,
        `Topik: ${enrichedInput.topik} (${enrichedInput.jenjang} ${enrichedInput.kelas})`,
        newDoc.id,
        newDoc.title
      );
    } catch (err: any) {
      setError(err?.message || 'Gagal menghasilkan dokumen pembelajaran dengan AI.');
    } finally {
      setGenerating(false);
    }
  };

  if (activeDocument && (activeDocument.type === 'modul_ajar' || activeDocument.type === 'lkpd' || activeDocument.type === 'modul_dan_lkpd')) {
    return (
      <div className="space-y-4">
        <div className="no-print flex items-center justify-between">
          <button
            type="button"
            onClick={() => onSetActiveDocument(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Formulir Input Baru</span>
          </button>
        </div>

        <DocumentEditor
          docRecord={activeDocument}
          saveStatus={saveStatus}
          uid={uid}
          onChange={onUpdateDocument}
          onSaveAsTemplate={onSaveAsTemplate}
          onRegenerate={handleGenerate}
          onRequestMediaPicker={onOpenMediaPicker}
          regenerating={generating}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {mode === 'buat_modul' && 'Generator Modul Ajar Pembelajaran Mendalam'}
            {mode === 'buat_lkpd' && 'Generator LKPD Otomatis Siap Cetak'}
            {mode === 'buat_paket' && 'Generator Paket Lengkap Modul Ajar + LKPD'}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Isi parameter pembelajaran dan analisis CP/TP, lalu biarkan AI menyusun dokumen lengkap yang siap disunting dan diunduh.
          </p>
        </div>

        {/* AI Provider Switcher */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setProvider('gemini')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              provider === 'gemini' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Gemini AI (Utama)
          </button>
          <button
            type="button"
            onClick={() => setProvider('openai')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              provider === 'openai' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            ChatGPT / OpenAI
          </button>
        </div>
      </div>

      {mode !== 'buat_modul' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <label className="block text-xs font-semibold text-slate-700">Jenis / Fokus LKPD yang Diinginkan</label>
          <select
            value={lkpdMode}
            onChange={(e) => setLkpdMode(e.target.value)}
            className="w-full sm:w-96 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="LKPD Terintegrasi Eksplorasi & Soal HOTS">LKPD Terintegrasi Eksplorasi &amp; Soal HOTS</option>
            <option value="LKPD Individu Mandiri">LKPD Individu Mandiri</option>
            <option value="LKPD Kelompok Kolaboratif">LKPD Kelompok Kolaboratif</option>
            <option value="LKPD Berbasis Proyek (PjBL)">LKPD Berbasis Proyek (PjBL)</option>
            <option value="LKPD Berbasis Masalah (PBL)">LKPD Berbasis Masalah (PBL)</option>
            <option value="LKPD Eksperimen / Praktikum">LKPD Eksperimen / Praktikum</option>
          </select>
        </div>
      )}

      <LearningInputForm
        value={input}
        onChange={setInput}
        userCpEntries={userCpEntries}
        aiProvider={provider}
      />

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3 pb-8">
        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating}
          className="px-6 py-3 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-bold rounded-xl transition-colors inline-flex items-center gap-2.5 shadow-sm"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          <span>
            {generating
              ? 'Sedang Menyusun Dokumen dengan AI...'
              : mode === 'buat_modul'
              ? 'Buat Modul Ajar Sekarang'
              : mode === 'buat_lkpd'
              ? 'Buat LKPD Sekarang'
              : 'Buat Modul Ajar + LKPD Sekarang'}
          </span>
        </button>
      </div>
    </div>
  );
};
