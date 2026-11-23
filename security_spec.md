# CONNECT PRO - Security Specification & Threat Model

## 1. Data Invariants
1. **Identity & Authorship**: A user can only author messages, stories, posts, and comments under their own verified `request.auth.uid`. Field spoofing of `senderId`, `authorId`, or `callerId` is strictly forbidden.
2. **Access Confinement**: Messages in a chat can only be read or written by participants declared in `chats/{chatId}.participantIds`.
3. **Immutability of History**: `createdAt`, `chatId`, `authorId`, `senderId`, and `type` cannot be mutated post-creation.
4. **Self-Escalation Prohibition**: Users cannot modify their own `role`, `isVerified`, or grant themselves admin rights.
5. **PII and Presence Security**: Sensitive settings are isolated; profile mutations only permitted by the profile owner or administrative accounts.
6. **Ephemeral Integrity**: Story creation must strictly enforce an expiration window (`expiresAt`).
7. **Anti-Tampering Call Signaling**: Only declared caller or receiver can update WebRTC signaling documents (`calls/{callId}`).
8. **Bounded Input Dimensions**: Enforce `.size()` guards on all text, arrays, and media strings to prevent Denial-of-Wallet (DoW) attacks.

## 2. The Dirty Dozen Payloads (Targeting Exploits to be Rejected)
1. **Payload 1 (Ghost Admin Escalation)**: Attempting to create or update a user document with `role: "admin"` as standard user.
2. **Payload 2 (Message Sender Impersonation)**: Creating a message with `senderId: "victim_uid"` while authenticated as `attacker_uid`.
3. **Payload 3 (Unauthorized Chat Snooping)**: Attempting to read `/chats/{chatId}/messages` where user's UID is absent from `chats/{chatId}.participantIds`.
4. **Payload 4 (Post Author Forgery)**: Creating a post with `authorId: "celebrity_uid"`.
5. **Payload 5 (Unbounded Payload Flooding)**: Sending a message with `content` string exceeding 5,000 characters or 1.5MB junk text.
6. **Payload 6 (Call Signal Hijacking)**: Injecting SDP answer or ICE candidate into a call where user is neither caller nor receiver.
7. **Payload 7 (Report Resolution Tampering)**: Setting `status: "resolved"` on a report as non-admin.
8. **Payload 8 (Retroactive Timestamp Manipulation)**: Submitting arbitrary past or future `createdAt` timestamps instead of server-verified time.
9. **Payload 9 (Deleted Chat Re-animation)**: Mutating immutable properties like `createdBy` on existing chat.
10. **Payload 10 (Unauthorized Friend Request Acceptance)**: Updating a friend request status to `accepted` when user is the sender (`fromUserId`) instead of receiver (`toUserId`).
11. **Payload 11 (Story Expiration Bypass)**: Creating a story with an `expiresAt` far into the future bypassing 24h lifetime.
12. **Payload 12 (Like-Count Fraud)**: Direct arbitrary incrementation of `likesCount` beyond legitimate single-like atomic update.

## 3. Test Runner Invariant Checks
- Every collection rejects unauthorized reads and writes (`PERMISSION_DENIED`).
- Catch-all root match blocks unauthenticated and unbounded queries.
- Admin privileges verified via server-side admin document `/admins/$(request.auth.uid)` or authenticated verified admin email (`dipakchaudhary.com.np@gmail.com`).
