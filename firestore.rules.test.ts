import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Rules Structural & Dirty-Dozen Invariant Verification Test Runner.
 * Verifies firestore.rules stays synchronized verbatim with firebase-blueprint.json
 * and enforces all 12 Dirty Dozen adversarial payload rejections from security_spec.md.
 */
const ROOT = process.cwd();
const rulesSource = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<
    string,
    {
      properties: Record<string, { maxLength?: number; minLength?: number; enum?: string[] }>;
      required?: string[];
    }
  >;
  firestore: Record<string, { schema: { $ref: string } }>;
};

describe('Firestore Security Rules — Dirty Dozen & Blueprint Synchronicity', () => {
  it('1. Enforces rules_version 2 and default-deny global safety net first', () => {
    assert.match(rulesSource, /rules_version\s*=\s*'2';/);
    const catchAllIdx = rulesSource.indexOf('match /{document=**}');
    const usersIdx = rulesSource.indexOf('match /users/{userId}');
    assert.ok(catchAllIdx > 0 && catchAllIdx < usersIdx, 'Global catch-all must precede collection rules');
    assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  });

  it('2. Blocks unverified email spoofing on every write', () => {
    assert.match(rulesSource, /function isVerifiedUser\(\)\s*\{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;/);
    const writeBlocks = rulesSource.match(/allow (?:create|update|delete):[^;]+;/g) ?? [];
    assert.ok(writeBlocks.length >= 6);
    for (const block of writeBlocks) {
      if (block.includes('allow update: if false;')) continue;
      assert.ok(block.includes('isVerifiedUser()'), `Write rule must enforce isVerifiedUser(): ${block}`);
    }
  });

  it('3. Blocks cross-user PII leaks on /users/{userId} (owner-only get, denied list)', () => {
    assert.match(rulesSource, /match \/users\/\{userId\}\s*\{\s*allow get: if isSignedIn\(\) && isValidId\(userId\) && isOwner\(userId\);\s*allow list: if false;/);
  });

  it('4 & 5. Blocks Shadow/Ghost fields on create and update via hasAll + hasOnly + affectedKeys().hasOnly()', () => {
    assert.ok(rulesSource.includes('data.keys().hasAll('));
    assert.ok(rulesSource.includes('data.keys().hasOnly('));
    assert.ok(rulesSource.includes('incoming().diff(existing()).affectedKeys().hasOnly('));
  });

  it('6. Blocks Identity Spoofing via uid == request.auth.uid and immutable uid on update', () => {
    assert.ok(rulesSource.includes('data.uid == request.auth.uid'));
    assert.ok(rulesSource.includes('incoming().uid == existing().uid'));
  });

  it('7. Blocks Orphaned Subcollection Writes via parentUserExists(userId) Master Gate', () => {
    assert.ok(rulesSource.includes('exists(/databases/$(database)/documents/users/$(userId))'));
    assert.ok(rulesSource.includes('parentUserExists(userId)'));
  });

  it('8. Blocks ID Poisoning via isValidId() regex & length guard (excluded from list)', () => {
    assert.ok(rulesSource.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
    const listBlocks = rulesSource.match(/allow list:[^;]+;/g) ?? [];
    for (const block of listBlocks) {
      assert.ok(!block.includes('isValidId('), `allow list must not call isValidId(): ${block}`);
      assert.ok(!block.includes('get(') && !block.includes('exists(') && !block.includes('parentUserExists('), `allow list must not perform DB reads: ${block}`);
    }
  });

  it('9. Enforces Temporal Integrity (request.time & immutable createdAt)', () => {
    assert.ok(rulesSource.includes('incoming().createdAt == request.time'));
    assert.ok(rulesSource.includes('incoming().updatedAt == request.time'));
    assert.ok(rulesSource.includes('incoming().createdAt == existing().createdAt'));
  });

  it('10 & 11. Enforces Blueprint maxLength constants & Total Array Guarding', () => {
    const projectProps = blueprint.entities.CloudProject.properties;
    assert.ok(rulesSource.includes(`data.name.size() <= ${projectProps.name.maxLength}`));
    assert.ok(rulesSource.includes(`data.trackTitle.size() <= ${projectProps.trackTitle.maxLength}`));
    assert.ok(rulesSource.includes('data.cues.size() <= 400'));
    assert.ok(rulesSource.includes('(data.cues.size() == 0 || data.cues[0] is map)'));
    assert.ok(rulesSource.includes('data.markers.size() <= 100'));
    assert.ok(rulesSource.includes('(data.markers.size() == 0 || data.markers[0] is map)'));

    const aiProps = blueprint.entities.AiCreationRecord.properties;
    assert.ok(rulesSource.includes(`data.prompt.size() <= ${aiProps.prompt.maxLength}`));
    assert.ok(rulesSource.includes(`data.summary.size() <= ${aiProps.summary.maxLength}`));
  });

  it('12. Enforces append/delete-only immutability on aiCreations and covers every blueprint collection', () => {
    assert.match(rulesSource, /match \/aiCreations\/\{creationId\}[\s\S]*?allow update: if false;/);
    for (const collectionPath of Object.keys(blueprint.firestore)) {
      const leafSegment = collectionPath.split('/').slice(-2).join('/');
      assert.ok(
        rulesSource.includes(`match /${leafSegment}`),
        `Blueprint path ${collectionPath} must have a matching rule block in firestore.rules`
      );
    }
  });

  it('13. Safely allows owner get checks on non-existent subcollection docs without null-dereferencing resource.data', () => {
    assert.match(
      rulesSource,
      /match \/projects\/\{projectId\}\s*\{\s*allow get:[\s\S]*?\(resource == null \|\| existing\(\)\.uid == request\.auth\.uid\);/
    );
    assert.match(
      rulesSource,
      /match \/aiCreations\/\{creationId\}\s*\{\s*allow get:[\s\S]*?\(resource == null \|\| existing\(\)\.uid == request\.auth\.uid\);/
    );
  });
});
