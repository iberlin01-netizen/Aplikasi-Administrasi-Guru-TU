import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileUp,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  FASE_BY_JENJANG,
  JENJANG_OPTIONS,
  OFFICIAL_CP_BANK,
} from '../data/officialCpBank';
import { apiFetch } from '../lib/apiClient';
import { deleteCpEntry, makeSafeId, saveCpEntry } from '../lib/firestoreService';
import { AiProvider, CpEntryRecord, Fase, Jenjang } from '../types/curriculum';

interface CpBankViewProps {
  uid: string;
  userCpEntries: CpEntryRecord[];
  aiProvider: AiProvider;
  onCpListChange: (next: CpEntryRecord[]) => void;
  onLogActivity: (action: string, category: string, details: string) => void;
}

export const CpBankView: React.FC<CpBankViewProps> = ({
  uid,
  userCpEntries,
  aiProvider,
  onCpListChange,
  onLogActivity,
}) => {
  const [filterJenjang, setFilterJenjang] = useState<string>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [jenjang, setJenjang] = useState<Jenjang>('SMP');
  const [fase, setFase] = useState<Fase>('D');
  const [mataPelajaran, setMataPelajaran] = useState('Ilmu Pengetahuan Alam (IPA)');
  const [elemen, setElemen] = useState('Pemahaman Sains');
  const [sumberDokumen, setSumberDokumen] = useState('Dokumen Kurikulum Satuan Pendidikan');
  const [tahun, setTahun] = useState('2025');
  const [bunyiCp, setBunyiCp] = useState('');
  const [tpList, setTpList] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const allEntries = [...userCpEntries, ...OFFICIAL_CP_BANK].filter((item) => {
    const matchJenjang = filterJenjang === 'Semua' || item.jenjang === filterJenjang;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.mataPelajaran.toLowerCase().includes(q) ||
      item.elemen.toLowerCase().includes(q) ||
      item.bunyiCp.toLowerCase().includes(q);
    return matchJenjang && matchSearch;
  });

  const handleUploadCp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const base64: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const str = String(reader.result || '');
          resolve(str.includes(',') ? str.split(',')[1] : str);
        };
        reader.onerror = () => reject(new Error('Gagal membaca file.'));
        reader.readAsDataURL(file);
      });

      const res = await apiFetch<{ extractedText: string; fileName: string }>('/api/ai/parse-cp-file', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data: base64,
          jenjang,
          fase,
          mataPelajaran,
        }),
      });
      setBunyiCp(res.extractedText);
      setSumberDokumen(`Unggahan Dokumen Resmi: ${res.fileName}`);
      setShowAddForm(true);
      setNotice(`Dokumen "${res.fileName}" berhasil diekstrak.`);
    } catch (err: any) {
      setError(err?.message || 'Gagal membaca dokumen CP.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleGenerateTp = async () => {
    if (!bunyiCp.trim()) {
      setError('Masukkan teks CP terlebih dahulu.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await apiFetch<{ tujuanPembelajaran: string[] }>('/api/ai/analyze-cp', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'analyze_tp',
          jenjang,
          fase,
          kelas: '-',
          mataPelajaran,
          topik: elemen,
          cpTeks: bunyiCp,
          provider: aiProvider,
        }),
      });
      setTpList(res.tujuanPembelajaran || []);
    } catch (err: any) {
      setError(err?.message || 'Gagal menyusun TP dari CP.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bunyiCp.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await saveCpEntry(uid, {
        id: makeSafeId('cp'),
        ownerId: uid,
        isOfficial: false,
        jenjang,
        fase,
        mataPelajaran,
        elemen,
        kodeCp: `CP-${jenjang}-${fase}`,
        bunyiCp,
        sumberDokumen,
        tahun,
        statusVerifikasi: 'unggah_guru',
        tujuanPembelajaran: tpList,
      });
      onCpListChange([saved, ...userCpEntries]);
      setShowAddForm(false);
      setBunyiCp('');
      setTpList([]);
      setNotice('Entri CP & TP berhasil disimpan ke Bank CP pribadi Anda.');
      onLogActivity('Simpan CP & TP Baru', 'cp_bank', `${mataPelajaran} (${jenjang} Fase ${fase})`);
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan entri CP.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (cpId: string) => {
    await deleteCpEntry(cpId);
    onCpListChange(userCpEntries.filter((c) => c.id !== cpId));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bank Capaian Pembelajaran (CP) &amp; TP</h1>
          <p className="text-sm text-slate-600 mt-1">
            Referensi CP resmi BSKAP terbaru dan koleksi CP unggahan sekolah Anda yang dapat diperbarui kapan saja.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <label className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5 text-blue-700" />}
            <span>Unggah Dokumen CP</span>
            <input type="file" accept=".pdf,.docx,.txt" onChange={handleUploadCp} className="hidden" disabled={uploading} />
          </label>
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah CP Baru</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleSaveEntry} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Tambah atau Perbarui CP Sekolah</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Jenjang</label>
              <select
                value={jenjang}
                onChange={(e) => {
                  const j = e.target.value as Jenjang;
                  setJenjang(j);
                  setFase(FASE_BY_JENJANG[j][0].fase);
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {JENJANG_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Fase</label>
              <select
                value={fase}
                onChange={(e) => setFase(e.target.value as Fase)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {FASE_BY_JENJANG[jenjang].map((f) => (
                  <option key={f.fase} value={f.fase}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Mata Pelajaran</label>
              <input
                type="text"
                required
                value={mataPelajaran}
                onChange={(e) => setMataPelajaran(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Elemen</label>
              <input
                type="text"
                required
                value={elemen}
                onChange={(e) => setElemen(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Sumber Dokumen Resmi</label>
              <input
                type="text"
                required
                value={sumberDokumen}
                onChange={(e) => setSumberDokumen(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Tahun Regulasi</label>
              <input
                type="text"
                required
                value={tahun}
                onChange={(e) => setTahun(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Bunyi Capaian Pembelajaran (CP) *</label>
            <textarea
              rows={4}
              required
              value={bunyiCp}
              onChange={(e) => setBunyiCp(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleGenerateTp}
              disabled={analyzing || !bunyiCp.trim()}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>Turunkan Menjadi TP dengan AI</span>
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold"
              >
                {saving ? 'Menyimpan...' : 'Simpan ke Bank CP'}
              </button>
            </div>
          </div>

          {tpList.length > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-xs">
              <p className="font-bold text-slate-900">Tujuan Pembelajaran (TP) yang Dihasilkan:</p>
              {tpList.map((tp, idx) => (
                <p key={idx}>
                  {idx + 1}. {tp}
                </p>
              ))}
            </div>
          )}
        </form>
      )}

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari mata pelajaran, elemen, atau kata kunci CP..."
          className="flex-1 px-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
        />
        <select
          value={filterJenjang}
          onChange={(e) => setFilterJenjang(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="Semua">Semua Jenjang</option>
          {JENJANG_OPTIONS.map((j) => (
            <option key={j} value={j}>
              {j}
            </option>
          ))}
        </select>
      </div>

      {/* Daftar Entri CP */}
      <div className="space-y-3">
        {allEntries.map((entry) => (
          <div key={entry.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {entry.mataPelajaran} — {entry.elemen}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
                  <span>{entry.jenjang}</span>
                  <span aria-hidden="true">·</span>
                  <span>Fase {entry.fase}</span>
                  <span aria-hidden="true">·</span>
                  <span>{entry.sumberDokumen}</span>
                  <span aria-hidden="true">·</span>
                  <span>Tahun {entry.tahun}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-emerald-700">
                    {entry.statusVerifikasi === 'terverifikasi' ? 'Terverifikasi Resmi' : 'Dokumen Guru'}
                  </span>
                </div>
              </div>
              {!entry.isOfficial && (
                <button
                  type="button"
                  onClick={() => handleDelete(entry.id)}
                  className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 self-start"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              )}
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">{entry.bunyiCp}</p>

            {entry.tujuanPembelajaran?.length > 0 && (
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-blue-700" />
                  <span>Contoh Tujuan Pembelajaran ({entry.tujuanPembelajaran.length}):</span>
                </p>
                <ul className="list-disc pl-5 text-xs text-slate-600 space-y-0.5">
                  {entry.tujuanPembelajaran.map((tp, idx) => (
                    <li key={idx}>{tp}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
