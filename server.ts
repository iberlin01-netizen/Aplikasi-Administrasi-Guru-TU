import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import mammoth from 'mammoth';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// Load Firebase client config (public project API key used only to verify Firebase ID tokens via Identity Toolkit)
let firebaseApiKey = '';
try {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    firebaseApiKey = parsed.apiKey || '';
  }
} catch {
  firebaseApiKey = '';
}

let cachedAiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  user?: VerifiedUser;
}

// Short-lived token verification cache (5 minutes)
const tokenCache = new Map<string, { user: VerifiedUser; expiresAt: number }>();

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser | null> {
  if (!idToken || !firebaseApiKey) return null;
  const cached = tokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const account = data.users?.[0];
    if (!account?.localId) return null;
    const verified: VerifiedUser = {
      uid: account.localId,
      email: account.email || '',
      emailVerified: Boolean(account.emailVerified),
    };
    if (tokenCache.size > 500) {
      tokenCache.clear();
    }
    tokenCache.set(idToken, { user: verified, expiresAt: Date.now() + 5 * 60 * 1000 });
    return verified;
  } catch {
    return null;
  }
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Sesi login diperlukan. Silakan masuk dengan akun guru Anda.' });
    return;
  }
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: 'Token sesi tidak valid atau kedaluwarsa. Silakan login ulang.' });
    return;
  }
  req.user = user;
  next();
}

function extractGroundingSources(response: any): Array<{ title: string; url: string; domain?: string }> {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; url: string; domain?: string }> = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (typeof uri === 'string' && uri.startsWith('http') && !seen.has(uri)) {
      seen.add(uri);
      let domain = '';
      try {
        domain = new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        domain = '';
      }
      sources.push({
        title: typeof title === 'string' && title.trim() ? title.trim() : domain || uri,
        url: uri,
        domain,
      });
    }
  }
  return sources;
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  let cleaned = raw.trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

async function callOpenAI(prompt: string, systemInstruction: string, jsonMode = false): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_NOT_CONFIGURED');
  }
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: prompt },
      ],
      ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errText}`);
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content || '';
}

function sanitizeSvg(svg: string): string {
  return svg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/on\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '');
}

function extractYoutubeId(url: string): string | undefined {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '').trim();
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : undefined;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/');
      const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts');
      if (embedIdx !== -1 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

// --- API Routes ---

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'guru-cerdas-ai' });
});

app.get('/api/ai/status', (_req, res) => {
  res.json({
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0),
    primaryModel: 'Gemini AI',
    alternativeModel: 'ChatGPT / OpenAI',
  });
});

// 1. Parse uploaded CP document (PDF, DOCX, TXT)
app.post('/api/ai/parse-cp-file', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { fileName, mimeType, base64Data, jenjang, fase, mataPelajaran } = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      jenjang?: string;
      fase?: string;
      mataPelajaran?: string;
    };

    if (!base64Data || !fileName) {
      res.status(400).json({ error: 'File dokumen CP wajib diunggah.' });
      return;
    }

    const buffer = Buffer.from(base64Data, 'base64');
    let extractedText = '';

    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      fileName.toLowerCase().endsWith('.docx')
    ) {
      const result = await mammoth.extractRawText({ buffer });
      extractedText = result.value;
    } else if (mimeType === 'text/plain' || fileName.toLowerCase().endsWith('.txt')) {
      extractedText = buffer.toString('utf8');
    } else if (mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')) {
      const ai = getGeminiClient();
      const pdfResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType: 'application/pdf', data: base64Data } },
            {
              text: `Ekstrak teks Capaian Pembelajaran (CP) yang relevan untuk Jenjang ${jenjang || '-'}, Fase ${fase || '-'}, Mata Pelajaran ${mataPelajaran || '-'} dari dokumen ini secara akurat tanpa mengarang tambahan. Kembalikan dalam Bahasa Indonesia yang rapi.`,
            },
          ],
        },
      });
      extractedText = pdfResp.text || '';
    } else {
      res.status(400).json({ error: 'Format file belum didukung. Gunakan PDF, DOCX, atau TXT.' });
      return;
    }

    res.json({
      fileName,
      extractedText: extractedText.slice(0, 12000),
      statusVerifikasi: 'unggah_guru',
    });
  } catch (err: any) {
    console.error('parse-cp-file error:', err);
    res.status(500).json({ error: err?.message || 'Gagal membaca dokumen CP.' });
  }
});

// 2. Search or Analyze CP & Generate TP + ATP
app.post('/api/ai/analyze-cp', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      mode,
      jenjang,
      fase,
      kelas,
      mataPelajaran,
      topik,
      cpTeks,
      provider = 'gemini',
    } = req.body as {
      mode: 'search_cp' | 'analyze_tp';
      jenjang: string;
      fase: string;
      kelas: string;
      mataPelajaran: string;
      topik: string;
      cpTeks?: string;
      provider?: 'gemini' | 'openai';
    };

    if (!jenjang || !fase || !mataPelajaran) {
      res.status(400).json({ error: 'Jenjang, Fase, dan Mata Pelajaran wajib diisi.' });
      return;
    }

    if (mode === 'search_cp') {
      const searchPrompt = `Carikan referensi resmi Capaian Pembelajaran (CP) Kurikulum Merdeka / Kemendikdasmen / BSKAP terbaru di Indonesia untuk:
