import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, User } from 'firebase/auth';
import {
  BookOpenCheck,
  Bot,
  ClipboardList,
  Clock,
  Database,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Video,
  X,
} from 'lucide-react';
import { LearningTemplatePreset } from './data/officialCpBank';
import { auth, testConnection } from './lib/firebase';
import {
  deleteLearningDocument,
  flushPendingSync,
  getTeacherProfile,
  listActivityLogs,
  listMediaAssets,
  listUserCpEntries,
  listUserDocuments,
  loadDocsFromLocalCache,
  logActivity,
  makeSafeId,
  saveLearningDocument,
  saveTeacherProfile,
} from './lib/firestoreService';
import {
  ActivityLogRecord,
  CpEntryRecord,
  DocumentStatus,
  EmbeddedMediaItem,
  LearningDocumentRecord,
  MediaAssetRecord,
  TeacherProfile,
  VideoRecommendation,
} from './types/curriculum';
import { ActivityHistoryView } from './components/ActivityHistoryView';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { AuthScreen } from './components/AuthScreen';
import { CpBankView } from './components/CpBankView';
import { DashboardView, NavSectionId } from './components/DashboardView';
import { DocumentEditor, SaveStatus } from './components/DocumentEditor';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GeneratorWorkspace } from './components/GeneratorWorkspace';
import { MediaGalleryView } from './components/MediaGalleryView';
import { MyDocumentsView } from './components/MyDocumentsView';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { TemplatesView } from './components/TemplatesView';
import { VideoSearchView } from './components/VideoSearchView';
import { MateriSearchView } from './components/MateriSearchView';

