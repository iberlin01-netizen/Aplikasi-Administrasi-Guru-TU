import React, { useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FilePlus2,
  Loader2,
  Play,
  Search,
  Video,
  X,
} from 'lucide-react';
import { JENJANG_OPTIONS } from '../data/officialCpBank';
import { apiFetch } from '../lib/apiClient';
import { Jenjang, VideoRecommendation } from '../types/curriculum';

interface VideoSearchViewProps {
  defaultJenjang: Jenjang;
  hasActiveModul: boolean;
  hasActiveLkpd: boolean;
  onAttachVideoToModul: (video: VideoRecommendation) => void;
  onAttachVideoToLkpd: (video: VideoRecommendation) => void;
  onLogActivity: (action: string, category: string, details: string) => void;
}

export const VideoSearchView: React.FC<VideoSearchViewProps> = ({
  defaultJenjang,
  hasActiveModul,
  hasActiveLkpd,
  onAttachVideoToModul,
  onAttachVideoToLkpd,
  onLogActivity,
}) => {
  const [topik, setTopik] = useState('');
  const [jenjang, setJenjang] = useState<Jenjang>(defaultJenjang);
  const [mataPelajaran, setMataPelajaran] = useState('IPA');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videos, setVideos] = useState<VideoRecommendation[]>([]);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [previewVideo, setPreviewVideo] = useState<VideoRecommendation | null>(null);
  const [attachedNotice, setAttachedNotice] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topik.trim()) return;
    setLoading(true);
    setError(null);
    setAttachedNotice(null);

    try {
      const res = await apiFetch<{
        videos: VideoRecommendation[];
        fallbackSearchUrl: string;
        note: string;
      }>('/api/ai/search-videos', {
        method: 'POST',
        body: JSON.stringify({
          topik: topik.trim(),
          jenjang,
          mataPelajaran,
        }),
      });
      setVideos(res.videos || []);
      setFallbackUrl(res.fallbackSearchUrl || null);
      setNote(res.note || null);
      onLogActivity('Pencarian Video Pembelajaran', 'video', `Topik: ${topik.trim()} (${res.videos?.length || 0} video terverifikasi)`);
    } catch (err: any) {
      setError(err?.message || 'Gagal mencari video pembelajaran.');
    } finally {
      setLoading(false);
    }
  };

  const handleAttach = (target: 'modul' | 'lkpd', video: VideoRecommendation) => {
    if (target === 'modul') onAttachVideoToModul(video);
    else onAttachVideoToLkpd(video);
    setAttachedNotice(`Video "${video.title}" ditambahkan ke ${target === 'modul' ? 'Modul Ajar' : 'LKPD'} aktif.`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Rekomendasi Video Pembelajaran</h1>
        <p className="text-sm text-slate-600 mt-1">
          Cari video edukasi yang tautannya terverifikasi dari YouTube dan kanal resmi pendidikan Indonesia, lalu sematkan ke Modul Ajar atau LKPD.
        </p>
      </div>

      <form onSubmit={handleSearch} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-slate-700">Topik Materi Video *</label>
            <input
              type="text"
              required
              value={topik}
              onChange={(e) => setTopik(e.target.value)}
              placeholder="Contoh: Hukum Newton tentang Gerak"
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
          <span>{loading ? 'Mencari Video Terverifikasi...' : 'Cari Video Pembelajaran'}</span>
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {attachedNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          {attachedNotice}
        </div>
      )}

      {note && (
        <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-4 py-3">
          <span>{note}</span>
          {fallbackUrl && (
            <a
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
            >
              <span>Buka Penelusuran YouTube Resmi</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {videos.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {videos.map((v) => (
            <div key={v.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
              <div>
                <div className="relative aspect-video bg-slate-100">
                  {v.thumbnailUrl ? (
                    <img
                      src={v.thumbnailUrl}
                      alt={v.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <Video className="w-10 h-10" />
                    </div>
                  )}
                </div>
                <div className="p-4 space-y-1.5">
                  <h3 className="text-sm font-bold text-slate-900 line-clamp-2">{v.title}</h3>
                  <p className="text-xs text-slate-500">
                    {v.channel} · {v.sourceLabel}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{v.description}</p>
                </div>
              </div>

              <div className="p-4 pt-0 space-y-2">
                <div className="flex items-center gap-2">
                  {v.youtubeId && (
                    <button
                      type="button"
                      onClick={() => setPreviewVideo(v)}
                      className="flex-1 py-2 px-3 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Putar</span>
                    </button>
                  )}
                  <a
                    href={v.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2 px-3 border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Link</span>
                  </a>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!hasActiveModul}
                    onClick={() => handleAttach('modul', v)}
                    className="flex-1 py-1.5 px-2.5 bg-slate-100 hover:bg-blue-50 disabled:opacity-40 text-slate-800 text-[11px] font-semibold rounded-lg inline-flex items-center justify-center gap-1"
                    title={hasActiveModul ? 'Tambahkan ke Modul Ajar aktif' : 'Buka/buat Modul Ajar terlebih dahulu'}
                  >
                    <FilePlus2 className="w-3 h-3" />
                    <span>+ Modul Ajar</span>
                  </button>
                  <button
                    type="button"
                    disabled={!hasActiveLkpd}
                    onClick={() => handleAttach('lkpd', v)}
                    className="flex-1 py-1.5 px-2.5 bg-slate-100 hover:bg-emerald-50 disabled:opacity-40 text-slate-800 text-[11px] font-semibold rounded-lg inline-flex items-center justify-center gap-1"
                    title={hasActiveLkpd ? 'Tambahkan ke LKPD aktif' : 'Buka/buat LKPD terlebih dahulu'}
                  >
                    <FilePlus2 className="w-3 h-3" />
                    <span>+ LKPD</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Pemutar Video */}
      {previewVideo?.youtubeId && (
        <div className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 truncate">{previewVideo.title}</h3>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${previewVideo.youtubeId}`}
                title={previewVideo.title}
                className="w-full h-full"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