- Jenjang: ${jenjang}
- Fase: ${fase}
- Mata Pelajaran: ${mataPelajaran}
- Topik/Materi: ${topik || 'Umum'}

ATURAN KETAT:
1. Gunakan penelusuran web untuk menemukan sumber resmi pemerintah (kemdikbud.go.id, kemendikdasmen.go.id, kurikulum.kemdikbud.go.id, bskap, atau regulasi resmi CP seperti Keputusan Kepala BSKAP No. 032/H/KR/2024 atau pembaruannya).
2. JANGAN mengarang CP sebagai CP resmi jika teks resmi tidak ditemukan di sumber. Jika hanya menemukan ringkasan atau konteks terkait, nyatakan dengan jujur statusnya.
3. Jawab dalam format JSON valid dengan struktur:
{
  "elemen": "string",
  "kodeCp": "string",
  "bunyiCp": "string",
  "sumberDokumen": "string",
  "tahun": "string",
  "ditemukanResmi": boolean,
  "catatanVerifikasi": "string"
}`;

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: searchPrompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const sources = extractGroundingSources(response);
      const parsed = parseJsonSafe(response.text, {
        elemen: mataPelajaran,
        kodeCp: `CP-${jenjang}-${fase}`,
        bunyiCp: response.text || '',
        sumberDokumen: sources[0]?.title || 'Hasil Penelusuran Web',
        tahun: '2024/2025',
        ditemukanResmi: sources.some((s) => /kemdikbud|kemendikdasmen|bskap/i.test(s.url)),
        catatanVerifikasi: 'Harap verifikasi kembali kesesuaian redaksi CP dengan salinan resmi BSKAP sekolah Anda.',
      });

      res.json({
        ...parsed,
        statusVerifikasi: parsed.ditemukanResmi ? 'terverifikasi' : 'referensi_ai',
        sources,
      });
      return;
    }

    // mode === 'analyze_tp'
    if (!cpTeks || cpTeks.trim().length < 10) {
      res.status(400).json({ error: 'Bunyi Capaian Pembelajaran (CP) wajib diisi untuk dianalisis.' });
      return;
    }

    const tpPrompt = `Anda adalah pakar kurikulum Indonesia dan Pembelajaran Mendalam (Deep Learning).
Analisislah Capaian Pembelajaran (CP) berikut untuk menghasilkan Tujuan Pembelajaran (TP) dan Alur Tujuan Pembelajaran (ATP) yang tajam, terukur, dan kontekstual.

Data Pembelajaran:
- Jenjang: ${jenjang} | Fase: ${fase} | Kelas: ${kelas || '-'}
- Mata Pelajaran: ${mataPelajaran}
- Topik/Materi: ${topik || '-'}
- Bunyi CP: """${cpTeks}"""

Ketentuan penyusunan TP & ATP:
1. Setiap TP harus memuat Kompetensi (Kata Kerja Operasional Taksonomi Bloom revisi Anderson yang sesuai tingkat perkembangan fase ${fase}) + Lingkup Materi + Konteks/Kondisi.
2. Urutkan menjadi Alur Tujuan Pembelajaran (ATP) secara logis dari konsep dasar/memahami menuju aplikasi dan refleksi mendalam.
3. Susun 4 hingga 6 TP yang fokus pada topik "${topik || mataPelajaran}".
4. Berikan analisis singkat kompetensi & lingkup materi dari CP tersebut.

