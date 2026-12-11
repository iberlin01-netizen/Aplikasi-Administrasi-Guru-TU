import React from 'react';
import { Clock } from 'lucide-react';
import { ActivityLogRecord } from '../types/curriculum';

interface ActivityHistoryViewProps {
  logs: ActivityLogRecord[];
}

export const ActivityHistoryView: React.FC<ActivityHistoryViewProps> = ({ logs }) => {
  const formatTimestamp = (ts: any) => {
    if (!ts) return 'Baru saja';
    if (typeof ts?.toDate === 'function') {
      return ts.toDate().toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return 'Tersimpan';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Riwayat Aktivitas</h1>
        <p className="text-sm text-slate-600 mt-1">
          Catatan kronologis pembuatan dokumen, analisis CP/TP, pencarian materi, dan pembaruan perangkat ajar Anda.
        </p>
      </div>

      {logs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <Clock className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm text-slate-600">Belum ada riwayat aktivitas tercatat pada akun ini.</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {logs.map((log) => (
            <div key={log.id} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-slate-900">{log.action}</p>
                <p className="text-xs text-slate-600">
                  {log.documentTitle ? `${log.documentTitle} — ` : ''}
                  {log.details}
                </p>
              </div>
              <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
                {formatTimestamp(log.createdAt)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
