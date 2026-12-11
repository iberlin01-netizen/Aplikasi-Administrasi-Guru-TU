import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import { jsPDF } from 'jspdf';
import {
  LearningDocumentRecord,
  LkpdContent,
  ModulAjarContent,
  PaperConfig,
} from '../types/curriculum';

function cleanFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

// --- DOCX Helpers ---
function headingPara(text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) {
  return new Paragraph({
    heading: level,
    spacing: { before: 240, after: 120 },
    children: [
      new TextRun({
        text,
        bold: true,
        color: '1E3A8A',
      }),
    ],
  });
}

function bodyPara(text: string, boldPrefix?: string) {
  const children: TextRun[] = [];
  if (boldPrefix) {
    children.push(new TextRun({ text: boldPrefix, bold: true }));
  }
  children.push(new TextRun({ text: text || '-' }));
  return new Paragraph({
    spacing: { after: 100 },
    children,
  });
}

function bulletPara(text: string) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 60 },
    children: [new TextRun({ text })],
  });
}

function simpleTable(rows: string[][]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map(
      (cols, rowIdx) =>
        new TableRow({
          children: cols.map(
            (cellText) =>
              new TableCell({
                shading: rowIdx === 0 ? { fill: 'EFF6FF' } : undefined,
                margins: { top: 80, bottom: 80, left: 100, right: 100 },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
                },
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: cellText || '', bold: rowIdx === 0, size: 20 })],
                  }),
                ],
              })
          ),
        })
    ),
  });
}