Kembalikan HANYA JSON valid dengan struktur:
{
  "analisisKompetensi": "string",
  "analisisLingkupMateri": "string",
  "tujuanPembelajaran": ["TP 1...", "TP 2..."],
  "alurTujuanPembelajaran": ["Alur 1...", "Alur 2..."]
}`;

    if (provider === 'openai') {
      const raw = await callOpenAI(
        tpPrompt,
        'Anda adalah ahli kurikulum Indonesia yang menyusun TP dan ATP dalam Bahasa Indonesia baku dalam format JSON valid.',
        true
      );
      const parsed = parseJsonSafe(raw, {
        analisisKompetensi: '',
        analisisLingkupMateri: '',
        tujuanPembelajaran: [],
        alurTujuanPembelajaran: [],
      });
      res.json(parsed);
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: tpPrompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            analisisKompetensi: { type: Type.STRING },
            analisisLingkupMateri: { type: Type.STRING },
            tujuanPembelajaran: { type: Type.ARRAY, items: { type: Type.STRING } },
            alurTujuanPembelajaran: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['analisisKompetensi', 'analisisLingkupMateri', 'tujuanPembelajaran', 'alurTujuanPembelajaran'],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, {
      analisisKompetensi: '',
      analisisLingkupMateri: '',
      tujuanPembelajaran: [],
      alurTujuanPembelajaran: [],
    });
    res.json(parsed);
  } catch (err: any) {
    console.error('analyze-cp error:', err);
    if (err?.message === 'OPENAI_NOT_CONFIGURED') {
      res.status(400).json({
        error: 'OPENAI_NOT_CONFIGURED',
        message: 'API Key OpenAI belum dikonfigurasi di server. Tambahkan OPENAI_API_KEY di panel Secrets atau gunakan Gemini AI.',
      });
      return;
    }
    res.status(500).json({ error: err?.message || 'Gagal menganalisis CP dan TP.' });
  }
});

// 3. Generate Full Modul Ajar (Pendekatan Pembelajaran Mendalam)
app.post('/api/ai/generate-modul', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { input, provider = 'gemini' } = req.body as { input: any; provider?: 'gemini' | 'openai' };
    if (!input?.jenjang || !input?.mataPelajaran || !input?.topik) {
      res.status(400).json({ error: 'Jenjang, Mata Pelajaran, dan Topik Pembelajaran wajib diisi.' });
      return;
    }

    const prompt = `Susunlah MODUL AJAR lengkap, sistematis, dan siap pakai di kelas sesuai kebijakan pendidikan Indonesia dan pendekatan PEMBELAJARAN MENDALAM (Deep Learning).

DATA INPUT GURU:
- Penyusun / Guru: ${input.namaGuru || 'Guru Mata Pelajaran'}
- Sekolah / Instansi: ${input.namaSekolah || 'Satuan Pendidikan'}
- Jenjang: ${input.jenjang} | Fase: ${input.fase} | Kelas: ${input.kelas}
- Semester: ${input.semester} | Tahun Ajaran: ${input.tahunAjaran}
- Mata Pelajaran: ${input.mataPelajaran}
- Topik / Materi: ${input.topik}
- Alokasi Waktu: ${input.alokasiWaktu} | Jumlah Pertemuan: ${input.jumlahPertemuan}
- Model Pembelajaran: ${input.modelPembelajaran}
- Pendekatan: ${input.pendekatanPembelajaran}
- Karakteristik Peserta Didik: ${input.karakteristikPesertaDidik}
- Sarana dan Prasarana: ${input.saranaPrasarana}
- Jumlah Peserta Didik: ${input.jumlahPesertaDidik}
- Kondisi Lingkungan Sekolah: ${input.kondisiLingkunganSekolah}
- Capaian Pembelajaran (CP): ${input.cpTeks}
- Sumber CP: ${input.cpSumber} (${input.cpTahun})
- Tujuan Pembelajaran (TP): ${JSON.stringify(input.tujuanPembelajaran || [])}

WAJIB TERAPKAN PENDEKATAN PEMBELAJARAN MENDALAM SECARA NYATA (bukan sekadar menyebut istilah):
1. Tiga Prinsip: Berkesadaran (Mindful Learning), Bermakna (Meaningful Learning), Menggembirakan (Joyful Learning) harus tercermin konkret dalam skenario kegiatan.
2. Pengalaman Belajar: Memahami, Mengaplikasi, Merefleksi harus dijabarkan langkah demi langkah untuk setiap pertemuan (maksimal ${Math.min(Number(input.jumlahPertemuan) || 1, 4)} pertemuan terperinci).
3. Kerangka Pembelajaran Mendalam: Praktik Pedagogis, Kemitraan Pembelajaran, Lingkungan Pembelajaran, Pemanfaatan Digital.
4. Dimensi Profil Lulusan (8 dimensi kerangka Pembelajaran Mendalam: Keimanan & Ketakwaan, Kewargaan, Penalaran Kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi — pilih yang paling relevan dan jelaskan kaitannya).
5. Hindari kalimat klise, isi berulang, atau template kosong. Semua bagian harus kaya materi nyata sesuai jenjang ${input.jenjang}.

