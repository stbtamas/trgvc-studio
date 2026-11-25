# VEXORA Studio by TRGVC — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Isolated Private Profiles (`/users/{userId}`)**:
   - Profile documents contain PII (`email`). Only the authenticated owner (`request.auth.uid == userId`) can `get`, `create`, or `update` their own profile. Collection listing (`allow list`) is unconditionally denied.
   - All writes require a verified Google account (`request.auth.token.email_verified == true`).
2. **Master Gate Relational Integrity (`/users/{userId}/projects/{projectId}` & `/users/{userId}/aiCreations/{creationId}`)**:
   - Subcollection writes (`create`, `update`, `delete`) require the parent `/users/{userId}` document to exist (`exists(...)`) and strictly enforce `userId == request.auth.uid` and `incoming().uid == request.auth.uid`.
3. **Immutable Audit & Identity Fields**:
   - `uid` and `createdAt` cannot be modified after creation.
   - `createdAt` on create and `updatedAt` on create/update must equal server `request.time`.
4. **Volumetric & Structural Bounds**:
   - Every string field enforces exact `maxLength` constants synchronized verbatim with `firebase-blueprint.json`.
   - `config` is a bounded native Firestore map (`<= 80` keys), `cues` is bounded (`<= 400` map elements), `markers` is bounded (`<= 100` map elements).
   - No raw audio/video/image binaries are stored in Firestore.
5. **Query Enforcer (No Client Delegation)**:
   - Every `allow list` rule evaluates `isOwner(userId) && resource.data.uid == request.auth.uid` with zero `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Unauthenticated Read/Write**: `request.auth == null` attempting to read or write `/users/alice/projects/p1`.
2. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` attempting to create `/users/alice`.
3. **Cross-User PII Leak**: User `bob` attempting `get` on `/users/alice` or `list` on `/users`.
4. **Shadow/Ghost Field Injection (Create)**: Creating `/users/alice/projects/p1` with extra field `isAdmin: true`.
5. **Shadow/Ghost Field Injection (Update)**: Updating `/users/alice/projects/p1` with unexpected field `role: "owner"`.
6. **Identity Spoofing**: User `alice` creating `/users/alice/projects/p1` with `uid: "bob"`.
7. **Orphaned Subcollection Write**: Creating `/users/alice/projects/p1` when parent `/users/alice` does not exist.
8. **ID Poisoning**: Creating `/users/alice/projects/` with a 200-character or punctuation-poisoned `projectId` (`../evil$id`).
9. **Immutable Timestamp Tampering**: Updating `/users/alice/projects/p1` while modifying `createdAt` or passing a client-forged `updatedAt != request.time`.
10. **Value Poisoning / Oversized String**: Updating `name` on `/users/alice/projects/p1` with a 500-character string (`> 120` max) or invalid type (boolean).
11. **Unbounded Array / Invalid Element Type**: Creating `/users/alice/projects/p1` with `cues.size() == 500` or `cues: ["not-a-map"]`.
12. **Immutable Creation Log Tampering**: Attempting `update` on `/users/alice/aiCreations/c1` (history records are append/delete only).