function buildModulAjarDocxChildren(modul: ModulAjarContent): Array<Paragraph | Table> {
  const children: Array<Paragraph | Table> = [];
  children.push(headingPara('MODUL AJAR PEMBELAJARAN MENDALAM', HeadingLevel.HEADING_1));

  children.push(headingPara('1. Identitas Modul'));
  children.push(
    simpleTable([
      ['Komponen', 'Keterangan'],
      ['Penyusun', modul.identitasModul.penyusun],
      ['Instansi / Sekolah', modul.identitasModul.instansi],
      ['Tahun Penyusunan', modul.identitasModul.tahunPenyusunan],
      ['Jenjang / Fase / Kelas', `${modul.identitasModul.jenjang} / Fase ${modul.identitasModul.fase} / ${modul.identitasModul.kelas}`],
      ['Semester', modul.identitasModul.semester],
      ['Mata Pelajaran', modul.identitasModul.mataPelajaran],
      ['Topik / Materi', modul.identitasModul.topik],
      ['Alokasi Waktu / Pertemuan', `${modul.identitasModul.alokasiWaktu} (${modul.identitasModul.jumlahPertemuan} Pertemuan)`],
    ])
  );

  children.push(headingPara('2. Identifikasi Kesiapan Peserta Didik'));
  children.push(bodyPara(modul.identifikasiKesiapanPesertaDidik));

  children.push(headingPara('3. Karakteristik Materi'));
  children.push(bodyPara(modul.karakteristikMateri));

  children.push(headingPara('4. Dimensi Profil Lulusan'));
  (modul.dimensiProfilLulusan || []).forEach((d) => children.push(bulletPara(d)));

  children.push(headingPara('5. Capaian Pembelajaran (CP)'));
  children.push(bodyPara(modul.capaianPembelajaran));
  children.push(bodyPara(modul.sumberCp, 'Sumber Dokumen: '));

  children.push(headingPara('6. Tujuan Pembelajaran (TP)'));
  (modul.tujuanPembelajaran || []).forEach((tp, i) => children.push(bodyPara(`${i + 1}. ${tp}`)));

  if (modul.alurTujuanPembelajaran?.length) {
    children.push(headingPara('7. Alur Tujuan Pembelajaran (ATP)'));
    modul.alurTujuanPembelajaran.forEach((a, i) => children.push(bodyPara(`${i + 1}. ${a}`)));
  }

  children.push(headingPara('8. Pemahaman Bermakna'));
  children.push(bodyPara(modul.pemahamanBermakna));

  children.push(headingPara('9. Pertanyaan Pemantik'));
  (modul.pertanyaanPemantik || []).forEach((q) => children.push(bulletPara(q)));

  children.push(headingPara('10. Materi Pembelajaran'));
  children.push(bodyPara(modul.materiPembelajaran));

  children.push(headingPara('11. Pendekatan & Prinsip Pembelajaran Mendalam'));
  children.push(bodyPara(modul.pembelajaranMendalam.prinsipBerkesadaran, 'Prinsip Berkesadaran (Mindful): '));
  children.push(bodyPara(modul.pembelajaranMendalam.prinsipBermakna, 'Prinsip Bermakna (Meaningful): '));
  children.push(bodyPara(modul.pembelajaranMendalam.prinsipMenggembirakan, 'Prinsip Menggembirakan (Joyful): '));
  children.push(bodyPara(modul.pembelajaranMendalam.praktikPedagogis, 'Praktik Pedagogis: '));
  children.push(bodyPara(modul.pembelajaranMendalam.kemitraanPembelajaran, 'Kemitraan Pembelajaran: '));
  children.push(bodyPara(modul.pembelajaranMendalam.lingkunganPembelajaran, 'Lingkungan Pembelajaran: '));
  children.push(bodyPara(modul.pembelajaranMendalam.pemanfaatanDigital, 'Pemanfaatan Digital: '));

  children.push(headingPara('12. Model & Metode Pembelajaran'));
  children.push(bodyPara(modul.modelDanMetode));

  children.push(headingPara('13. Sarana dan Prasarana'));
  children.push(bodyPara(modul.saranaPrasarana));

  children.push(headingPara('14. Media dan Sumber Belajar'));
  children.push(bodyPara(modul.mediaDanSumberBelajar));

  children.push(headingPara('15. Langkah-langkah Pembelajaran'));
  (modul.langkahPembelajaran || []).forEach((step) => {
    children.push(headingPara(`Pertemuan Ke-${step.pertemuanKe}: ${step.fokusTopik}`, HeadingLevel.HEADING_3));
    children.push(bodyPara(step.pendahuluan.salamPembukaan, 'A. Pendahuluan — Salam & Pembukaan: '));
    children.push(bodyPara(step.pendahuluan.apersepsi, 'Apersepsi: '));
    children.push(bodyPara(step.pendahuluan.motivasi, 'Motivasi: '));
    children.push(bodyPara(step.pendahuluan.penyampaianTujuan, 'Penyampaian Tujuan: '));

    children.push(bodyPara(step.inti.memahami, 'B. Kegiatan Inti — Memahami: '));
    children.push(bodyPara(step.inti.mengaplikasi, 'Mengaplikasi: '));
    children.push(bodyPara(step.inti.merefleksi, 'Merefleksi: '));
    children.push(bodyPara(step.inti.aktivitasPesertaDidik, 'Aktivitas Peserta Didik: '));
    children.push(bodyPara(step.inti.aktivitasGuru, 'Aktivitas Guru: '));
    children.push(bodyPara(step.inti.penggunaanMedia, 'Penggunaan Media: '));
    children.push(bodyPara(step.inti.integrasiDigital, 'Integrasi Teknologi Digital: '));

    children.push(bodyPara(step.penutup.kesimpulan, 'C. Penutup — Kesimpulan: '));
    children.push(bodyPara(step.penutup.refleksi, 'Refleksi: '));
    children.push(bodyPara(step.penutup.umpanBalik, 'Umpan Balik: '));
    children.push(bodyPara(step.penutup.tindakLanjut, 'Tindak Lanjut: '));
  });

  children.push(headingPara('16. Asesmen Pembelajaran'));
  children.push(bodyPara(modul.asesmenDiagnostik, 'Asesmen Diagnostik: '));
  children.push(bodyPara(modul.asesmenFormatif, 'Asesmen Formatif: '));
  children.push(bodyPara(modul.asesmenSumatif, 'Asesmen Sumatif: '));

  if (modul.instrumenDanRubrik?.length) {
    children.push(headingPara('17. Instrumen dan Rubrik Penilaian'));
    children.push(
      simpleTable([
        ['Aspek Penilaian', 'Skor 4 (Sangat Baik)', 'Skor 3 (Baik)', 'Skor 2 (Cukup)', 'Skor 1 (Perlu Bimbingan)'],
        ...modul.instrumenDanRubrik.map((r) => [r.aspek, r.skor4, r.skor3, r.skor2, r.skor1]),
      ])
    );
  }

  children.push(headingPara('18. Pengayaan dan Remedial'));
  children.push(bodyPara(modul.pengayaan, 'Pengayaan: '));
  children.push(bodyPara(modul.remedial, 'Remedial: '));

  children.push(headingPara('19. Refleksi Guru & Peserta Didik'));
  (modul.refleksiGuru || []).forEach((r) => children.push(bulletPara(`Guru: ${r}`)));
  (modul.refleksiPesertaDidik || []).forEach((r) => children.push(bulletPara(`Peserta Didik: ${r}`)));

  if (modul.glosarium?.length) {
    children.push(headingPara('20. Glosarium'));
    modul.glosarium.forEach((g) => children.push(bodyPara(g.definisi, `${g.istilah}: `)));
  }

  if (modul.daftarPustaka?.length) {
    children.push(headingPara('21. Daftar Pustaka & Sumber Referensi'));
    modul.daftarPustaka.forEach((d) => children.push(bulletPara(d)));
  }

  (modul.customSections || []).forEach((sec) => {
    children.push(headingPara(sec.title));
    children.push(bodyPara(sec.body));
  });

  return children;
}

