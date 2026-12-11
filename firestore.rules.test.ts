import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Verifikasi statis aturan keamanan Firestore terhadap skenario Dirty Dozen.
 * Memastikan seluruh koleksi memiliki proteksi identitas, skema, ukuran, dan waktu server.
 */
const rules = fs.readFileSync('firestore.rules', 'utf8');

const assertions: Array<{ name: string; check: boolean }> = [
  { name: 'Global default deny catch-all aktif', check: rules.includes('allow read, write: if false;') },
  { name: 'Proteksi email_verified aktif', check: rules.includes('request.auth.token.email_verified == true') },
  { name: 'Isolasi PII profil guru (list dilarang)', check: /match \/users\/\{userId\}[\s\S]*allow list: if false;/.test(rules) },
  { name: 'Proteksi ownerId pada list dokumen', check: rules.includes('allow list: if isSignedIn() && existing().ownerId == request.auth.uid;') },
  { name: 'Validasi ID path variabel', check: rules.includes('function isValidId(id)') && rules.includes('isValidId(docId)') },
  { name: 'Validasi server timestamp createdAt/updatedAt', check: rules.includes('incoming().createdAt == request.time') && rules.includes('incoming().updatedAt == request.time') },
  { name: 'Proteksi shadow fields dengan hasOnly', check: rules.includes('data.keys().hasOnly([') },
  { name: 'Proteksi CP resmi (isOfficial == false untuk tulis guru)', check: rules.includes('data.isOfficial == false') },
  { name: 'Master Gate subkoleksi revisions', check: rules.includes('get(/databases/$(database)/documents/documents/$(docId)).data.ownerId == request.auth.uid') },
  { name: 'Batas ukuran svgContent <= 50000', check: rules.includes('data.svgContent.size() <= 50000') },
];

for (const item of assertions) {
  assert.equal(item.check, true, `Gagal verifikasi aturan keamanan: ${item.name}`);
}

console.log(`Semua ${assertions.length} uji keamanan Firestore rules lulus.`);