Kembalikan HANYA JSON valid sesuai struktur persis berikut:
{
  "identitasModul": {
    "penyusun": "string",
    "instansi": "string",
    "tahunPenyusunan": "string",
    "jenjang": "string",
    "fase": "string",
    "kelas": "string",
    "semester": "string",
    "mataPelajaran": "string",
    "topik": "string",
    "alokasiWaktu": "string",
    "jumlahPertemuan": number
  },
  "identifikasiKesiapanPesertaDidik": "string",
  "karakteristikMateri": "string",
  "dimensiProfilLulusan": ["string"],
  "capaianPembelajaran": "string",
  "sumberCp": "string",
  "tujuanPembelajaran": ["string"],
  "alurTujuanPembelajaran": ["string"],
  "pemahamanBermakna": "string",
  "pertanyaanPemantik": ["string"],
  "materiPembelajaran": "string (ringkasan konsep inti & uraian materi siap ajar)",
  "pembelajaranMendalam": {
    "prinsipBerkesadaran": "string",
    "prinsipBermakna": "string",
    "prinsipMenggembirakan": "string",
    "praktikPedagogis": "string",
    "kemitraanPembelajaran": "string",
    "lingkunganPembelajaran": "string",
    "pemanfaatanDigital": "string"
  },
  "modelDanMetode": "string",
  "saranaPrasarana": "string",
  "mediaDanSumberBelajar": "string",
  "langkahPembelajaran": [
    {
      "pertemuanKe": 1,
      "fokusTopik": "string",
      "pendahuluan": {
        "salamPembukaan": "string",
        "apersepsi": "string",
        "motivasi": "string",
        "penyampaianTujuan": "string"
      },
      "inti": {
        "memahami": "string",
        "mengaplikasi": "string",
        "merefleksi": "string",
        "aktivitasPesertaDidik": "string",
        "aktivitasGuru": "string",
        "penggunaanMedia": "string",
        "integrasiDigital": "string"
      },
      "penutup": {
        "kesimpulan": "string",
        "refleksi": "string",
        "umpanBalik": "string",
        "tindakLanjut": "string"
      }
    }
  ],
  "asesmenDiagnostik": "string",
  "asesmenFormatif": "string",
  "asesmenSumatif": "string",
  "instrumenDanRubrik": [
    { "aspek": "string", "skor4": "string", "skor3": "string", "skor2": "string", "skor1": "string" }
  ],
  "pengayaan": "string",
  "remedial": "string",
  "refleksiGuru": ["string"],
  "refleksiPesertaDidik": ["string"],
  "glosarium": [{ "istilah": "string", "definisi": "string" }],
  "daftarPustaka": ["string"]
}`;

    if (provider === 'openai') {
      const raw = await callOpenAI(
        prompt,
        'Anda adalah pakar penyusun Modul Ajar Kurikulum Indonesia dengan pendekatan Pembelajaran Mendalam. Jawab HANYA dengan JSON valid.',
        true
      );
      const modul = parseJsonSafe(raw, null);
      if (!modul) {
        res.status(502).json({ error: 'Respons OpenAI tidak berbentuk JSON valid. Silakan coba lagi.' });
        return;
      }
      res.json({ modul });
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Anda adalah Senior Pengembang Kurikulum Indonesia. Hasilkan Modul Ajar yang sangat lengkap, operasional, bebas teks berulang, menerapkan Pembelajaran Mendalam secara nyata, dalam JSON valid.',
        responseMimeType: 'application/json',
      },
    });

    const modul = parseJsonSafe(response.text, null);
    if (!modul) {
      res.status(502).json({ error: 'Gagal memproses struktur Modul Ajar dari AI. Silakan regenerasi.' });
      return;
    }
    res.json({ modul });
  } catch (err: any) {
    console.error('generate-modul error:', err);
    if (err?.message === 'OPENAI_NOT_CONFIGURED') {
      res.status(400).json({
        error: 'OPENAI_NOT_CONFIGURED',
        message: 'API Key OpenAI belum dikonfigurasi di server. Gunakan Gemini AI atau atur OPENAI_API_KEY di Secrets.',
      });
      return;
    }
    res.status(500).json({ error: err?.message || 'Gagal membuat Modul Ajar.' });
  }
});

// 4. Generate Full LKPD (Terintegrasi dengan Modul Ajar)
app.post('/api/ai/generate-lkpd', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { input, modulAjar, lkpdMode = 'Eksplorasi & Latihan Terpadu', provider = 'gemini' } = req.body as {
      input: any;
      modulAjar?: any;
      lkpdMode?: string;
      provider?: 'gemini' | 'openai';
    };

    if (!input?.jenjang || !input?.mataPelajaran || !input?.topik) {
      res.status(400).json({ error: 'Data pembelajaran wajib diisi sebelum membuat LKPD.' });
      return;
    }

    const tpList = modulAjar?.tujuanPembelajaran?.length
      ? modulAjar.tujuanPembelajaran
      : input.tujuanPembelajaran || [];

    const prompt = `Buatlah Lembar Kerja Peserta Didik (LKPD) yang terintegrasi penuh dengan Tujuan Pembelajaran dan Modul Ajar berikut.

