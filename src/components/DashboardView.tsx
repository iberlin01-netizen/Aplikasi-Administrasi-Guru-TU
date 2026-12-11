import React from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Database,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Search,
  Video,
} from 'lucide-react';
import { LearningDocumentRecord, TeacherProfile } from '../types/curriculum';

export type NavSectionId =
  | 'dashboard'
  | 'buat_modul'
  | 'buat_lkpd'
  | 'buat_paket'
  | 'cari_materi'
  | 'video'
  | 'media'
  | 'bank_cp'
  | 'dokumen_saya'
  | 'template'
  | 'riwayat'
  | 'pengaturan';

interface DashboardViewProps {
  profile: TeacherProfile | null;
  documents: LearningDocumentRecord[];
  onNavigate: (tab: NavSectionId) => void;
  onOpenDocument: (doc: LearningDocumentRecord) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  documents,
  onNavigate,
  onOpenDocument,
}) => {
  const modulCount = documents.filter((d) => d.type === 'modul_ajar' || d.type === 'modul_dan_lkpd').length;
  const lkpdCount = documents.filter((d) => d.type === 'lkpd' || d.type === 'modul_dan_lkpd').length;
  const totalSaved = documents.length;
  const materiCount = documents.filter((d) => d.type === 'materi').length;

  const quickCards: Array<{
    id: NavSectionId;
    title: string;
    desc: string;
    icon: React.FC<{ className?: string }>;
    accent: string;
  }> = [
    {
      id: 'buat_modul',
      title: 'Buat Modul Ajar',
      desc: 'Susun Modul Ajar 24 komponen berbasis Pembelajaran Mendalam secara otomatis.',
      icon: FileText,
      accent: 'text-blue-700 bg-blue-50',
    },
    {
      id: 'buat_lkpd',
      title: 'Buat LKPD',
      desc: 'Hasilkan Lembar Kerja Peserta Didik lengkap dengan tabel pengamatan dan soal HOTS.',
      icon: ClipboardList,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      id: 'buat_paket',
      title: 'Modul Ajar + LKPD',
      desc: 'Buat satu paket lengkap Modul Ajar dan LKPD yang selaras TP dalam satu langkah.',
      icon: Layers,
      accent: 'text-blue-700 bg-blue-50',
    },
    {
      id: 'cari_materi',
      title: 'Cari Materi dengan AI',
      desc: 'Telusuri ringkasan materi, bahan bacaan siswa, dan rujukan Kemendikdasmen.',
      icon: Search,
      accent: 'text-emerald-700 bg-emerald-50',
    },
    {
      id: 'video',
      title: 'Video Pembelajaran',
      desc: 'Temukan video edukasi terverifikasi dan sematkan langsung ke Modul atau LKPD.',
      icon: Video,
      accent: 'text-blue-700 bg-blue-50',
    },
    {
      id: 'media',
      title: 'Galeri Media Ajar',
      desc: 'Buat diagram SVG AI, unggah gambar/logo sekolah, dan kelola ilustrasi belajar.',
      icon: ImageIcon,
      accent: 'text-emerald-700 bg-emerald-50',
    },
  ];

  const recentDocs = documents.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-5">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-blue-700">
              Ruang Kerja Guru · {profile?.namaSekolah || 'Satuan Pendidikan Indonesia'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight text-balance">
              Selamat datang, {profile?.namaGuru || 'Bapak/Ibu Guru'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
              Rancang perangkat pembelajaran Kurikulum Merdeka berbasis Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan). Seluruh perubahan Anda tersimpan otomatis di Cloud Firestore.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('buat_paket')}
              className="px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <span>Mulai Buat Modul + LKPD</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('bank_cp')}
              className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Database className="w-4 h-4 text-emerald-700" />
              <span>Buka Bank CP &amp; TP</span>
            </button>
          </div>
        </div>
        <div className="lg:col-span-5 bg-slate-100 min-h-[200px]">
          <img
            src="/src/assets/images/hero_guru_cerdas_1797010460181.jpg"
            alt="Meja persiapan ajar guru"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jumlah Modul Ajar</p>
          <p className="text-3xl font-bold text-slate-900 tabular-nums mt-2">{modulCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Jumlah LKPD</p>
          <p className="text-3xl font-bold text-slate-900 tabular-nums mt-2">{lkpdCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Dokumen Tersimpan</p>
          <p className="text-3xl font-bold text-blue-700 tabular-nums mt-2">{totalSaved}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Materi Dibuat</p>
          <p className="text-3xl font-bold text-emerald-700 tabular-nums mt-2">{materiCount}</p>
        </div>
      </div>

      {/* Menu Kartu Utama */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Layanan Utama Pembuatan Perangkat Ajar</h2>
          <button
            type="button"
            onClick={() => onNavigate('template')}
            className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap"
          >
            Lihat Template Pembelajaran
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${card.accent}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{card.desc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                  <span>Buka Menu</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dokumen Terbaru */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-blue-700" />
            <h2 className="text-base font-bold text-slate-900">Dokumen Terakhir Dikerjakan</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dokumen_saya')}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Kelola Semua Dokumen
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-600">
              Belum ada dokumen tersimpan di akun Anda. Mulai buat Modul Ajar, LKPD, atau gunakan Template siap pakai.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('buat_modul')}
              className="px-4 py-2 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 transition-colors"
            >
              Buat Modul Ajar Pertama
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentDocs.map((d) => (
              <div
                key={d.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 px-2 rounded-lg transition-colors"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(d)}
                    className="text-sm font-semibold text-slate-900 hover:text-blue-700 truncate block text-left"
                  >
                    {d.title}
                  </button>
                  <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                    <span>
                      {d.type === 'modul_ajar'
                        ? 'Modul Ajar'
                        : d.type === 'lkpd'
                        ? 'LKPD'
                        : d.type === 'modul_dan_lkpd'
                        ? 'Modul Ajar + LKPD'
                        : 'Materi Ajar'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {d.jenjang} {d.kelas}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{d.mataPelajaran}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Revisi v{d.version}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDocument(d)}
                  className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors self-start sm:self-center whitespace-nowrap"
                >
                  Buka Editor
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
