import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, Save, ShieldCheck, User } from 'lucide-react';
import { JENJANG_OPTIONS } from '../data/officialCpBank';
import { apiFetch } from '../lib/apiClient';
import { AiProvider, Jenjang, TeacherProfile } from '../types/curriculum';

interface ProfileSettingsViewProps {
  profile: TeacherProfile;
  onSaveProfile: (updated: TeacherProfile) => Promise<void>;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  profile,
  onSaveProfile,
}) => {
  const [form, setForm] = useState<TeacherProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<{
    geminiConfigured: boolean;
    openaiConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  useEffect(() => {
    apiFetch<{ geminiConfigured: boolean; openaiConfigured: boolean }>('/api/ai/status')
      .then(setAiStatus)
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await onSaveProfile(form);
      setSavedMsg('Profil guru dan pengaturan AI berhasil disimpan permanen di Cloud Firestore.');
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan profil guru.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profil Guru &amp; Pengaturan AI</h1>
        <p className="text-sm text-slate-600 mt-1">
          Identitas ini otomatis mengisi bagian penyusun pada Modul Ajar, LKPD, dan kop dokumen Anda.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Profil Guru */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <img
              src="/src/assets/images/avatar_guru_default_1797010460711.jpg"
              alt="Foto Profil Guru"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-200"
            />
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <User className="w-4 h-4 text-blue-700" />
                <span>Data Identitas Pendidik</span>
              </h2>
              <p className="text-xs text-slate-500">{form.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Nama Lengkap Guru *</label>
              <input
                type="text"
                required
                value={form.namaGuru}
                onChange={(e) => setForm({ ...form, namaGuru: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">NIP (Opsional)</label>
              <input
                type="text"
                value={form.nip || ''}
                onChange={(e) => setForm({ ...form, nip: e.target.value })}
                placeholder="Contoh: 19880512 201503 2 004"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono-tabular focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Nama Sekolah / Satuan Pendidikan</label>
              <input
                type="text"
                value={form.namaSekolah || ''}
                onChange={(e) => setForm({ ...form, namaSekolah: e.target.value })}
                placeholder="Contoh: SMP Negeri 1 Nusantara"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">NPSN (Opsional)</label>
              <input
                type="text"
                value={form.npsn || ''}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                placeholder="8 digit NPSN sekolah"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono-tabular focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Jenjang Pendidikan</label>
              <select
                value={form.jenjang}
                onChange={(e) => setForm({ ...form, jenjang: e.target.value as Jenjang })}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
              >
                {JENJANG_OPTIONS.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Email Akun</label>
              <input
                type="email"
                disabled
                value={form.email}
                className="w-full px-3.5 py-2.5 border border-slate-200 bg-slate-50 text-slate-500 rounded-lg text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Kabupaten / Kota</label>
              <input
                type="text"
                value={form.kabupatenKota || ''}
                onChange={(e) => setForm({ ...form, kabupatenKota: e.target.value })}
                placeholder="Contoh: Kota Bandung"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Provinsi</label>
              <input
                type="text"
                value={form.provinsi || ''}
                onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
                placeholder="Contoh: Jawa Barat"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Pengaturan Mesin AI */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Pengaturan AI Utama &amp; Alternatif (Server-Side)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Seluruh komunikasi ke API AI dikelola aman melalui server backend sehingga kunci rahasia tidak pernah tersimpan di browser.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label
              className={`border rounded-xl p-4 cursor-pointer transition-colors space-y-2 ${
                form.aiProvider === 'gemini' ? 'border-blue-600 bg-blue-50/40' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">Google Gemini AI (Utama)</span>
                <input
                  type="radio"
                  name="aiProvider"
                  checked={form.aiProvider === 'gemini'}
                  onChange={() => setForm({ ...form, aiProvider: 'gemini' as AiProvider })}
                />
              </div>
              <p className="text-xs text-slate-600">
                Mendukung penelusuran CP/Materi berbasis Google Search, analisis dokumen PDF, pembuatan diagram SVG, serta generator Modul Ajar &amp; LKPD.
              </p>
              <p className="text-xs font-semibold text-emerald-700">
                {aiStatus?.geminiConfigured ? 'Tersedia & Aktif di Server' : 'Memeriksa status server...'}
              </p>
            </label>

            <label
              className={`border rounded-xl p-4 cursor-pointer transition-colors space-y-2 ${
                form.aiProvider === 'openai' ? 'border-emerald-600 bg-emerald-50/40' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">OpenAI ChatGPT (Alternatif)</span>
                <input
                  type="radio"
                  name="aiProvider"
                  checked={form.aiProvider === 'openai'}
                  onChange={() => setForm({ ...form, aiProvider: 'openai' as AiProvider })}
                />
              </div>
              <p className="text-xs text-slate-600">
                Alternatif penyusunan Modul Ajar, LKPD, analisis TP, dan percakapan asisten guru apabila kunci server OpenAI telah dikonfigurasi.
              </p>
              <p className={`text-xs font-semibold ${aiStatus?.openaiConfigured ? 'text-emerald-700' : 'text-amber-700'}`}>
                {aiStatus?.openaiConfigured
                  ? 'Tersedia & Aktif di Server'
                  : 'Belum dikonfigurasi (Menggunakan Gemini sebagai utama)'}
              </p>
            </label>
          </div>

          {aiStatus && !aiStatus.openaiConfigured && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-blue-700" />
                <span>Petunjuk Mengaktifkan ChatGPT / OpenAI Secara Aman</span>
              </div>
              <p>
                Untuk keamanan, API Key OpenAI tidak dimasukkan di antarmuka browser. Administrator dapat menambahkan variabel lingkungan{' '}
                <code className="font-mono-tabular bg-slate-200 px-1.5 py-0.5 rounded">OPENAI_API_KEY</code> pada panel{' '}
                <strong>Settings &gt; Secrets</strong> server. Selama belum diatur, Gemini AI tetap siap digunakan untuk seluruh fitur.
              </p>
            </div>
          )}
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {savedMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{savedMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Menyimpan...' : 'Simpan Profil & Pengaturan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