KONTEKS PEMBELAJARAN:
- Jenjang: ${input.jenjang} | Fase: ${input.fase} | Kelas: ${input.kelas}
- Mata Pelajaran: ${input.mataPelajaran}
- Topik: ${input.topik}
- Jenis/Fokus LKPD: ${lkpdMode}
- Model Pembelajaran: ${input.modelPembelajaran}
- Tujuan Pembelajaran: ${JSON.stringify(tpList)}
- Ringkasan Materi Modul: ${modulAjar?.materiPembelajaran ? String(modulAjar.materiPembelajaran).slice(0, 1200) : input.topik}

KETENTUAN WAJIB LKPD:
1. Sesuaikan kompleksitas bahasa dan tingkat kesulitan soal dengan perkembangan peserta didik jenjang ${input.jenjang} kelas ${input.kelas}.
2. Sediakan beragam jenis soal latihan yang terukur dan mengarah pada Tujuan Pembelajaran, mencakup:
   - Pilihan Ganda
   - Pilihan Ganda Kompleks
   - Benar/Salah
   - Menjodohkan
   - Isian Singkat
   - Uraian
   - Studi Kasus
   - Soal HOTS (minimal 2 soal HOTS berbasis stimulus nyata!)
3. Sertakan tabel kerja/lembar pengamatan dengan kolom yang jelas dan relevan dengan topik.
4. Sediakan rubrik penilaian LKPD yang operasional.

Kembalikan HANYA JSON valid dengan struktur:
{
  "judulLkpd": "string",
  "identitasPesertaDidik": {
    "labelNama": "Nama Peserta Didik",
    "labelKelas": "Kelas / No. Absen",
    "labelKelompok": "Kelompok",
    "labelTanggal": "Tanggal Pengerjaan"
  },
  "mataPelajaran": "string",
  "kelasDanFase": "string",
  "materiPembelajaran": "string",
  "tujuanPembelajaran": ["string"],
  "petunjukPengerjaan": ["string"],
  "alatDanBahan": ["string"],
  "ringkasanMateri": "string",
  "catatanIlustrasiPendukung": "string (deskripsi ilustrasi yang mendukung aktivitas)",
  "catatanVideoPembelajaran": "string (panduan observasi video jika relevan)",
  "aktivitasPesertaDidik": "string",
  "langkahKegiatan": ["string"],
  "tabelKerja": {
    "judulTabel": "string",
    "kolom": ["No", "Aspek Pengamatan / Variabel", "Hasil Pengamatan / Data", "Analisis Singkat"],
    "jumlahBarisKosong": 5
  },
  "pertanyaanPemahaman": ["string"],
  "soalLatihan": [
    {
      "nomor": 1,
      "jenis": "Pilihan Ganda | Pilihan Ganda Kompleks | Benar/Salah | Menjodohkan | Isian Singkat | Uraian | Studi Kasus | Soal HOTS",
      "pertanyaan": "string",
      "opsi": ["A. ...", "B. ..."],
      "pasanganKanan": ["1. ...", "2. ..."],
      "ruangJawabanBaris": 3,
      "kunciJawabanSingkat": "string"
    }
  ],
  "tugasProyek": "string",
  "kesimpulan": "string (arahan peserta didik menyimpulkan materi)",
  "refleksi": ["string"],
  "penilaian": "string (petunjuk penskoran)",
  "rubrikPenilaian": [
    { "aspek": "string", "skor4": "string", "skor3": "string", "skor2": "string", "skor1": "string" }
  ]
}`;

    if (provider === 'openai') {
      const raw = await callOpenAI(
        prompt,
        'Anda adalah ahli perancangan LKPD Kurikulum Indonesia yang menghasilkan JSON valid terstruktur.',
        true
      );
      const lkpd = parseJsonSafe(raw, null);
      if (!lkpd) {
        res.status(502).json({ error: 'Respons OpenAI tidak valid. Silakan coba lagi.' });
        return;
      }
      res.json({ lkpd });
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Anda adalah pakar asesmen dan desain LKPD Indonesia. Pastikan soal beragam, kontekstual, berorientasi HOTS, dan selaras dengan TP.',
        responseMimeType: 'application/json',
      },
    });

    const lkpd = parseJsonSafe(response.text, null);
    if (!lkpd) {
      res.status(502).json({ error: 'Gagal memproses struktur LKPD dari AI.' });
      return;
    }
    res.json({ lkpd });
  } catch (err: any) {
    console.error('generate-lkpd error:', err);
    if (err?.message === 'OPENAI_NOT_CONFIGURED') {
      res.status(400).json({
        error: 'OPENAI_NOT_CONFIGURED',
        message: 'API Key OpenAI belum dikonfigurasi di server.',
      });
      return;
    }
    res.status(500).json({ error: err?.message || 'Gagal membuat LKPD.' });
  }
});

// 5. AI Pencari Materi Pembelajaran (Search Grounded)
app.post('/api/ai/search-materi', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { topik, jenjang, fase, mataPelajaran, cpTeks, tpList } = req.body as {
      topik: string;
      jenjang?: string;
      fase?: string;
      mataPelajaran?: string;
      cpTeks?: string;
      tpList?: string[];
    };

    if (!topik?.trim()) {
      res.status(400).json({ error: 'Topik atau pertanyaan materi wajib diisi.' });
      return;
    }

    const prompt = `Carilah materi pembelajaran terpercaya untuk guru di Indonesia mengenai topik: "${topik}"