function buildLkpdDocxChildren(lkpd: LkpdContent): Array<Paragraph | Table> {
  const children: Array<Paragraph | Table> = [];
  children.push(headingPara(`LEMBAR KERJA PESERTA DIDIK (LKPD): ${lkpd.judulLkpd}`, HeadingLevel.HEADING_1));

  children.push(
    simpleTable([
      ['Identitas Peserta Didik', 'Isian'],
      [lkpd.identitasPesertaDidik.labelNama, '..........................................................................'],
      [lkpd.identitasPesertaDidik.labelKelas, '..........................................................................'],
      [lkpd.identitasPesertaDidik.labelKelompok, '..........................................................................'],
      [lkpd.identitasPesertaDidik.labelTanggal, '..........................................................................'],
      ['Mata Pelajaran / Kelas & Fase', `${lkpd.mataPelajaran} / ${lkpd.kelasDanFase}`],
      ['Materi Pembelajaran', lkpd.materiPembelajaran],
    ])
  );

  children.push(headingPara('Tujuan Pembelajaran'));
  (lkpd.tujuanPembelajaran || []).forEach((tp, i) => children.push(bodyPara(`${i + 1}. ${tp}`)));

  children.push(headingPara('Petunjuk Pengerjaan'));
  (lkpd.petunjukPengerjaan || []).forEach((p, i) => children.push(bodyPara(`${i + 1}. ${p}`)));

  children.push(headingPara('Alat dan Bahan'));
  (lkpd.alatDanBahan || []).forEach((a) => children.push(bulletPara(a)));

  children.push(headingPara('Ringkasan Materi'));
  children.push(bodyPara(lkpd.ringkasanMateri));

  if (lkpd.catatanIlustrasiPendukung) {
    children.push(bodyPara(lkpd.catatanIlustrasiPendukung, 'Ilustrasi Pendukung: '));
  }
  if (lkpd.catatanVideoPembelajaran) {
    children.push(bodyPara(lkpd.catatanVideoPembelajaran, 'Panduan Video Pembelajaran: '));
  }

  children.push(headingPara('Aktivitas & Langkah-langkah Kegiatan'));
  children.push(bodyPara(lkpd.aktivitasPesertaDidik));
  (lkpd.langkahKegiatan || []).forEach((l, i) => children.push(bodyPara(`${i + 1}. ${l}`)));

  if (lkpd.tabelKerja?.kolom?.length) {
    children.push(headingPara(lkpd.tabelKerja.judulTabel || 'Lembar Pengamatan / Tabel Kerja'));
    const emptyRows = Array.from({ length: Math.max(3, lkpd.tabelKerja.jumlahBarisKosong || 4) }, (_, idx) =>
      lkpd.tabelKerja.kolom.map((_, colIdx) => (colIdx === 0 ? String(idx + 1) : ''))
    );
    children.push(simpleTable([lkpd.tabelKerja.kolom, ...emptyRows]));
  }

  children.push(headingPara('Pertanyaan Pemahaman'));
  (lkpd.pertanyaanPemahaman || []).forEach((q, i) => {
    children.push(bodyPara(`${i + 1}. ${q}`));
    children.push(bodyPara('Jawaban: ____________________________________________________________________________'));
  });

  children.push(headingPara('Soal Latihan & Soal HOTS'));
  (lkpd.soalLatihan || []).forEach((s) => {
    children.push(bodyPara(`${s.nomor}. [${s.jenis}] ${s.pertanyaan}`));
    (s.opsi || []).forEach((o) => children.push(bulletPara(o)));
    const lines = Math.max(1, s.ruangJawabanBaris || 2);
    for (let i = 0; i < lines; i++) {
      children.push(bodyPara('____________________________________________________________________________________'));
    }
  });

  children.push(headingPara('Tugas Individu / Kelompok'));
  children.push(bodyPara(lkpd.tugasProyek));

  children.push(headingPara('Kesimpulan & Refleksi'));
  children.push(bodyPara(lkpd.kesimpulan));
  children.push(bodyPara('____________________________________________________________________________________'));
  (lkpd.refleksi || []).forEach((r) => {
    children.push(bulletPara(r));
    children.push(bodyPara('   Jawaban: _________________________________________________________________________'));
  });

  children.push(headingPara('Penilaian & Rubrik'));
  children.push(bodyPara(lkpd.penilaian));
  if (lkpd.rubrikPenilaian?.length) {
    children.push(
      simpleTable([
        ['Aspek', 'Skor 4', 'Skor 3', 'Skor 2', 'Skor 1'],
        ...lkpd.rubrikPenilaian.map((r) => [r.aspek, r.skor4, r.skor3, r.skor2, r.skor1]),
      ])
    );
  }

  (lkpd.customSections || []).forEach((sec) => {
    children.push(headingPara(sec.title));
    children.push(bodyPara(sec.body));
  });

  return children;
}

