import React, { useState } from 'react';
import { Bot, Loader2, Send, Sparkles, X } from 'lucide-react';
import { apiFetch } from '../lib/apiClient';
import { AiProvider, LearningDocumentRecord } from '../types/curriculum';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

interface AiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  activeDocument: LearningDocumentRecord | null;
  defaultProvider: AiProvider;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  open,
  onClose,
  activeDocument,
  defaultProvider,
}) => {
  const [provider, setProvider] = useState<AiProvider>(defaultProvider);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      content:
        'Halo Bapak/Ibu Guru! Saya Asisten GURU CERDAS AI. Saya siap membantu menyusun soal HOTS, rubrik penilaian, ide media Pembelajaran Mendalam, atau memeriksa keselarasan CP–TP–LKPD pada dokumen yang sedang Anda kerjakan.',
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const buildContextSummary = () => {
    if (!activeDocument) return 'Tidak ada dokumen editor yang sedang terbuka.';
    const modul = activeDocument.content.modulAjar;
    const lkpd = activeDocument.content.lkpd;
    return [
      `Judul Dokumen: ${activeDocument.title}`,
      `Jenis: ${activeDocument.type} | Jenjang: ${activeDocument.jenjang} Fase ${activeDocument.fase} (${activeDocument.kelas})`,
      `Mata Pelajaran: ${activeDocument.mataPelajaran} | Topik: ${activeDocument.topik}`,
      modul ? `CP Modul: ${modul.capaianPembelajaran}` : '',
      modul?.tujuanPembelajaran?.length ? `TP: ${modul.tujuanPembelajaran.join('; ')}` : '',
      lkpd ? `Judul LKPD: ${lkpd.judulLkpd} (${lkpd.soalLatihan?.length || 0} butir soal)` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const nextMessages: ChatMsg[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInputText('');
    setLoading(true);

    try {
      const res = await apiFetch<{ reply: string; provider: AiProvider }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: nextMessages,
          contextSummary: buildContextSummary(),
          provider,
        }),
      });
      setMessages([...nextMessages, { role: 'assistant', content: res.reply }]);
    } catch (err: any) {
      setMessages([
        ...nextMessages,
        {
          role: 'assistant',
          content: `Maaf, terjadi kendala: ${err?.message || 'Gagal menghubungi AI.'}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quickPrompts = [
    'Periksa keselarasan antara CP, TP, kegiatan Pembelajaran Mendalam, LKPD, dan asesmen dokumen ini.',
    'Buatkan 3 soal HOTS tambahan lengkap dengan kunci jawaban singkat.',
    'Susunkan rubrik penilaian analitik skala 1-4 untuk aktivitas proyek siswa.',
    'Perbaiki gaya bahasa dokumen agar lebih operasional dan mudah dipahami peserta didik.',
  ];

  return (
    <div className="no-print fixed inset-y-0 right-0 w-full sm:w-[430px] bg-white border-l border-slate-200 shadow-2xl z-50 flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-blue-950 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <Bot className="w-5 h-5 text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold truncate">AI Assistant Guru</h2>
            <p className="text-[11px] text-blue-200 truncate">
              {activeDocument ? `Konteks: ${activeDocument.title}` : 'Mode Konsultasi Umum'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-blue-200 hover:text-white rounded-lg"
          aria-label="Tutup AI Assistant"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Provider Toggle */}
      <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">Mesin AI:</span>
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-lg text-xs font-semibold">
          <button
            type="button"
            onClick={() => setProvider('gemini')}
            className={`px-2.5 py-1 rounded-md ${
              provider === 'gemini' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            Gemini AI
          </button>
          <button
            type="button"
            onClick={() => setProvider('openai')}
            className={`px-2.5 py-1 rounded-md ${
              provider === 'openai' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            ChatGPT
          </button>
        </div>
      </div>

      {/* Chat History */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`rounded-xl p-3.5 text-xs leading-relaxed whitespace-pre-line ${
              m.role === 'user'
                ? 'bg-blue-700 text-white ml-8'
                : 'bg-slate-100 text-slate-800 mr-6 border border-slate-200'
            }`}
          >
            {m.content}
          </div>
        ))}
        {loading && (
          <div className="bg-slate-100 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 mr-8 inline-flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
            <span>Sedang menyusun jawaban...</span>
          </div>
        )}
      </div>

      {/* Quick Prompts */}
      <div className="px-4 py-2 border-t border-slate-100 flex gap-1.5 overflow-x-auto">
        {quickPrompts.map((qp, i) => (
          <button
            key={i}
            type="button"
            onClick={() => sendMessage(qp)}
            disabled={loading}
            className="shrink-0 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border border-blue-200"
          >
            <Sparkles className="w-3 h-3" />
            <span className="max-w-[170px] truncate">{qp}</span>
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(inputText);
        }}
        className="p-3 border-t border-slate-200 flex gap-2"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Tanya AI tentang modul, LKPD, soal, atau CP..."
          className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !inputText.trim()}
          className="px-3.5 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-lg inline-flex items-center justify-center"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
