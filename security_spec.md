# PREPSKM.IN Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path in Firestore is denied for both reads and writes.
2. **Admin Authorization**: Only verified accounts matching `admins/{uid}` OR verified email `saurav586kumar@gmail.com` (and runtime owner `rahuldhi638@gmail.com`) with `request.auth.token.email_verified == true` may mutate subjects, chapters, sections, materials, lectures, mockTests, questions, or platformSettings.
3. **PII Isolation**: `users/{userId}` and `userProgress/{userId}` contain private student data and can only be read/written by `isOwner(userId)` or `isAdmin()`.
4. **No Privilege Escalation**: A student creating or updating their own `users/{userId}` document can NEVER set `role: 'admin'`.
5. **Published Content Visibility**: Students and guests can only read `mockTests` where `status == 'published'` (admins can read drafts).
6. **Immutable Test Attempts**: `testAttempts/{attemptId}` records belong strictly to `userId == request.auth.uid`, enforce `userId` matching on `list` queries, and cannot be updated or deleted by students (preserving full cumulative test history).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof**: `{ email: "saurav586kumar@gmail.com", email_verified: false }` attempting to write `/subjects/phy` -> **PERMISSION_DENIED**.
2. **Self-Assigned Admin Escalation**: Student creating `/users/{uid}` with `{ role: "admin" }` -> **PERMISSION_DENIED**.
3. **Role Tampering on Update**: Student updating `/users/{uid}` changing `role` from `"student"` to `"admin"` -> **PERMISSION_DENIED**.
4. **PII Cross-User Read**: Student A reading `/users/{studentB}` -> **PERMISSION_DENIED**.
5. **Draft Test Leak**: Non-admin reading `/mockTests/{draftId}` where `status == "draft"` -> **PERMISSION_DENIED**.
6. **Student Writing Question Paper**: Student creating or editing `/questions/{qId}` -> **PERMISSION_DENIED**.
7. **Shadow Field Injection**: Student writing `/users/{uid}` with extra field `isProMember: true` -> **PERMISSION_DENIED** (rejected by `keys().hasOnly()`).
8. **Attempt Forgery for Another User**: Student A creating `/testAttempts/{id}` with `userId: studentB` -> **PERMISSION_DENIED**.
9. **Attempt History Overwrite**: Student updating an existing `/testAttempts/{id}` to boost `score` -> **PERMISSION_DENIED**.
10. **Blanket Attempt Scraping**: Student listing `/testAttempts` without `where('userId', '==', uid)` -> **PERMISSION_DENIED** (rule checks `resource.data.userId == request.auth.uid`).
11. **Oversized ID Poisoning**: Creating `/subjects/{1500_char_id}` -> **PERMISSION_DENIED** (`isValidId()` rejects > 128 chars).
12. **Client Timestamp Tampering**: Creating `/testAttempts/{id}` with forged future `submittedAt` not matching `request.time` -> **PERMISSION_DENIED**.

## 3. Live Peer Community Invariants & Adversarial Payloads
13. **Unique Username Enforcement (`/usernames/{username}`)**: Doc ID must match `^[a-z0-9_]{3,24}$`, `uid == request.auth.uid`, immutable once created (cannot be overwritten by another user), and list queries are denied to prevent enumeration.
14. **Public Profile Isolation (`/publicProfiles/{userId}`)**: Contains zero PII (no email/phone), writable only by `isOwner(userId)` or `isAdmin()`, and strictly validated by `isValidPublicProfile`.
15. **Private Room Membership Gate (`/communityRooms/{roomId}/members/{memberUid}`)**: Users cannot join a private room unless they are the room creator, provide the matching `joinedViaCode == room.inviteCode`, or hold a valid `roomInvites/{roomId}_{uid}` document.
16. **Message Author Integrity (`/communityRooms/{roomId}/messages/{messageId}`)**: Creating a message with forged `authorUid != request.auth.uid` -> **PERMISSION_DENIED**.
17. **Reaction-Only Non-Author Updates**: Another room member updating a message's `text` or `imageUrl` (instead of only `reactions` + `updatedAt`) -> **PERMISSION_DENIED**.
18. **Invite Spoofing & Terminal Lock (`/roomInvites/{inviteId}`)**: Forging `fromUid != request.auth.uid` or mutating an invite after `status` becomes `'accepted'` or `'declined'` -> **PERMISSION_DENIED**.