const NAV_ITEMS: Array<{ id: NavSectionId; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'buat_modul', label: 'Buat Modul Ajar', icon: FileText },
  { id: 'buat_lkpd', label: 'Buat LKPD', icon: ClipboardList },
  { id: 'buat_paket', label: 'Buat Modul + LKPD', icon: Layers },
  { id: 'cari_materi', label: 'Cari Materi dengan AI', icon: Search },
  { id: 'video', label: 'Video Pembelajaran', icon: Video },
  { id: 'media', label: 'Galeri Media Ajar', icon: ImageIcon },
  { id: 'bank_cp', label: 'Bank CP dan TP', icon: Database },
  { id: 'dokumen_saya', label: 'Dokumen Saya', icon: FolderOpen },
  { id: 'template', label: 'Template Pembelajaran', icon: LayoutTemplate },
  { id: 'riwayat', label: 'Riwayat Aktivitas', icon: Clock },
  { id: 'pengaturan', label: 'Profil & Pengaturan AI', icon: Settings },
];

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [documents, setDocuments] = useState<LearningDocumentRecord[]>([]);
  const [userCpEntries, setUserCpEntries] = useState<CpEntryRecord[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAssetRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);

  const [activeNav, setActiveNav] = useState<NavSectionId>('dashboard');
  const [activeDocument, setActiveDocument] = useState<LearningDocumentRecord | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const autosaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadWorkspaceData = useCallback(async (u: User) => {
    if (!u.emailVerified) return;
    setLoadingWorkspace(true);
    try {
      await flushPendingSync(u.uid);

      let loadedProfile = await getTeacherProfile(u.uid);
      if (!loadedProfile) {
        let pending: { namaGuru?: string; jenjang?: any } = {};
        try {
          const raw = localStorage.getItem(`gc_pending_profile_${u.uid}`);
          if (raw) {
            pending = JSON.parse(raw);
            localStorage.removeItem(`gc_pending_profile_${u.uid}`);
          }
        } catch {
          // ignore
        }
        const initialProfile: TeacherProfile = {
          uid: u.uid,
          namaGuru: pending.namaGuru || u.displayName || 'Guru Indonesia',
          nip: '',
          namaSekolah: '',
          npsn: '',
          jenjang: pending.jenjang || 'SMP',
          kabupatenKota: '',
          provinsi: '',
          email: u.email || '',
          aiProvider: 'gemini',
        };
        await saveTeacherProfile(initialProfile);
        loadedProfile = initialProfile;
      }
      setProfile(loadedProfile);

      const [docs, cps, media, logs] = await Promise.all([
        listUserDocuments(u.uid),
        listUserCpEntries(u.uid),
        listMediaAssets(u.uid),
        listActivityLogs(u.uid),
      ]);
      setDocuments(docs);
      setUserCpEntries(cps);
      setMediaAssets(media);
      setActivityLogs(logs);
    } catch (err) {
      console.error('Gagal memuat ruang kerja:', err);
      setDocuments(loadDocsFromLocalCache(u.uid));
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user && user.emailVerified) {
      loadWorkspaceData(user);
    } else if (authReady && !user) {
      setProfile(null);
      setDocuments([]);
      setUserCpEntries([]);
      setMediaAssets([]);
      setActivityLogs([]);
      setActiveDocument(null);
    }
  }, [authReady, user, loadWorkspaceData]);

  // Auto-sync queued offline changes when internet returns
  useEffect(() => {
    const onOnline = async () => {
      if (!user || !user.emailVerified) return;
      const synced = await flushPendingSync(user.uid);
      if (synced > 0) {
        setSaveStatus('saved');
        const refreshed = await listUserDocuments(user.uid);
        setDocuments(refreshed);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [user]);

  const handleLogActivity = async (
    action: string,
    category: string,
    details = '',
    docId?: string,
    docTitle?: string
  ) => {
    if (!user) return;
    await logActivity(user.uid, action, category, details, docId, docTitle);
    const updatedLogs = await listActivityLogs(user.uid);
    setActivityLogs(updatedLogs);
  };

  const handlePersistNewDocument = async (docRecord: LearningDocumentRecord, summary: string) => {
    if (!user) return;
    setSaveStatus('saving');
    try {
      const saved = await saveLearningDocument(user.uid, docRecord, summary);
      setDocuments((prev) => [saved, ...prev.filter((d) => d.id !== saved.id)]);
      setSaveStatus('saved');
    } catch (err: any) {
      if (err?.message === 'OFFLINE_QUEUED') {
        setSaveStatus('offline');
        setDocuments((prev) => [docRecord, ...prev.filter((d) => d.id !== docRecord.id)]);
      } else {
        setSaveStatus('error');
        throw err;
      }
    }
  };

  // Debounced Cloud Autosave (>= 1200ms after stopping typing)
  const handleUpdateActiveDocument = (updated: LearningDocumentRecord) => {
    setActiveDocument(updated);
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    setSaveStatus('saving');

    if (autosaveTimerRef.current) {
      window.clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = window.setTimeout(async () => {
      if (!user) return;
      try {
        const saved = await saveLearningDocument(user.uid, updated, 'Penyimpanan otomatis editor');
        setDocuments((prev) => prev.map((d) => (d.id === saved.id ? saved : d)));
        setSaveStatus('saved');
      } catch (err: any) {
        if (err?.message === 'OFFLINE_QUEUED') {
          setSaveStatus('offline');
        } else {
          setSaveStatus('error');
        }
      }
    }, 1200);
  };

  const handleOpenDocumentInEditor = (docItem: LearningDocumentRecord) => {
    setActiveDocument(docItem);
    if (docItem.type === 'lkpd') setActiveNav('buat_lkpd');
    else if (docItem.type === 'modul_dan_lkpd') setActiveNav('buat_paket');
    else if (docItem.type === 'materi') setActiveNav('cari_materi');
    else setActiveNav('buat_modul');
  };

  const handleDuplicateDocument = async (docItem: LearningDocumentRecord) => {
    if (!user) return;
    const copy: LearningDocumentRecord = {
      ...docItem,
      id: makeSafeId('doc'),
      ownerId: user.uid,
      title: `${docItem.title} (Salinan)`,
      isTemplate: false,
      version: 1,
    };
    await handlePersistNewDocument(copy, 'Duplikasi dokumen');
    await handleLogActivity('Duplikasi Dokumen', docItem.type, copy.title, copy.id, copy.title);
  };

  const handleToggleStatus = async (docItem: LearningDocumentRecord, status: DocumentStatus) => {
    if (!user) return;
    const updated = { ...docItem, status };
    await saveLearningDocument(user.uid, updated, `Ubah status menjadi ${status}`);
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleToggleShare = async (docItem: LearningDocumentRecord) => {
    if (!user) return;
    const updated = { ...docItem, isShared: !docItem.isShared };
    await saveLearningDocument(user.uid, updated, updated.isShared ? 'Dokumen dibagikan' : 'Dokumen diprivatkan');
    setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  };

  const handleDeleteDocument = async (docId: string) => {
    await deleteLearningDocument(docId);
    setDocuments((prev) => prev.filter((d) => d.id !== docId));
    if (activeDocument?.id === docId) setActiveDocument(null);
    await handleLogActivity('Hapus Dokumen', 'dokumen', 'Penghapusan permanen dokumen');
  };

  const handleSaveAsTemplate = async (docItem: LearningDocumentRecord) => {
    if (!user) return;
    const tpl: LearningDocumentRecord = {
      ...docItem,
      id: makeSafeId('tpl'),
      ownerId: user.uid,
      title: `Template: ${docItem.title}`,
      isTemplate: true,
      version: 1,
    };
    await handlePersistNewDocument(tpl, 'Disimpan sebagai template pembelajaran');
    await handleLogActivity('Simpan Template', 'template', tpl.title, tpl.id, tpl.title);
  };

  const handleUsePresetTemplate = async (preset: LearningTemplatePreset) => {
    if (!user) return;
    const newDoc: LearningDocumentRecord = {
      ...preset.record,
      id: makeSafeId('doc'),
      ownerId: user.uid,
      isTemplate: false,
      content: {
        ...preset.record.content,
        input: {
          ...preset.record.content.input,
          namaGuru: profile?.namaGuru || 'Guru Mata Pelajaran',
          namaSekolah: profile?.namaSekolah || preset.record.paperConfig?.headerSchoolName || 'Satuan Pendidikan',
        },
      },
    };
    await handlePersistNewDocument(newDoc, `Dibuat dari template: ${preset.judul}`);
    handleOpenDocumentInEditor(newDoc);
  };

  const handleUseSavedTemplate = async (tpl: LearningDocumentRecord) => {
    if (!user) return;
    const newDoc: LearningDocumentRecord = {
      ...tpl,
      id: makeSafeId('doc'),
      ownerId: user.uid,
      title: tpl.title.replace(/^Template:\s*/i, ''),
      isTemplate: false,
      version: 1,
    };
    await handlePersistNewDocument(newDoc, 'Dibuat dari template pribadi');
    handleOpenDocumentInEditor(newDoc);
  };

  const attachMediaToActiveDoc = (target: 'modul' | 'lkpd', item: EmbeddedMediaItem) => {
    if (!activeDocument) return;
    if (target === 'modul' && activeDocument.content.modulAjar) {
      const nextModul = {
        ...activeDocument.content.modulAjar,
        mediaTersemat: [...(activeDocument.content.modulAjar.mediaTersemat || []), item],
      };
      handleUpdateActiveDocument({
        ...activeDocument,
        content: { ...activeDocument.content, modulAjar: nextModul },
      });
    } else if (target === 'lkpd' && activeDocument.content.lkpd) {
      const nextLkpd = {
        ...activeDocument.content.lkpd,
        mediaTersemat: [...(activeDocument.content.lkpd.mediaTersemat || []), item],
      };
      handleUpdateActiveDocument({
        ...activeDocument,
        content: { ...activeDocument.content, lkpd: nextLkpd },
      });
    }
  };

  const attachVideoToActiveDoc = (target: 'modul' | 'lkpd', video: VideoRecommendation) => {
    attachMediaToActiveDoc(target, {
      id: `vid_${video.id}_${Date.now()}`,
      type: 'video',
      title: video.title,
      url: video.url,
      caption: `${video.channel} — ${video.description}`,
      sourceAttribution: video.sourceLabel,
    });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-600">Menyiapkan ruang kerja GURU CERDAS AI...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5 text-center">
          <h2 className="text-xl font-bold text-slate-900">Verifikasi Email Diperlukan</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Kami telah mengirimkan tautan verifikasi ke <strong>{user.email}</strong>. Klik tautan pada email Anda untuk mengamankan ruang penyimpanan pribadi Anda, lalu muat ulang status.
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={async () => {
                await user.reload();
                if (auth.currentUser?.emailVerified) {
                  window.location.reload();
                }
              }}
              className="w-full py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Saya Sudah Verifikasi</span>
            </button>
            <button
              type="button"
              onClick={() => sendEmailVerification(user)}
              className="w-full py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg"
            >
              Kirim Ulang Email Verifikasi
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="text-xs text-slate-500 hover:text-slate-800 pt-2"
            >
              Keluar / Ganti Akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentNavLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label || 'Dashboard';
  const userTemplates = documents.filter((d) => d.isTemplate);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-700 flex items-center justify-center text-white shrink-0">
            <BookOpenCheck className="w-5 h-5" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
            GURU CERDAS AI
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  if (item.id === 'buat_modul' && activeDocument?.type !== 'modul_ajar') {
                    setActiveDocument(null);
                  } else if (item.id === 'buat_lkpd' && activeDocument?.type !== 'lkpd') {
                    setActiveDocument(null);
                  } else if (item.id === 'buat_paket' && activeDocument?.type !== 'modul_dan_lkpd') {
                    setActiveDocument(null);
                  }
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2">
          <div className="px-2 py-1">
            <p className="text-xs font-bold text-slate-900 truncate">{profile?.namaGuru || user.displayName}</p>
            <p className="text-[11px] text-slate-500 truncate">{profile?.namaSekolah || user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-10 border-r border-slate-200">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <span className="font-display font-bold text-base text-slate-900">GURU CERDAS AI</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold ${
                      isActive ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar Akun</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900"
              aria-label="Buka Menu Navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-bold text-slate-900 truncate">{currentNavLabel}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setAiDrawerOpen(true)}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <Bot className="w-4 h-4" />
              <span>AI Assistant</span>
            </button>
          </div>
        </header>

        {/* Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {loadingWorkspace ? (
            <div className="py-20 text-center space-y-2">
              <div className="w-7 h-7 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-slate-500">Memuat dokumen dan profil guru...</p>
            </div>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardView
                  profile={profile}
                  documents={documents}
                  onNavigate={setActiveNav}
                  onOpenDocument={handleOpenDocumentInEditor}
                />
              )}

              {(activeNav === 'buat_modul' || activeNav === 'buat_lkpd' || activeNav === 'buat_paket') && (
                <GeneratorWorkspace
                  mode={activeNav}
                  profile={profile}
                  uid={user.uid}
                  userCpEntries={userCpEntries}
                  activeDocument={activeDocument}
                  saveStatus={saveStatus}
                  onSetActiveDocument={setActiveDocument}
                  onPersistNewDocument={handlePersistNewDocument}
                  onUpdateDocument={handleUpdateActiveDocument}
                  onSaveAsTemplate={handleSaveAsTemplate}
                  onOpenMediaPicker={() => setActiveNav('media')}
                  onLogActivity={handleLogActivity}
                />
              )}

              {activeNav === 'cari_materi' && (
                <MateriSearchView
                  uid={user.uid}
                  defaultJenjang={profile?.jenjang || 'SMP'}
                  initialResult={activeDocument?.type === 'materi' ? activeDocument.content.materiResult : null}
                  onSaveMateriDocument={handlePersistNewDocument}
                  onLogActivity={handleLogActivity}
                />
              )}

              {activeNav === 'video' && (
                <VideoSearchView
                  defaultJenjang={profile?.jenjang || 'SMP'}
                  hasActiveModul={Boolean(activeDocument?.content.modulAjar)}
                  hasActiveLkpd={Boolean(activeDocument?.content.lkpd)}
                  onAttachVideoToModul={(v) => attachVideoToActiveDoc('modul', v)}
                  onAttachVideoToLkpd={(v) => attachVideoToActiveDoc('lkpd', v)}
                  onLogActivity={handleLogActivity}
                />
              )}

              {activeNav === 'media' && (
                <MediaGalleryView
                  uid={user.uid}
                  defaultJenjang={profile?.jenjang || 'SMP'}
                  mediaAssets={mediaAssets}
                  hasActiveModul={Boolean(activeDocument?.content.modulAjar)}
                  hasActiveLkpd={Boolean(activeDocument?.content.lkpd)}
                  onMediaListChange={setMediaAssets}
                  onAttachMediaToModul={(m) => attachMediaToActiveDoc('modul', m)}
                  onAttachMediaToLkpd={(m) => attachMediaToActiveDoc('lkpd', m)}
                  onLogActivity={handleLogActivity}
                />
              )}

              {activeNav === 'bank_cp' && (
                <CpBankView
                  uid={user.uid}
                  userCpEntries={userCpEntries}
                  aiProvider={profile?.aiProvider || 'gemini'}
                  onCpListChange={setUserCpEntries}
                  onLogActivity={handleLogActivity}
                />
              )}

              {activeNav === 'dokumen_saya' && (
                <MyDocumentsView
                  uid={user.uid}
                  documents={documents}
                  onOpenDocument={handleOpenDocumentInEditor}
                  onDuplicateDocument={handleDuplicateDocument}
                  onToggleStatus={handleToggleStatus}
                  onToggleShare={handleToggleShare}
                  onDeleteDocument={handleDeleteDocument}
                  onRefreshDocuments={async () => {
                    const docs = await listUserDocuments(user.uid);
                    setDocuments(docs);
                  }}
                />
              )}

              {activeNav === 'template' && (
                <TemplatesView
                  userTemplates={userTemplates}
                  onUsePresetTemplate={handleUsePresetTemplate}
                  onUseSavedTemplate={handleUseSavedTemplate}
                />
              )}

              {activeNav === 'riwayat' && <ActivityHistoryView logs={activityLogs} />}

              {activeNav === 'pengaturan' && profile && (
                <ProfileSettingsView
                  profile={profile}
                  onSaveProfile={async (updated) => {
                    await saveTeacherProfile(updated);
                    setProfile(updated);
                    await handleLogActivity('Perbarui Profil & Pengaturan', 'profil', updated.namaGuru);
                  }}
                />
              )}

              {/* Active Materi Document Quick Viewer if opened */}
              {activeDocument?.type === 'materi' &&
                activeNav !== 'dokumen_saya' &&
                activeNav !== 'dashboard' &&
                activeNav !== 'cari_materi' &&
                activeDocument.content.materiResult && (
                  <div className="mt-6">
                    <DocumentEditor
                      docRecord={activeDocument}
                      saveStatus={saveStatus}
                      uid={user.uid}
                      onChange={handleUpdateActiveDocument}
                      onSaveAsTemplate={handleSaveAsTemplate}
                    />
                  </div>
                )}
            </>
          )}
        </main>
      </div>

      {/* Contextual AI Assistant Drawer */}
      <AiAssistantDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        activeDocument={activeDocument}
        defaultProvider={profile?.aiProvider || 'gemini'}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
