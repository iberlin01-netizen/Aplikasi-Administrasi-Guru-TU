import React, { useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  FilePlus2,
  Image as ImageIcon,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { PRESET_MEDIA_GALLERY } from '../data/officialCpBank';
import { apiFetch } from '../lib/apiClient';
import {
  deleteMediaAsset,
  saveMediaAsset,
  uploadMediaFileToStorage,
} from '../lib/firestoreService';
import { EmbeddedMediaItem, Jenjang, MediaAssetRecord } from '../types/curriculum';

interface MediaGalleryViewProps {
  uid: string;
  defaultJenjang: Jenjang;
  mediaAssets: MediaAssetRecord[];
  hasActiveModul: boolean;
  hasActiveLkpd: boolean;
  onMediaListChange: (next: MediaAssetRecord[]) => void;
  onAttachMediaToModul: (item: EmbeddedMediaItem) => void;
  onAttachMediaToLkpd: (item: EmbeddedMediaItem) => void;
  onLogActivity: (action: string, category: string, details: string) => void;
}

export const MediaGalleryView: React.FC<MediaGalleryViewProps> = ({
  uid,
  defaultJenjang,
  mediaAssets,
  hasActiveModul,
  hasActiveLkpd,
  onMediaListChange,
  onAttachMediaToModul,
  onAttachMediaToLkpd,
  onLogActivity,
}) => {
  const [topik, setTopik] = useState('');
  const [mediaType, setMediaType] = useState<'diagram' | 'infografis' | 'peta_konsep' | 'poster' | 'grafik'>('diagram');
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [searchingRef, setSearchingRef] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [webRefs, setWebRefs] = useState<{
    rekomendasiMedia: Array<{ judul: string; jenis: string; deskripsi: string; lisensiCatatan: string }>;
    sources: Array<{ title: string; url: string }>;
  } | null>(null);

  const handleGenerateDiagram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topik.trim()) return;
    setGenerating(true);
    setError(null);
    setNotice(null);

    try {
      const res = await apiFetch<{ title: string; caption: string; svgContent: string }>('/api/ai/generate-diagram', {
        method: 'POST',
        body: JSON.stringify({
          topik: topik.trim(),
          mediaType,
          jenjang: defaultJenjang,
        }),
      });

      const saved = await saveMediaAsset(uid, {
        title: res.title || topik.trim(),
        category: mediaType === 'poster' ? 'poster' : mediaType === 'infografis' ? 'infografis' : 'diagram',
        sourceType: 'ai_svg',
        storageUrl: 'inline-svg',
        svgContent: res.svgContent,
        caption: res.caption,
        sourceAttribution: 'Dibuat dengan GURU CERDAS AI (Lisensi Bebas Pendidikan)',
        jenjang: defaultJenjang,
      });

      onMediaListChange([saved, ...mediaAssets]);
      setNotice(`Media "${saved.title}" berhasil dibuat dan disimpan ke Galeri Cloud Anda.`);
      onLogActivity('Generate Media Ajar AI', 'media', `${mediaType}: ${saved.title}`);
    } catch (err: any) {
      setError(err?.message || 'Gagal membuat media ajar AI.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSearchWebReferences = async () => {
    if (!topik.trim()) {
      setError('Ketik topik materi terlebih dahulu untuk mencari referensi gambar/simulasi.');
      return;
    }
    setSearchingRef(true);
    setError(null);
    try {
      const res = await apiFetch<{
        rekomendasiMedia: Array<{ judul: string; jenis: string; deskripsi: string; lisensiCatatan: string }>;
        sources: Array<{ title: string; url: string }>;
      }>('/api/ai/search-media-references', {
        method: 'POST',
        body: JSON.stringify({ topik: topik.trim(), jenjang: defaultJenjang }),
      });
      setWebRefs(res);
    } catch (err: any) {
      setError(err?.message || 'Gagal mencari referensi media pembelajaran.');
    } finally {
      setSearchingRef(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);

    try {
      const url = await uploadMediaFileToStorage(uid, file, 'media');
      const saved = await saveMediaAsset(uid, {
        title: file.name.replace(/\.[^.]+$/, ''),
        category: 'foto',
        sourceType: 'upload',
        storageUrl: url,
        caption: `Gambar unggahan guru: ${file.name}`,
        sourceAttribution: 'Unggahan Pribadi Guru (Firebase Storage)',
        jenjang: defaultJenjang,
      });
      onMediaListChange([saved, ...mediaAssets]);
      setNotice(`Gambar "${saved.title}" berhasil diunggah ke Firebase Storage.`);
      onLogActivity('Upload Media Gambar', 'media', file.name);
    } catch (err: any) {
      setError(
        err?.message ||
          'Gagal mengunggah ke Firebase Storage. Pastikan Firebase Storage aktif di proyek Firebase Anda.'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteAsset = async (id: string) => {
    await deleteMediaAsset(id);
    onMediaListChange(mediaAssets.filter((m) => m.id !== id));
  };

  const handleDownloadSvg = (asset: MediaAssetRecord) => {
    if (!asset.svgContent) return;
    const blob = new Blob([asset.svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${asset.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const insertIntoDoc = (
    target: 'modul' | 'lkpd',
    asset: { id: string; title: string; storageUrl: string; svgContent?: string; caption?: string; sourceAttribution?: string; sourceType: string }
  ) => {
    const item: EmbeddedMediaItem = {
      id: `emb_${asset.id}_${Date.now()}`,
      type: asset.sourceType === 'ai_svg' && asset.svgContent ? 'svg' : 'image',
      title: asset.title,
      url: asset.storageUrl,
      svgContent: asset.svgContent,
      caption: asset.caption || asset.title,
      sourceAttribution: asset.sourceAttribution,
      widthPercent: 75,
      align: 'center',
    };
    if (target === 'modul') onAttachMediaToModul(item);
    else onAttachMediaToLkpd(item);
    setNotice(`"${asset.title}" disematkan ke ${target === 'modul' ? 'Modul Ajar' : 'LKPD'} aktif.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Galeri Gambar &amp; Media Pembelajaran</h1>
          <p className="text-sm text-slate-600 mt-1">
            Buat diagram, infografis, peta konsep, dan poster edukasi dengan AI, unggah gambar sekolah, atau gunakan koleksi media siap pakai.
          </p>
        </div>

        <label className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-2 self-start whitespace-nowrap">
          {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-blue-700" />}
          <span>{uploading ? 'Mengunggah...' : 'Unggah Gambar / Foto'}</span>
          <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" disabled={uploading} />
        </label>
      </div>

      {/* Generator Media AI & Pencari Referensi */}
      <form onSubmit={handleGenerateDiagram} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-slate-700">Topik Media / Diagram / Infografis *</label>
            <input
              type="text"
              required
              value={topik}
              onChange={(e) => setTopik(e.target.value)}
              placeholder="Contoh: Rantai Makanan Ekosistem Sawah"
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Jenis Media</label>
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as any)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="diagram">Diagram Konsep</option>
              <option value="infografis">Infografis Edukasi</option>
              <option value="peta_konsep">Peta Konsep</option>
              <option value="poster">Poster Edukasi</option>
              <option value="grafik">Grafik / Bagan Data</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={generating}
              className="flex-1 py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Generate AI</span>
            </button>
            <button
              type="button"
              onClick={handleSearchWebReferences}
              disabled={searchingRef}
              className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap"
              title="Cari Referensi Gambar & Simulasi Legal"
            >
              {searchingRef ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>Cari Referensi</span>
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          {notice}
        </div>
      )}

      {/* Hasil Referensi Media & Simulasi */}
      {webRefs && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Rekomendasi Media, Simulasi &amp; Sumber Legal</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {webRefs.rekomendasiMedia.map((r, i) => (
              <div key={i} className="border border-slate-200 rounded-lg p-3 space-y-1">
                <p className="font-bold text-blue-900">{r.judul}</p>
                <p className="text-slate-500">{r.jenis} · {r.lisensiCatatan}</p>
                <p className="text-slate-700">{r.deskripsi}</p>
              </div>
            ))}
          </div>
          {webRefs.sources.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {webRefs.sources.map((s, i) => (
                <a
                  key={i}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-700 hover:underline inline-flex items-center gap-1 border border-slate-200 rounded-lg px-2.5 py-1.5"
                >
                  <span>{s.title}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Koleksi Media Tersimpan Guru */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Media Tersimpan Saya ({mediaAssets.length})</h2>
        {mediaAssets.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500 space-y-2">
            <ImageIcon className="w-7 h-7 text-slate-300 mx-auto" />
            <p>Belum ada media buatan AI atau unggahan pribadi. Gunakan formulir di atas untuk membuat diagram atau mengunggah gambar.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {mediaAssets.map((asset) => {
              const src =
                asset.sourceType === 'ai_svg' && asset.svgContent
                  ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(asset.svgContent)}`
                  : asset.storageUrl;
              return (
                <div key={asset.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="aspect-[4/3] bg-slate-50 border-b border-slate-100 p-2 flex items-center justify-center">
                      <img
                        src={src}
                        alt={asset.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="p-4 space-y-1">
                      <h3 className="text-sm font-bold text-slate-900">{asset.title}</h3>
                      <p className="text-xs text-slate-500">{asset.category} · {asset.sourceAttribution}</p>
                      <p className="text-xs text-slate-600 line-clamp-2">{asset.caption}</p>
                    </div>
                  </div>
                  <div className="p-4 pt-0 space-y-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={!hasActiveModul}
                        onClick={() => insertIntoDoc('modul', asset)}
                        className="flex-1 py-1.5 px-2.5 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 text-blue-800 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>+ Modul</span>
                      </button>
                      <button
                        type="button"
                        disabled={!hasActiveLkpd}
                        onClick={() => insertIntoDoc('lkpd', asset)}
                        className="flex-1 py-1.5 px-2.5 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1"
                      >
                        <FilePlus2 className="w-3.5 h-3.5" />
                        <span>+ LKPD</span>
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      {asset.svgContent ? (
                        <button
                          type="button"
                          onClick={() => handleDownloadSvg(asset)}
                          className="text-slate-600 hover:text-blue-700 inline-flex items-center gap-1 font-medium"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh SVG</span>
                        </button>
                      ) : (
                        <a
                          href={asset.storageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-slate-600 hover:text-blue-700 inline-flex items-center gap-1 font-medium"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Buka Gambar</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset.id)}
                        className="text-red-500 hover:text-red-700 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Koleksi Ilustrasi Kurasi Siap Pakai */}
      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Koleksi Ilustrasi &amp; Diagram Pendidikan Indonesia</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {PRESET_MEDIA_GALLERY.map((preset) => (
            <div key={preset.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
              <div>
                <div className="aspect-[4/3] bg-slate-100">
                  <img
                    src={preset.storageUrl}
                    alt={preset.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3.5 space-y-1">
                  <h3 className="text-xs font-bold text-slate-900">{preset.title}</h3>
                  <p className="text-[11px] text-slate-500">{preset.jenjang} · {preset.mataPelajaran}</p>
                </div>
              </div>
              <div className="p-3.5 pt-0 flex gap-2">
                <button
                  type="button"
                  disabled={!hasActiveModul}
                  onClick={() => insertIntoDoc('modul', preset)}
                  className="flex-1 py-1.5 bg-slate-100 hover:bg-blue-50 disabled:opacity-40 text-slate-800 text-[11px] font-semibold rounded-lg"
                >
                  + Modul
                </button>
                <button
                  type="button"
                  disabled={!hasActiveLkpd}
                  onClick={() => insertIntoDoc('lkpd', preset)}
                  className="flex-1 py-1.5 bg-slate-100 hover:bg-emerald-50 disabled:opacity-40 text-slate-800 text-[11px] font-semibold rounded-lg"
                >
                  + LKPD
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