Jenjang: ${jenjang || 'Umum'} | Fase: ${fase || '-'} | Mata Pelajaran: ${mataPelajaran || '-'}
${cpTeks ? `CP terkait: ${cpTeks}` : ''}
${tpList?.length ? `TP terkait: ${tpList.join('; ')}` : ''}

Prioritaskan sumber resmi dan terpercaya seperti Kemendikdasmen, BSKAP, Rumah Pendidikan / Rumah Belajar, Buku Teks Kurikulum Merdeka (buku.kemdikbud.go.id), atau portal edukasi kredibel lainnya.
JANGAN membuat tautan atau kutipan sumber palsu.

Susun hasil dalam format JSON valid:
{
  "topik": "string",
  "jenjang": "string",
  "mataPelajaran": "string",
  "penjelasanMateri": "string (penjelasan mendalam dengan bahasa sesuai jenjang)",
  "rangkuman": ["string"],
  "contohKehidupanSehariHari": ["string"],
  "contohPenerapan": ["string"],
  "bahanBacaanSiswa": "string (teks bacaan siap cetak untuk siswa)",
  "outlinePresentasi": [
    { "slide": 1, "judul": "string", "poin": ["string"] }
  ],
  "kaitanCpTp": "string",
  "materiTambahan": ["string"],
  "catatanVerifikasi": "string (bedakan informasi terverifikasi dari sumber web dengan saran sintesis AI)"
}`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const sources = extractGroundingSources(response);
    const parsed = parseJsonSafe(response.text, {
      topik,
      jenjang: jenjang || 'Umum',
      mataPelajaran: mataPelajaran || 'Umum',
      penjelasanMateri: response.text || '',
      rangkuman: [],
      contohKehidupanSehariHari: [],
      contohPenerapan: [],
      bahanBacaanSiswa: response.text || '',
      outlinePresentasi: [],
      kaitanCpTp: '',
      materiTambahan: [],
      catatanVerifikasi: 'Disusun berdasarkan penelusuran web dan sintesis AI.',
    });

    res.json({
      ...parsed,
      sumberTerverifikasi: sources,
      tanggalAkses: new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    });
  } catch (err: any) {
    console.error('search-materi error:', err);
    res.status(500).json({ error: err?.message || 'Gagal mencari materi pembelajaran.' });
  }
});

// 6. Rekomendasi Video Pembelajaran (Verified Web/YouTube Search Grounding)
app.post('/api/ai/search-videos', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { topik, jenjang, mataPelajaran, tujuanPembelajaran } = req.body as {
      topik: string;
      jenjang?: string;
      mataPelajaran?: string;
      tujuanPembelajaran?: string[];
    };

    if (!topik?.trim()) {
      res.status(400).json({ error: 'Topik pencarian video wajib diisi.' });
      return;
    }

    const prompt = `Carikan video pembelajaran YouTube atau kanal pendidikan Indonesia resmi (seperti Kemendikbud RI, Televisi Edukasi, Rumah Belajar, Ruangguru, Zenius, Kok Bisa?, Khan Academy Indonesia, atau guru pembelajar Indonesia) untuk:
Topik: "${topik}"
Jenjang: ${jenjang || '-'}
Mata Pelajaran: ${mataPelajaran || '-'}
${tujuanPembelajaran?.length ? `Tujuan Pembelajaran: ${tujuanPembelajaran[0]}` : ''}

