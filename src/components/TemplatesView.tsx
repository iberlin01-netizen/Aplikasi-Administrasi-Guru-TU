import React, { useState } from 'react';
import { ArrowRight, BookMarked, Layers } from 'lucide-react';
import { LEARNING_TEMPLATES, LearningTemplatePreset } from '../data/officialCpBank';
import { LearningDocumentRecord } from '../types/curriculum';

interface TemplatesViewProps {
  userTemplates: LearningDocumentRecord[];
  onUsePresetTemplate: (preset: LearningTemplatePreset) => Promise<void>;
  onUseSavedTemplate: (doc: LearningDocumentRecord) => Promise<void>;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  userTemplates,
  onUsePresetTemplate,
  onUseSavedTemplate,
}) => {
  const [filterCat, setFilterCat] = useState<'Semua' | 'Modul Ajar' | 'LKPD'>('Semua');
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const visiblePresets = LEARNING_TEMPLATES.filter(
    (t) => filterCat === 'Semua' || t.kategori === filterCat
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bank Template Pembelajaran</h1>
          <p className="text-sm text-slate-600 mt-1">
            Gunakan template Modul Ajar (SD–SMK) dan LKPD (Individu, Kelompok, Proyek, Masalah, Eksperimen, HOTS) siap sunting.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg text-xs font-semibold self-start">
          {(['Semua', 'Modul Ajar', 'LKPD'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                filterCat === cat ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {userTemplates.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-emerald-700" />
            <span>Template Pribadi Saya ({userTemplates.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {userTemplates.map((tpl) => (
              <div key={tpl.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-700">
                    Template Pribadi · {tpl.jenjang} {tpl.kelas}
                  </p>
                  <h3 className="text-sm font-bold text-slate-900">{tpl.title}</h3>
                  <p className="text-xs text-slate-500">{tpl.mataPelajaran}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onUseSavedTemplate(tpl)}
                  className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <span>Gunakan Template Ini</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visiblePresets.map((tpl) => (
          <div key={tpl.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Layers className="w-3.5 h-3.5 text-blue-700" />
                <span className="font-semibold text-blue-700">{tpl.subKategori}</span>
                <span aria-hidden="true">·</span>
                <span>{tpl.jenjang} {tpl.kelas}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">{tpl.judul}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{tpl.deskripsi}</p>
            </div>
            <button
              type="button"
              disabled={loadingId === tpl.id}
              onClick={async () => {
                setLoadingId(tpl.id);
                try {
                  await onUsePresetTemplate(tpl);
                } finally {
                  setLoadingId(null);
                }
              }}
              className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>{loadingId === tpl.id ? 'Menyiapkan...' : 'Salin & Edit di Editor'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
