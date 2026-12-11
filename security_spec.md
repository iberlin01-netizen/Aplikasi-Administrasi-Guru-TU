# Security Specification — GURU CERDAS AI

## 1. Data Invariants
1. **Owner-Only Teacher Profiles (`/users/{userId}`)**: A teacher profile document can only be created, read, or updated by the authenticated user whose `uid === userId` with verified email (`request.auth.token.email_verified == true`), and `uid` is immutable.
2. **Document Isolation (`/documents/{docId}`)**: A learning document (`Modul Ajar`, `LKPD`, `Materi`) cannot exist without an `ownerId` matching `request.auth.uid` and server timestamp `createdAt == request.time`. Only the owner can update or delete it. Non-owners can read (`get` only) ONLY if `isShared == true`.
3. **Revision Integrity (`/documents/{docId}/revisions/{revId}`)**: A revision document cannot be created unless the parent `/documents/{docId}` exists and belongs to `request.auth.uid`.
4. **CP Bank Integrity (`/cpBank/{cpId}`)**: Teachers cannot create or modify records with `isOfficial == true`. Teachers can only create/update/delete their own custom CP entries (`ownerId == request.auth.uid && isOfficial == false`).
5. **Media & Activity Isolation (`/mediaAssets/{assetId}`, `/activityLogs/{logId}`)**: Records must carry `ownerId == request.auth.uid` and strict length bounds to prevent storage exhaustion.
6. **Path ID & Timestamp Enforcement**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and `createdAt`/`updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated read on `/users/uid123`**: Rejected by Master Gate (`request.auth != null`).
2. **Unverified email write on `/documents/doc1`**: Rejected by `email_verified == true`.
3. **Identity Spoofing on `/documents/doc2` create (`ownerId: "other_uid"`)**: Rejected by `data.ownerId == request.auth.uid`.
4. **Shadow Field Injection on `/users/uid123` (`isAdmin: true`)**: Rejected by `data.keys().hasOnly([...])`.
5. **Cross-User PII Read on `/users/victim_uid`**: Rejected by `request.auth.uid == userId`.
6. **Unbounded List Scrape on `/documents` without owner filter**: Rejected by `allow list: if resource.data.ownerId == request.auth.uid`.
7. **Official CP Tampering on `/cpBank/cp1` (`isOfficial: true` created by normal user)**: Rejected by `data.isOfficial == false`.
8. **Orphan Revision Creation on `/documents/nonexistent/revisions/rev1`**: Rejected by Master Gate `get(/documents/nonexistent)`.
9. **Immutable Field Mutation on `/documents/doc1` (`ownerId` or `createdAt` changed)**: Rejected by `incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt`.
10. **Fake Client Timestamp on `/documents/doc3` (`createdAt: "2020-01-01"`)**: Rejected by `incoming().createdAt == request.time`.
11. **ID Poisoning on `/documents/../../../etc/passwd` or 500-char ID**: Rejected by `isValidId(docId)`.
12. **Resource Exhaustion on `/mediaAssets/m1` (`svgContent` > 50KB)**: Rejected by `.size() <= 50000`.
