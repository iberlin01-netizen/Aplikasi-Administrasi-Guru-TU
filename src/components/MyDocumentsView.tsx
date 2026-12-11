import React, { useState } from 'react';
import {
  Archive,
  Copy,
  Download,
  Edit3,
  FolderOpen,
  Search,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  exportUserBackupData,
  restoreUserBackupData,
} from '../lib/firestoreService';
import { DocumentStatus, DocumentType, LearningDocumentRecord } from '../types/curriculum';

interface MyDocumentsViewProps {
  uid: string;
  documents: LearningDocumentRecord[];
  onOpenDocument: (doc: LearningDocumentRecord) => void;
  onDuplicateDocument: (doc: LearningDocumentRecord) => Promise<void>;
  onToggleStatus: (doc: LearningDocumentRecord, status: DocumentStatus) => Promise<void>;
  onToggleShare: (doc: LearningDocumentRecord) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onRefreshDocuments: () => Promise<void>;
}

export const MyDocumentsView: React.FC<MyDocumentsViewProps> = ({
  uid,
  documents,
  onOpenDocument,
  onDuplicateDocument,
  onToggleStatus,
  onToggleShare,
  onDeleteDocument,
  onRefreshDocuments,
}) => {
  const [queryText, setQueryText] = useState('');
  const [filterType, setFilterType] = useState<'all' | DocumentType>('all');
  const [filterStatus, setFilterStatus] = useState<'active' | 'archived'>('active');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<LearningDocumentRecord | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const filtered = documents.filter((d) => {
    const matchStatus = filterStatus === 'archived' ? d.status === 'archived' : d.status !== 'archived';
    const matchType = filterType === 'all' || d.type === filterType;
    const q = queryText.trim().toLowerCase();
    const matchQuery =
      !q ||
      d.title.toLowerCase().includes(q) ||
      d.mataPelajaran.toLowerCase().includes(q) ||
      d.kelas.toLowerCase().includes(q) ||
      d.topik.toLowerCase().includes(q);
    return matchStatus && matchType && matchQuery;
  });

  const handleBackupDownload = async () => {
    const data = await exportUserBackupData(uid);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadangan_guru_cerdas_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('File cadangan seluruh data Anda berhasil diunduh.');
  };

  const handleRestoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await restoreUserBackupData(uid, text);
      await onRefreshDocuments();
      setBackupNotice(`Pemulihan selesai: ${res.restoredDocs} dokumen dan ${res.restoredCp} entri CP dipulihkan ke cloud.`);
    } catch {
      setBackupNotice('Gagal memulihkan cadangan. Pastikan file berformat JSON cadangan GURU CERDAS AI yang valid.');
    } finally {
      e.target.value = '';
    }
  };

  const formatTypeLabel = (t: DocumentType) => {
    if (t === 'modul_ajar') return 'Modul Ajar';
    if (t === 'lkpd') return 'LKPD';
    if (t === 'modul_dan_lkpd') return 'Modul Ajar + LKPD';
    return 'Materi Ajar';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dokumen Saya</h1>
          <p className="text-sm text-slate-600 mt-1">
            Seluruh dokumen tersimpan permanen di ruang pribadi Anda dan otomatis disinkronkan saat online.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleBackupDownload}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-blue-700" />
            <span>Backup Data</span>
          </button>
          <label className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 text-emerald-700" />
            <span>Pulihkan Cadangan</span>
            <input type="file" accept=".json" onChange={handleRestoreUpload} className="hidden" />
          </label>
        </div>
      </div>

      {backupNotice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          {backupNotice}
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Cari judul, kelas, mata pelajaran, atau topik..."
            className="w-full pl-9 pr-3.5 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
          />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value as any)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="all">Semua Jenis Dokumen</option>
          <option value="modul_ajar">Modul Ajar</option>
          <option value="lkpd">LKPD</option>
          <option value="modul_dan_lkpd">Modul Ajar + LKPD</option>
          <option value="materi">Materi Pembelajaran</option>
        </select>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFilterStatus('active')}
            className={`px-3 py-1.5 rounded-md ${
              filterStatus === 'active' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Aktif
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('archived')}
            className={`px-3 py-1.5 rounded-md ${
              filterStatus === 'archived' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Arsip
          </button>
        </div>
      </div>

      {/* Document List */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <FolderOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm text-slate-600">Tidak ada dokumen yang sesuai dengan kriteria pencarian.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {filtered.map((docItem) => (
            <div
              key={docItem.id}
              className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenDocument(docItem)}
                  className="text-base font-bold text-slate-900 hover:text-blue-700 text-left block truncate"
                >
                  {docItem.title}
                </button>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-blue-700">{formatTypeLabel(docItem.type)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {docItem.jenjang} {docItem.kelas}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{docItem.mataPelajaran}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">v{docItem.version}</span>
                  {docItem.isShared && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 font-semibold">Dibagikan</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenDocument(docItem)}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateDocument(docItem)}
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Duplikat</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleShare(docItem)}
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{docItem.isShared ? 'Privatkan' : 'Bagikan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onToggleStatus(docItem, docItem.status === 'archived' ? 'draft' : 'archived')
                  }
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>{docItem.status === 'archived' ? 'Aktifkan' : 'Arsipkan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteDoc(docItem)}
                  className="px-3 py-1.5 border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Konfirmasi Penghapusan Permanen */}
      {confirmDeleteDoc && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Konfirmasi Penghapusan Permanen</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus dokumen <strong>{confirmDeleteDoc.title}</strong>? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmDeleteDoc.id;
                  setConfirmDeleteDoc(null);
                  await onDeleteDocument(id);
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold"
              >
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
