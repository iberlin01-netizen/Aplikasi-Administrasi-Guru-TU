import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { BookOpenCheck, CheckCircle2, KeyRound, Mail, ArrowRight, AlertCircle, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { JENJANG_OPTIONS } from '../data/officialCpBank';
import { Jenjang } from '../types/curriculum';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthScreenProps {
  onSuccessMessage?: (msg: string) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = () => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [namaGuru, setNamaGuru] = useState('');
  const [jenjang, setJenjang] = useState<Jenjang>('SMP');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Jendela login Google ditutup sebelum selesai. Silakan coba lagi.');
      } else {
        setError(err?.message || 'Gagal masuk dengan akun Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else if (mode === 'register') {
        if (!namaGuru.trim()) {
          setError('Nama lengkap guru wajib diisi.');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: namaGuru.trim() });
        localStorage.setItem(
          `gc_pending_profile_${cred.user.uid}`,
          JSON.stringify({ namaGuru: namaGuru.trim(), jenjang, email: email.trim() })
        );
        await sendEmailVerification(cred.user);
        setInfo('Akun berhasil dibuat! Tautan verifikasi email telah dikirim ke kotak masuk Anda.');
      } else if (mode === 'forgot') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo('Tautan atur ulang kata sandi telah dikirim ke email Anda. Periksa kotak masuk atau folder spam.');
      }
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Login Email & Kata Sandi belum diaktifkan di Firebase Console proyek ini (Authentication > Sign-in method > Email/Password). Gunakan tombol "Masuk dengan Google" di atas untuk akses instan.'
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Email atau kata sandi tidak sesuai.');
      } else if (code === 'auth/email-already-in-use') {
        setError('Email ini sudah terdaftar. Silakan masuk atau gunakan Lupa Kata Sandi.');
      } else if (code === 'auth/weak-password') {
        setError('Kata sandi minimal 6 karakter.');
      } else {
        setError(err?.message || 'Terjadi kesalahan autentikasi.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand & Editorial Showcase */}
      <div className="lg:w-1/2 bg-blue-950 text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        <div className="relative z-10 space-y-6 max-w-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center text-white">
              <BookOpenCheck className="w-6 h-6" />
            </div>
            <span className="text-xl font-bold tracking-tight font-display">GURU CERDAS AI</span>
          </div>

          <div className="space-y-4 pt-6">
            <h1 className="text-3xl lg:text-4xl font-bold leading-tight text-balance">
              Asisten Digital Guru Indonesia untuk Modul Ajar, LKPD &amp; Pembelajaran Mendalam
            </h1>
            <p className="text-blue-100/90 text-base leading-relaxed">
              Analisis CP resmi BSKAP, susun Tujuan Pembelajaran terukur, hasilkan Modul Ajar &amp; LKPD siap cetak (PDF &amp; DOCX), serta temukan materi, video, dan media pembelajaran dalam satu ruang kerja privat berbasis cloud.
            </p>
          </div>

          <div className="rounded-xl overflow-hidden border border-blue-800/70 bg-blue-900/40">
            <img
              src="/src/assets/images/hero_guru_cerdas_1797010460181.jpg"
              alt="Ruang kerja digital guru Indonesia"
              referrerPolicy="no-referrer"
              className="w-full h-56 object-cover"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-sm text-blue-100">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Selaras Kerangka Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan)</span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>Penyimpanan Cloud Firestore Privat dengan Autosave &amp; Riwayat Revisi</span>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-blue-300 pt-8">
          Mendukung jenjang PAUD, SD, SMP, SMA, hingga SMK di seluruh Indonesia.
        </p>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-7 sm:p-9 space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold text-slate-900">
              {mode === 'login' && 'Masuk ke Ruang Kerja Guru'}
              {mode === 'register' && 'Daftar Akun Guru Baru'}
              {mode === 'forgot' && 'Atur Ulang Kata Sandi'}
            </h2>
            <p className="text-sm text-slate-500">
              {mode === 'login' && 'Akses seluruh Modul Ajar, LKPD, dan Bank CP pribadi Anda secara aman.'}
              {mode === 'register' && 'Buat akun pribadi untuk menyimpan dokumen perangkat ajar Anda di cloud.'}
              {mode === 'forgot' && 'Masukkan email terdaftar untuk menerima tautan pemulihan kata sandi.'}
            </p>
          </div>

          {/* Segmented Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              className={`py-2 rounded-md transition-colors whitespace-nowrap ${
                mode === 'login' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setInfo(null);
              }}
              className={`py-2 rounded-md transition-colors whitespace-nowrap ${
                mode === 'register' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Registrasi
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError(null);
                setInfo(null);
              }}
              className={`py-2 rounded-md transition-colors whitespace-nowrap ${
                mode === 'forgot' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lupa Sandi
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs leading-relaxed flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs leading-relaxed flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{info}</span>
            </div>
          )}

          {/* Primary Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-3 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2.5"
          >
            <span>Masuk Cepat dengan Akun Google / Belajar.id</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-xs text-slate-400">atau gunakan email</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-4">
            {mode === 'register' && (
              <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Nama Lengkap Guru</label>
                  <input
                    type="text"
                    required
                    value={namaGuru}
                    onChange={(e) => setNamaGuru(e.target.value)}
                    placeholder="Contoh: Ibu Siti Aminah, S.Pd."
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Jenjang Mengajar Utama</label>
                  <select
                    value={jenjang}
                    onChange={(e) => setJenjang(e.target.value as Jenjang)}
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {JENJANG_OPTIONS.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">Email Guru</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@guru.smp.belajar.id"
                  className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Kata Sandi</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 text-slate-800 rounded-lg text-sm font-semibold transition-colors"
            >
              {loading
                ? 'Memproses...'
                : mode === 'login'
                ? 'Masuk dengan Email'
                : mode === 'register'
                ? 'Buat Akun Guru'
                : 'Kirim Tautan Atur Ulang'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
