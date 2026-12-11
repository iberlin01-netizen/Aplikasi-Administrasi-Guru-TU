import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  ActivityLogRecord,
  CpEntryRecord,
  LearningDocumentRecord,
  MediaAssetRecord,
  TeacherProfile,
} from '../types/curriculum';

const CACHE_PREFIX = 'gc_offline_cache_v1_';
const PENDING_SYNC_PREFIX = 'gc_pending_sync_v1_';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

// --- Offline Cache & Pending Sync Helpers ---
export function saveDocsToLocalCache(uid: string, docs: LearningDocumentRecord[]) {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${uid}`, JSON.stringify(docs));
  } catch {
    // Ignore quota errors on local cache
  }
}

export function loadDocsFromLocalCache(uid: string): LearningDocumentRecord[] {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${uid}`);
    return raw ? (JSON.parse(raw) as LearningDocumentRecord[]) : [];
  } catch {
    return [];
  }
}

export function queuePendingDocumentSync(uid: string, docRecord: LearningDocumentRecord, summary: string) {
  try {
    const raw = localStorage.getItem(`${PENDING_SYNC_PREFIX}${uid}`);
    const map: Record<string, { docRecord: LearningDocumentRecord; summary: string; queuedAt: number }> = raw
      ? JSON.parse(raw)
      : {};
    map[docRecord.id] = { docRecord, summary, queuedAt: Date.now() };
    localStorage.setItem(`${PENDING_SYNC_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export async function flushPendingSync(uid: string): Promise<number> {
  let syncedCount = 0;
  try {
    const raw = localStorage.getItem(`${PENDING_SYNC_PREFIX}${uid}`);
    if (!raw) return 0;
    const map: Record<string, { docRecord: LearningDocumentRecord; summary: string; queuedAt: number }> = JSON.parse(raw);
    const entries = Object.values(map);
    if (entries.length === 0) return 0;

    for (const item of entries) {
      await saveLearningDocument(uid, item.docRecord, `${item.summary} (Sinkronisasi otomatis)`, true);
      delete map[item.docRecord.id];
      syncedCount += 1;
    }
    localStorage.setItem(`${PENDING_SYNC_PREFIX}${uid}`, JSON.stringify(map));
  } catch {
    // Keep remaining in queue
  }
  return syncedCount;
}

// --- Teacher Profile ---
export async function getTeacherProfile(uid: string): Promise<TeacherProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as TeacherProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveTeacherProfile(profile: TeacherProfile): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    const existingSnap = await getDoc(doc(db, 'users', profile.uid));
    const payload = {
      uid: profile.uid,
      namaGuru: (profile.namaGuru || 'Guru Indonesia').slice(0, 120),
      nip: (profile.nip || '').slice(0, 40),
      namaSekolah: (profile.namaSekolah || '').slice(0, 160),
      npsn: (profile.npsn || '').slice(0, 20),
      jenjang: profile.jenjang || 'SMP',
      kabupatenKota: (profile.kabupatenKota || '').slice(0, 100),
      provinsi: (profile.provinsi || '').slice(0, 100),
      email: (profile.email || '').slice(0, 160),
      aiProvider: profile.aiProvider || 'gemini',
      updatedAt: serverTimestamp(),
      createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
    };
    await setDoc(doc(db, 'users', profile.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Learning Documents ---
export async function listUserDocuments(uid: string): Promise<LearningDocumentRecord[]> {
  const path = 'documents';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    const docs = snap.docs.map((d) => ({ ...(d.data() as LearningDocumentRecord), id: d.id }));
    saveDocsToLocalCache(uid, docs);
    return docs;
  } catch (error) {
    if (!navigator.onLine) {
      return loadDocsFromLocalCache(uid);
    }
    // If composite index is not yet built on first query, fallback to unordered query scoped by ownerId
    try {
      const fallbackQ = query(collection(db, path), where('ownerId', '==', uid), limit(100));
      const snap = await getDocs(fallbackQ);
      const docs = snap.docs.map((d) => ({ ...(d.data() as LearningDocumentRecord), id: d.id }));
      docs.sort((a, b) => {
        const ta = (a.updatedAt as any)?.toMillis ? (a.updatedAt as any).toMillis() : 0;
        const tb = (b.updatedAt as any)?.toMillis ? (b.updatedAt as any).toMillis() : 0;
        return tb - ta;
      });
      saveDocsToLocalCache(uid, docs);
      return docs;
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function saveLearningDocument(
  uid: string,
  docRecord: LearningDocumentRecord,
  revisionSummary = 'Pembaruan dokumen',
  skipRevisionLog = false
): Promise<LearningDocumentRecord> {
  const safeId = docRecord.id || makeSafeId('doc');
  const docPath = `documents/${safeId}`;

  if (!navigator.onLine) {
    queuePendingDocumentSync(uid, { ...docRecord, id: safeId }, revisionSummary);
    throw new Error('OFFLINE_QUEUED');
  }

  try {
    const docRef = doc(db, 'documents', safeId);
    const existingSnap = await getDoc(docRef);
    const nextVersion = existingSnap.exists() ? Number(existingSnap.data().version || 1) + 1 : 1;

    const sanitizedPayload = {
      id: safeId,
      ownerId: uid,
      type: docRecord.type,
      title: (docRecord.title || 'Dokumen Tanpa Judul').slice(0, 240),
      jenjang: docRecord.jenjang,
      fase: docRecord.fase,
      kelas: (docRecord.kelas || '').slice(0, 40),
      semester: (docRecord.semester || '').slice(0, 40),
      tahunAjaran: (docRecord.tahunAjaran || '').slice(0, 30),
      mataPelajaran: (docRecord.mataPelajaran || 'Umum').slice(0, 120),
      topik: (docRecord.topik || '').slice(0, 240),
      status: docRecord.status || 'draft',
      isTemplate: Boolean(docRecord.isTemplate),
      isShared: Boolean(docRecord.isShared),
      version: nextVersion,
      content: docRecord.content,
      paperConfig: docRecord.paperConfig || {
        size: 'A4',
        orientation: 'portrait',
        marginMm: 20,
        showPageNumbers: true,
      },
      createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      const { id: _id, ownerId: _ownerId, createdAt: _createdAt, ...updateFields } = sanitizedPayload;
      await updateDoc(docRef, updateFields);
    } else {
      await setDoc(docRef, sanitizedPayload);
    }

    if (!skipRevisionLog) {
      const revId = makeSafeId('rev');
      try {
        await setDoc(doc(db, 'documents', safeId, 'revisions', revId), {
          id: revId,
          ownerId: uid,
          documentId: safeId,
          version: nextVersion,
          summary: revisionSummary.slice(0, 300),
          snapshotTitle: sanitizedPayload.title,
          createdAt: serverTimestamp(),
        });
      } catch (revErr) {
        console.warn('Gagal menulis riwayat revisi:', revErr);
      }
    }

    return {
      ...docRecord,
      id: safeId,
      ownerId: uid,
      version: nextVersion,
    };
  } catch (error) {
    if (!navigator.onLine) {
      queuePendingDocumentSync(uid, { ...docRecord, id: safeId }, revisionSummary);
      throw new Error('OFFLINE_QUEUED');
    }
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteLearningDocument(docId: string): Promise<void> {
  const path = `documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listDocumentRevisions(docId: string) {
  const path = `documents/${docId}/revisions`;
  try {
    const q = query(collection(db, 'documents', docId, 'revisions'), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data())
      .sort((a, b) => Number(b.version || 0) - Number(a.version || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// --- CP Bank ---
export async function listUserCpEntries(uid: string): Promise<CpEntryRecord[]> {
  const path = 'cpBank';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as CpEntryRecord), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCpEntry(uid: string, entry: CpEntryRecord): Promise<CpEntryRecord> {
  const safeId = entry.id || makeSafeId('cp');
  const path = `cpBank/${safeId}`;
  try {
    const refDoc = doc(db, 'cpBank', safeId);
    const existing = await getDoc(refDoc);
    const payload = {
      id: safeId,
      ownerId: uid,
      isOfficial: false,
      jenjang: entry.jenjang,
      fase: entry.fase,
      mataPelajaran: entry.mataPelajaran.slice(0, 120),
      elemen: (entry.elemen || entry.mataPelajaran).slice(0, 160),
      kodeCp: (entry.kodeCp || 'CP-GURU').slice(0, 60),
      bunyiCp: entry.bunyiCp.slice(0, 4000),
      sumberDokumen: (entry.sumberDokumen || 'Dokumen CP Guru').slice(0, 240),
      tahun: (entry.tahun || '2025').slice(0, 20),
      statusVerifikasi: entry.statusVerifikasi === 'terverifikasi' ? 'unggah_guru' : entry.statusVerifikasi,
      tujuanPembelajaran: (entry.tujuanPembelajaran || []).slice(0, 25),
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      const { id: _i, ownerId: _o, isOfficial: _f, createdAt: _c, ...updateData } = payload;
      await updateDoc(refDoc, updateData);
    } else {
      await setDoc(refDoc, payload);
    }
    return { ...entry, id: safeId, ownerId: uid, isOfficial: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCpEntry(cpId: string): Promise<void> {
  const path = `cpBank/${cpId}`;
  try {
    await deleteDoc(doc(db, 'cpBank', cpId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Media Assets & Firebase Storage ---
export async function uploadMediaFileToStorage(
  uid: string,
  file: File,
  folder: 'media' | 'logos' | 'cp_docs' = 'media'
): Promise<string> {
  const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `users/${uid}/${folder}/${Date.now()}_${cleanName}`);
  const snapshot = await uploadBytes(storageRef, file);
  return await getDownloadURL(snapshot.ref);
}

export async function listMediaAssets(uid: string): Promise<MediaAssetRecord[]> {
  const path = 'mediaAssets';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as MediaAssetRecord), id: d.id }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMediaAsset(uid: string, asset: Omit<MediaAssetRecord, 'id' | 'ownerId' | 'createdAt'>): Promise<MediaAssetRecord> {
  const safeId = makeSafeId('med');
  const path = `mediaAssets/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerId: uid,
      title: (asset.title || 'Media Pembelajaran').slice(0, 200),
      category: asset.category,
      sourceType: asset.sourceType,
      storageUrl: (asset.storageUrl || '').slice(0, 1000),
      caption: (asset.caption || '').slice(0, 500),
      sourceAttribution: (asset.sourceAttribution || '').slice(0, 300),
      jenjang: (asset.jenjang || '').slice(0, 20),
      mataPelajaran: (asset.mataPelajaran || '').slice(0, 120),
      createdAt: serverTimestamp(),
    };
    if (asset.svgContent) {
      payload.svgContent = asset.svgContent.slice(0, 50000);
    }
    await setDoc(doc(db, 'mediaAssets', safeId), payload);
    return { ...asset, id: safeId, ownerId: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMediaAsset(assetId: string): Promise<void> {
  const path = `mediaAssets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'mediaAssets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Activity Logs ---
export async function listActivityLogs(uid: string): Promise<ActivityLogRecord[]> {
  const path = 'activityLogs';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    const logs = snap.docs.map((d) => ({ ...(d.data() as ActivityLogRecord), id: d.id }));
    logs.sort((a, b) => {
      const ta = (a.createdAt as any)?.toMillis ? (a.createdAt as any).toMillis() : 0;
      const tb = (b.createdAt as any)?.toMillis ? (b.createdAt as any).toMillis() : 0;
      return tb - ta;
    });
    return logs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function logActivity(
  uid: string,
  action: string,
  category: string,
  details = '',
  documentId?: string,
  documentTitle?: string
): Promise<void> {
  const safeId = makeSafeId('act');
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerId: uid,
      action: action.slice(0, 120),
      category: category.slice(0, 60),
      details: details.slice(0, 500),
      createdAt: serverTimestamp(),
    };
    if (documentId) payload.documentId = documentId.slice(0, 128);
    if (documentTitle) payload.documentTitle = documentTitle.slice(0, 240);
    await setDoc(doc(db, 'activityLogs', safeId), payload);
  } catch (error) {
    console.warn('Activity log skipped:', error);
  }
}

// --- Backup & Restore ---
export async function exportUserBackupData(uid: string) {
  const [profile, documents, cpEntries, mediaAssets] = await Promise.all([
    getTeacherProfile(uid),
    listUserDocuments(uid),
    listUserCpEntries(uid),
    listMediaAssets(uid),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    app: 'GURU CERDAS AI',
    profile,
    documents,
    cpEntries,
    mediaAssets,
  };
}

export async function restoreUserBackupData(uid: string, rawJson: string): Promise<{ restoredDocs: number; restoredCp: number }> {
  const parsed = JSON.parse(rawJson);
  let restoredDocs = 0;
  let restoredCp = 0;

  if (Array.isArray(parsed?.documents)) {
    for (const d of parsed.documents.slice(0, 50)) {
      if (d?.title && d?.content) {
        const newId = makeSafeId('doc');
        await saveLearningDocument(
          uid,
          {
            ...d,
            id: newId,
            ownerId: uid,
          },
          'Pemulihan dari cadangan JSON'
        );
        restoredDocs += 1;
      }
    }
  }

  if (Array.isArray(parsed?.cpEntries)) {
    for (const cp of parsed.cpEntries.slice(0, 30)) {
      if (cp?.bunyiCp && cp?.mataPelajaran) {
        await saveCpEntry(uid, {
          ...cp,
          id: makeSafeId('cp'),
          ownerId: uid,
          isOfficial: false,
        });
        restoredCp += 1;
      }
    }
  }

  return { restoredDocs, restoredCp };
}