ATURAN KETAT:
- Gunakan Google Search untuk menemukan halaman video YouTube yang benar-benar ada.
- Kembalikan JSON berisi array "videos" yang HANYA mencantumkan URL yang ditemukan pada hasil penelusuran. Jika URL YouTube langsung tidak ditemukan, jangan mengarang URL video.
Format JSON:
{
  "videos": [
    {
      "title": "Judul video",
      "channel": "Nama kanal",
      "description": "Deskripsi singkat relevansi dengan materi dan TP",
      "url": "URL lengkap"
    }
  ]
}`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const groundingSources = extractGroundingSources(response);
    const parsed = parseJsonSafe<{ videos?: Array<{ title?: string; channel?: string; description?: string; url?: string }> }>(
      response.text,
      { videos: [] }
    );

    const groundingUrls = new Set(groundingSources.map((s) => s.url));
    const verifiedVideos: Array<{
      id: string;
      title: string;
      channel: string;
      description: string;
      url: string;
      youtubeId?: string;
      thumbnailUrl?: string;
      verified: boolean;
      sourceLabel: string;
    }> = [];

    // First collect real YouTube URLs directly from groundingChunks
    for (const src of groundingSources) {
      const ytId = extractYoutubeId(src.url);
      if (ytId) {
        const matchedMeta = parsed.videos?.find((v) => v.url && extractYoutubeId(v.url) === ytId);
        verifiedVideos.push({
          id: `yt_${ytId}`,
          title: matchedMeta?.title || src.title,
          channel: matchedMeta?.channel || 'YouTube Edukasi',
          description: matchedMeta?.description || `Video pembelajaran terverifikasi terkait ${topik}.`,
          url: `https://www.youtube.com/watch?v=${ytId}`,
          youtubeId: ytId,
          thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
          verified: true,
          sourceLabel: 'Terverifikasi via Penelusuran YouTube',
        });
      }
    }

    // Also include non-YouTube verified educational links or model-returned URLs that appear verbatim in groundingSources
    for (const item of parsed.videos || []) {
      if (!item.url) continue;
      const ytId = extractYoutubeId(item.url);
      if (ytId && verifiedVideos.some((v) => v.youtubeId === ytId)) continue;
      const isInGrounding = groundingUrls.has(item.url);
      if (isInGrounding) {
        verifiedVideos.push({
          id: `vid_${Buffer.from(item.url).toString('base64').slice(0, 12)}`,
          title: item.title || 'Video Pembelajaran',
          channel: item.channel || 'Kanal Pendidikan',
          description: item.description || '',
          url: item.url,
          youtubeId: ytId,
          thumbnailUrl: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : undefined,
          verified: true,
          sourceLabel: ytId ? 'Terverifikasi via YouTube' : 'Tautan Sumber Edukasi Terverifikasi',
        });
      }
    }

    const queryText = encodeURIComponent(`${topik} ${mataPelajaran || ''} ${jenjang || ''} pembelajaran`);
    res.json({
      videos: verifiedVideos,
      fallbackSearchUrl: `https://www.youtube.com/results?search_query=${queryText}`,
      note:
        verifiedVideos.length === 0
          ? 'Tidak ada tautan video langsung yang dapat diverifikasi otomatis saat ini. Gunakan tombol Telusuri di YouTube resmi di bawah.'
          : 'Menampilkan video yang tautannya terverifikasi dari hasil penelusuran.',
    });
  } catch (err: any) {
    console.error('search-videos error:', err);
    res.status(500).json({ error: err?.message || 'Gagal mencari rekomendasi video.' });
  }
});

// 7. Generate Diagram / Infografis SVG Media Pembelajaran
app.post('/api/ai/generate-diagram', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { topik, mediaType, jenjang, mataPelajaran, detail } = req.body as {
      topik: string;
      mediaType: 'diagram' | 'infografis' | 'peta_konsep' | 'poster' | 'grafik';
      jenjang?: string;
      mataPelajaran?: string;
      detail?: string;
    };

    if (!topik?.trim()) {
      res.status(400).json({ error: 'Topik media pembelajaran wajib diisi.' });
      return;
    }

    const prompt = `Buatlah ilustrasi edukatif dalam bentuk SVG vektor bersih (ukuran viewBox="0 0 800 520") untuk media pembelajaran di kelas.
Topik: ${topik}
Jenis Media: ${mediaType}
Jenjang: ${jenjang || 'Umum'} | Mata Pelajaran: ${mataPelajaran || '-'}
Catatan tambahan: ${detail || '-'}

Persyaratan Desain SVG:
- Gunakan palet warna edukatif profesional: biru (#1D4ED8, #DBEAFE), putih (#FFFFFF), slate (#0F172A, #475569), dan aksen hijau zamrud (#059669, #D1FAE5).
- Seluruh teks label berbahasa Indonesia, rapi, terbaca jelas, tidak saling bertumpuk, menggunakan font-family="Plus Jakarta Sans, sans-serif".
- Sertakan judul diagram di bagian atas dan elemen visual (panah alur, kotak konsep, ikon geometris sederhana, atau grafik berlabel angka).
- DILARANG menggunakan tag <script>, event handler on*, atau foreignObject.
- Kembalikan JSON valid:
{
  "title": "Judul Media",
  "caption": "Keterangan singkat untuk diletakkan di bawah gambar Modul Ajar/LKPD",
  "svg": "<svg viewBox=\"0 0 800 520\" xmlns=\"http://www.w3.org/2000/svg\">...</svg>"
}`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            caption: { type: Type.STRING },
            svg: { type: Type.STRING },
          },
          required: ['title', 'caption', 'svg'],
        },
      },
    });

    const parsed = parseJsonSafe(response.text, {
      title: topik,
      caption: `Media ${mediaType} untuk materi ${topik}`,
      svg: '',
    });

    if (!parsed.svg || !parsed.svg.includes('<svg')) {
      res.status(502).json({ error: 'AI gagal menghasilkan SVG yang valid. Silakan coba lagi.' });
      return;
    }

    res.json({
      title: parsed.title,
      caption: parsed.caption,
      svgContent: sanitizeSvg(parsed.svg),
    });
  } catch (err: any) {
    console.error('generate-diagram error:', err);
    res.status(500).json({ error: err?.message || 'Gagal membuat media diagram AI.' });
  }
});

