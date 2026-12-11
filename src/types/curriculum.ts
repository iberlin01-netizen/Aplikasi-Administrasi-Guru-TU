export type Jenjang = 'PAUD' | 'SD' | 'SMP' | 'SMA' | 'SMK';
export type Fase = 'Fondasi' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type AiProvider = 'gemini' | 'openai';
export type DocumentType = 'modul_ajar' | 'lkpd' | 'modul_dan_lkpd' | 'materi';
export type DocumentStatus = 'draft' | 'final' | 'archived';
export type PaperSize = 'A4' | 'F4';
export type PaperOrientation = 'portrait' | 'landscape';

export interface TeacherProfile {
  uid: string;
  namaGuru: string;
  nip?: string;
  namaSekolah?: string;
  npsn?: string;
  jenjang: Jenjang;
  kabupatenKota?: string;
  provinsi?: string;
  email: string;
  aiProvider: AiProvider;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaperConfig {
  size: PaperSize;
  orientation: PaperOrientation;
  marginMm: number;
  schoolLogoUrl?: string;
  showPageNumbers: boolean;
  headerSchoolName?: string;
}

export interface LearningInput {
  jenjang: Jenjang;
  fase: Fase;
  kelas: string;
  semester: string;
  tahunAjaran: string;
  mataPelajaran: string;
  topik: string;
  alokasiWaktu: string;
  jumlahPertemuan: number;
  modelPembelajaran: string;
  pendekatanPembelajaran: string;
  karakteristikPesertaDidik: string;
  saranaPrasarana: string;
  jumlahPesertaDidik: number;
  kondisiLingkunganSekolah: string;
  namaGuru?: string;
  namaSekolah?: string;
  cpMode: 'bank' | 'manual' | 'upload' | 'ai_search';
  cpTeks: string;
  cpSumber: string;
  cpTahun: string;
  cpStatusVerifikasi: 'terverifikasi' | 'unggah_guru' | 'referensi_ai';
  tujuanPembelajaran: string[];
}

export interface EmbeddedMediaItem {
  id: string;
  type: 'image' | 'svg' | 'video';
  title: string;
  url: string;
  svgContent?: string;
  caption?: string;
  sourceAttribution?: string;
  widthPercent?: number;
  align?: 'left' | 'center' | 'right';
}

export interface ModulLangkahPertemuan {
  pertemuanKe: number;
  fokusTopik: string;
  pendahuluan: {
    salamPembukaan: string;
    apersepsi: string;
    motivasi: string;
    penyampaianTujuan: string;
  };
  inti: {
    memahami: string;
    mengaplikasi: string;
    merefleksi: string;
    aktivitasPesertaDidik: string;
    aktivitasGuru: string;
    penggunaanMedia: string;
    integrasiDigital: string;
  };
  penutup: {
    kesimpulan: string;
    refleksi: string;
    umpanBalik: string;
    tindakLanjut: string;
  };
}

export interface RubrikKriteria {
  aspek: string;
  skor4: string;
  skor3: string;
  skor2: string;
  skor1: string;
}

export interface ModulAjarContent {
  identitasModul: {
    penyusun: string;
    instansi: string;
    tahunPenyusunan: string;
    jenjang: string;
    fase: string;
    kelas: string;
    semester: string;
    mataPelajaran: string;
    topik: string;
    alokasiWaktu: string;
    jumlahPertemuan: number;
  };
  identifikasiKesiapanPesertaDidik: string;
  karakteristikMateri: string;
  dimensiProfilLulusan: string[];
  capaianPembelajaran: string;
  sumberCp: string;
  tujuanPembelajaran: string[];
  alurTujuanPembelajaran: string[];
  pemahamanBermakna: string;
  pertanyaanPemantik: string[];
  materiPembelajaran: string;
  pembelajaranMendalam: {
    prinsipBerkesadaran: string;
    prinsipBermakna: string;
    prinsipMenggembirakan: string;
    praktikPedagogis: string;
    kemitraanPembelajaran: string;
    lingkunganPembelajaran: string;
    pemanfaatanDigital: string;
  };
  modelDanMetode: string;
  saranaPrasarana: string;
  mediaDanSumberBelajar: string;
  langkahPembelajaran: ModulLangkahPertemuan[];
  asesmenDiagnostik: string;
  asesmenFormatif: string;
  asesmenSumatif: string;
  instrumenDanRubrik: RubrikKriteria[];
  pengayaan: string;
  remedial: string;
  refleksiGuru: string[];
  refleksiPesertaDidik: string[];
  glosarium: Array<{ istilah: string; definisi: string }>;
  daftarPustaka: string[];
  mediaTersemat?: EmbeddedMediaItem[];
  customSections?: Array<{ id: string; title: string; body: string }>;
}

export interface LkpdSoalItem {
  nomor: number;
  jenis:
    | 'Pilihan Ganda'
    | 'Pilihan Ganda Kompleks'
    | 'Benar/Salah'
    | 'Menjodohkan'
    | 'Isian Singkat'
    | 'Uraian'
    | 'Studi Kasus'
    | 'Soal HOTS';
  pertanyaan: string;
  opsi?: string[];
  pasanganKanan?: string[];
  ruangJawabanBaris?: number;
  kunciJawabanSingkat?: string;
}

export interface LkpdContent {
  judulLkpd: string;
  identitasPesertaDidik: {
    labelNama: string;
    labelKelas: string;
    labelKelompok: string;
    labelTanggal: string;
  };
  mataPelajaran: string;
  kelasDanFase: string;
  materiPembelajaran: string;
  tujuanPembelajaran: string[];
  petunjukPengerjaan: string[];
  alatDanBahan: string[];
  ringkasanMateri: string;
  catatanIlustrasiPendukung: string;
  catatanVideoPembelajaran: string;
  aktivitasPesertaDidik: string;
  langkahKegiatan: string[];
  tabelKerja: {
    judulTabel: string;
    kolom: string[];
    jumlahBarisKosong: number;
  };
  pertanyaanPemahaman: string[];
  soalLatihan: LkpdSoalItem[];
  tugasProyek: string;
  kesimpulan: string;
  refleksi: string[];
  penilaian: string;
  rubrikPenilaian: RubrikKriteria[];
  mediaTersemat?: EmbeddedMediaItem[];
  customSections?: Array<{ id: string; title: string; body: string }>;
}

export interface DocumentPayload {
  input: LearningInput;
  modulAjar?: ModulAjarContent;
  lkpd?: LkpdContent;
  materiResult?: MateriSearchResult;
}

export interface LearningDocumentRecord {
  id: string;
  ownerId: string;
  type: DocumentType;
  title: string;
  jenjang: Jenjang;
  fase: Fase;
  kelas: string;
  semester: string;
  tahunAjaran: string;
  mataPelajaran: string;
  topik: string;
  status: DocumentStatus;
  isTemplate: boolean;
  isShared: boolean;
  version: number;
  content: DocumentPayload;
  paperConfig: PaperConfig;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CpEntryRecord {
  id: string;
  ownerId: string;
  isOfficial: boolean;
  jenjang: Jenjang;
  fase: Fase;
  mataPelajaran: string;
  elemen: string;
  kodeCp?: string;
  bunyiCp: string;
  sumberDokumen: string;
  tahun: string;
  statusVerifikasi: 'terverifikasi' | 'unggah_guru' | 'referensi_ai';
  tujuanPembelajaran: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroundedSource {
  title: string;
  url: string;
  domain?: string;
}

export interface MateriSearchResult {
  topik: string;
  jenjang: string;
  mataPelajaran: string;
  penjelasanMateri: string;
  rangkuman: string[];
  contohKehidupanSehariHari: string[];
  contohPenerapan: string[];
  bahanBacaanSiswa: string;
  outlinePresentasi: Array<{ slide: number; judul: string; poin: string[] }>;
  kaitanCpTp: string;
  materiTambahan: string[];
  sumberTerverifikasi: GroundedSource[];
  catatanVerifikasi: string;
  tanggalAkses: string;
}

export interface VideoRecommendation {
  id: string;
  title: string;
  channel: string;
  description: string;
  url: string;
  youtubeId?: string;
  thumbnailUrl?: string;
  verified: boolean;
  sourceLabel: string;
}

export interface MediaAssetRecord {
  id: string;
  ownerId: string;
  title: string;
  category: 'ilustrasi' | 'diagram' | 'infografis' | 'foto' | 'poster' | 'logo_sekolah' | 'video';
  sourceType: 'upload' | 'ai_svg' | 'preset' | 'web';
  storageUrl: string;
  svgContent?: string;
  caption?: string;
  sourceAttribution?: string;
  jenjang?: string;
  mataPelajaran?: string;
  createdAt?: unknown;
}

export interface ActivityLogRecord {
  id: string;
  ownerId: string;
  action: string;
  documentId?: string;
  documentTitle?: string;
  category: string;
  details?: string;
  createdAt?: unknown;
}