export async function exportDocumentToDocx(
  docRecord: LearningDocumentRecord,
  scope: 'modul' | 'lkpd' | 'both'
): Promise<void> {
  const sectionsChildren: Array<Paragraph | Table> = [];
  if ((scope === 'modul' || scope === 'both') && docRecord.content.modulAjar) {
    sectionsChildren.push(...buildModulAjarDocxChildren(docRecord.content.modulAjar));
  }
  if ((scope === 'lkpd' || scope === 'both') && docRecord.content.lkpd) {
    if (sectionsChildren.length > 0) {
      sectionsChildren.push(new Paragraph({ pageBreakBefore: true }));
    }
    sectionsChildren.push(...buildLkpdDocxChildren(docRecord.content.lkpd));
  }

  if (sectionsChildren.length === 0) {
    throw new Error('Konten dokumen belum tersedia untuk diekspor.');
  }

  const paper: PaperConfig = docRecord.paperConfig || {
    size: 'A4',
    orientation: 'portrait',
    marginMm: 20,
    showPageNumbers: true,
  };
  const mmToTwip = (mm: number) => Math.round(mm * 56.6929);
  const pageWidthMm = paper.size === 'F4' ? 215 : 210;
  const pageHeightMm = paper.size === 'F4' ? 330 : 297;
  const isLandscape = paper.orientation === 'landscape';

  const doc = new DocxDocument({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: mmToTwip(isLandscape ? pageHeightMm : pageWidthMm),
              height: mmToTwip(isLandscape ? pageWidthMm : pageHeightMm),
            },
            margin: {
              top: mmToTwip(paper.marginMm || 20),
              bottom: mmToTwip(paper.marginMm || 20),
              left: mmToTwip(paper.marginMm || 20),
              right: mmToTwip(paper.marginMm || 20),
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${paper.headerSchoolName || docRecord.content.input.namaSekolah || 'GURU CERDAS AI'} — ${docRecord.mataPelajaran}`,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Halaman ', size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
                  new TextRun({ text: ' dari ', size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '64748B' }),
                ],
              }),
            ],
          }),
        },
        children: sectionsChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const suffix = scope === 'modul' ? 'modul_ajar' : scope === 'lkpd' ? 'lkpd' : 'modul_dan_lkpd';
  saveAs(blob, `${cleanFilename(docRecord.title)}_${suffix}.docx`);
}

// --- Structured PDF Export (Clean Layout, A4/F4, Page Numbers) ---
export function exportDocumentToPdf(
  docRecord: LearningDocumentRecord,
  scope: 'modul' | 'lkpd' | 'both'
): void {
  const paper: PaperConfig = docRecord.paperConfig || {
    size: 'A4',
    orientation: 'portrait',
    marginMm: 18,
    showPageNumbers: true,
  };

  const formatMm: [number, number] = paper.size === 'F4' ? [215, 330] : [210, 297];
  const pdf = new jsPDF({
    orientation: paper.orientation === 'landscape' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: formatMm,
  });

  const margin = Math.max(10, Math.min(35, paper.marginMm || 18));
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = margin + 4;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - margin - 8) {
      pdf.addPage();
      y = margin + 4;
    }
  };

  const addHeading = (text: string, size = 13) => {
    ensureSpace(12);
    y += 3;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(size);
    pdf.setTextColor(30, 58, 138);
    const lines = pdf.splitTextToSize(text, maxWidth);
    pdf.text(lines, margin, y);
    y += lines.length * (size * 0.45) + 2;
  };

  const addParagraph = (label: string | null, text: string) => {
    const content = label ? `${label}: ${text || '-'}` : text || '-';
    pdf.setFont('helvetica', label ? 'bold' : 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(15, 23, 42);
    const lines: string[] = pdf.splitTextToSize(content, maxWidth);
    for (const line of lines) {
      ensureSpace(6);
      if (label && line.startsWith(`${label}:`)) {
        pdf.setFont('helvetica', 'bold');
        const prefix = `${label}: `;
        pdf.text(prefix, margin, y);
        const prefixW = pdf.getTextWidth(prefix);
        pdf.setFont('helvetica', 'normal');
        pdf.text(line.slice(prefix.length), margin + prefixW, y);
      } else {
        pdf.setFont('helvetica', 'normal');
        pdf.text(line, margin, y);
      }
      y += 5;
    }
    y += 1.5;
  };

  const modul = docRecord.content.modulAjar;
  const lkpd = docRecord.content.lkpd;

  if ((scope === 'modul' || scope === 'both') && modul) {
    addHeading('MODUL AJAR PEMBELAJARAN MENDALAM', 15);
    addParagraph('Penyusun / Instansi', `${modul.identitasModul.penyusun} — ${modul.identitasModul.instansi}`);
    addParagraph('Jenjang / Fase / Kelas', `${modul.identitasModul.jenjang} / Fase ${modul.identitasModul.fase} / ${modul.identitasModul.kelas}`);
    addParagraph('Mata Pelajaran & Topik', `${modul.identitasModul.mataPelajaran} — ${modul.identitasModul.topik}`);
    addParagraph('Alokasi Waktu', `${modul.identitasModul.alokasiWaktu} (${modul.identitasModul.jumlahPertemuan} Pertemuan)`);

    addHeading('Identifikasi Kesiapan & Karakteristik Materi');
    addParagraph('Kesiapan Peserta Didik', modul.identifikasiKesiapanPesertaDidik);
    addParagraph('Karakteristik Materi', modul.karakteristikMateri);
    addParagraph('Dimensi Profil Lulusan', (modul.dimensiProfilLulusan || []).join(', '));

    addHeading('Capaian & Tujuan Pembelajaran');
    addParagraph('Capaian Pembelajaran', modul.capaianPembelajaran);
    addParagraph('Sumber CP', modul.sumberCp);
    (modul.tujuanPembelajaran || []).forEach((tp, idx) => addParagraph(`TP ${idx + 1}`, tp));
    addParagraph('Pemahaman Bermakna', modul.pemahamanBermakna);
    (modul.pertanyaanPemantik || []).forEach((q, idx) => addParagraph(`Pemantik ${idx + 1}`, q));

    addHeading('Materi & Kerangka Pembelajaran Mendalam');
    addParagraph(null, modul.materiPembelajaran);
    addParagraph('Berkesadaran', modul.pembelajaranMendalam.prinsipBerkesadaran);
    addParagraph('Bermakna', modul.pembelajaranMendalam.prinsipBermakna);
    addParagraph('Menggembirakan', modul.pembelajaranMendalam.prinsipMenggembirakan);
    addParagraph('Praktik Pedagogis', modul.pembelajaranMendalam.praktikPedagogis);
    addParagraph('Kemitraan Pembelajaran', modul.pembelajaranMendalam.kemitraanPembelajaran);
    addParagraph('Lingkungan Pembelajaran', modul.pembelajaranMendalam.lingkunganPembelajaran);
    addParagraph('Pemanfaatan Digital', modul.pembelajaranMendalam.pemanfaatanDigital);

    addHeading('Langkah-langkah Pembelajaran');
    (modul.langkahPembelajaran || []).forEach((step) => {
      addHeading(`Pertemuan ${step.pertemuanKe}: ${step.fokusTopik}`, 11);
      addParagraph('Pendahuluan', `${step.pendahuluan.salamPembukaan} ${step.pendahuluan.apersepsi} ${step.pendahuluan.motivasi}`);
      addParagraph('Inti (Memahami)', step.inti.memahami);
      addParagraph('Inti (Mengaplikasi)', step.inti.mengaplikasi);
      addParagraph('Inti (Merefleksi)', step.inti.merefleksi);
      addParagraph('Penutup', `${step.penutup.kesimpulan} ${step.penutup.refleksi} ${step.penutup.tindakLanjut}`);
    });

    addHeading('Asesmen, Pengayaan & Remedial');
    addParagraph('Diagnostik', modul.asesmenDiagnostik);
    addParagraph('Formatif', modul.asesmenFormatif);
    addParagraph('Sumatif', modul.asesmenSumatif);
    addParagraph('Pengayaan', modul.pengayaan);
    addParagraph('Remedial', modul.remedial);
    (modul.daftarPustaka || []).forEach((d, i) => addParagraph(`Referensi ${i + 1}`, d));
  }

  if ((scope === 'lkpd' || scope === 'both') && lkpd) {
    if (scope === 'both' && modul) {
      pdf.addPage();
      y = margin + 4;
    }
    addHeading(`LEMBAR KERJA PESERTA DIDIK (LKPD): ${lkpd.judulLkpd}`, 15);
    addParagraph('Nama / Kelas / Kelompok', '........................................ / .................. / ..................');
    addParagraph('Mata Pelajaran & Fase', `${lkpd.mataPelajaran} — ${lkpd.kelasDanFase}`);
    addParagraph('Materi', lkpd.materiPembelajaran);

    addHeading('Tujuan & Petunjuk');
    (lkpd.tujuanPembelajaran || []).forEach((tp, i) => addParagraph(`TP ${i + 1}`, tp));
    (lkpd.petunjukPengerjaan || []).forEach((p, i) => addParagraph(`Petunjuk ${i + 1}`, p));
    addParagraph('Alat & Bahan', (lkpd.alatDanBahan || []).join(', '));

    addHeading('Ringkasan Materi & Aktivitas');
    addParagraph(null, lkpd.ringkasanMateri);
    addParagraph('Aktivitas', lkpd.aktivitasPesertaDidik);
    (lkpd.langkahKegiatan || []).forEach((l, i) => addParagraph(`Langkah ${i + 1}`, l));

    addHeading('Soal Latihan & HOTS');
    (lkpd.soalLatihan || []).forEach((s) => {
      addParagraph(`Soal ${s.nomor} (${s.jenis})`, s.pertanyaan);
      (s.opsi || []).forEach((o) => addParagraph(null, `   ${o}`));
      y += Math.min(18, (s.ruangJawabanBaris || 2) * 5);
    });

    addHeading('Kesimpulan, Refleksi & Penilaian');
    addParagraph('Kesimpulan', lkpd.kesimpulan);
    (lkpd.refleksi || []).forEach((r, i) => addParagraph(`Refleksi ${i + 1}`, r));
    addParagraph('Penilaian', lkpd.penilaian);
  }

  // Page numbering footer
  if (paper.showPageNumbers !== false) {
    const totalPages = pdf.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Halaman ${i} dari ${totalPages}`, pageWidth / 2, pageHeight - 8, { align: 'center' });
    }
  }

  const suffix = scope === 'modul' ? 'modul_ajar' : scope === 'lkpd' ? 'lkpd' : 'modul_dan_lkpd';
  pdf.save(`${cleanFilename(docRecord.title)}_${suffix}.pdf`);
}