// 8. Search Educational Media & References (Groundable Open Educational Resources)
app.post('/api/ai/search-media-references', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { topik, jenjang, mataPelajaran } = req.body as {
      topik: string;
      jenjang?: string;
      mataPelajaran?: string;
    };

    if (!topik?.trim()) {
      res.status(400).json({ error: 'Kata kunci media wajib diisi.' });
      return;
    }

    const prompt = `Carikan referensi sumber gambar/simulasi/media pembelajaran interaktif yang legal dan kredibel (misalnya Wikimedia Commons, PhET Colorado, Rumah Belajar, Kemdikbud) untuk:
Topik: "${topik}" | Jenjang: ${jenjang || '-'} | Mapel: ${mataPelajaran || '-'}
Berikan ide rekomendasi media praktik dan sertakan hanya tautan sumber yang ditemukan melalui Google Search.
Format JSON:
{
  "rekomendasiMedia": [
    {
      "judul": "string",
      "jenis": "Simulasi Interaktif | Infografis | Media Praktik | Foto Edukasi",
      "deskripsi": "string",
      "lisensiCatatan": "string"
    }
  ]
}`;

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const sources = extractGroundingSources(response);
    const parsed = parseJsonSafe(response.text, { rekomendasiMedia: [] });
    res.json({
      rekomendasiMedia: parsed.rekomendasiMedia || [],
      sources,
    });
  } catch (err: any) {
    console.error('search-media-references error:', err);
    res.status(500).json({ error: err?.message || 'Gagal mencari referensi media pembelajaran.' });
  }
});

// 9. AI Assistant Chat (Contextual Gemini / OpenAI)
app.post('/api/ai/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { messages, contextSummary, provider = 'gemini' } = req.body as {
      messages: Array<{ role: 'user' | 'assistant'; content: string }>;
      contextSummary?: string;
      provider?: 'gemini' | 'openai';
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Pesan percakapan tidak boleh kosong.' });
      return;
    }

    const systemInstruction = `Anda adalah GURU CERDAS AI Assistant, asisten digital ahli kurikulum Indonesia, Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan), penyusunan Modul Ajar, LKPD, Soal HOTS, Rubrik Penilaian, dan Media Pembelajaran.
Gunakan Bahasa Indonesia yang santun, profesional, terstruktur, dan langsung aplikatif bagi guru.
Jika guru bertanya tentang dokumen yang sedang dikerjakan, gunakan konteks berikut tanpa meminta guru mengulanginya:
${contextSummary ? contextSummary.slice(0, 6000) : 'Belum ada dokumen aktif yang dipilih.'}`;

    const lastMessage = messages[messages.length - 1]?.content || '';

    if (provider === 'openai') {
      const historyText = messages
        .slice(-10)
        .map((m) => `${m.role === 'user' ? 'Guru' : 'Asisten'}: ${m.content}`)
        .join('\n\n');
      const reply = await callOpenAI(historyText, systemInstruction, false);
      res.json({ reply, provider: 'openai' });
      return;
    }

    const chatHistory = messages.slice(-10, -1).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const ai = getGeminiClient();
    const chat = ai.chats.create({
      model: 'gemini-4-hydrogen',
      config: { systemInstruction },
      history: chatHistory,
    });

    const response = await chat.sendMessage({ message: lastMessage });
    res.json({ reply: response.text || '', provider: 'gemini' });
  } catch (err: any) {
    console.error('ai/chat error:', err);
    if (err?.message === 'OPENAI_NOT_CONFIGURED') {
      res.status(400).json({
        error: 'OPENAI_NOT_CONFIGURED',
        message: 'API Key OpenAI belum dikonfigurasi di server. Silakan tambahkan OPENAI_API_KEY di panel Secrets atau gunakan Gemini AI.',
      });
      return;
    }
    res.status(500).json({ error: err?.message || 'Gagal menghubungi AI Assistant.' });
  }
});

// --- Server & Vite Middleware Setup ---
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GURU CERDAS AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
