# VoiceCalc Firestore Security Specification

## Data Invariants
1. Every document lives under `/users/{userId}` and can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId` AND whose document `ownerId == request.auth.uid`.
2. No email, phone, or contact PII is stored in Firestore profile documents (Firebase Auth holds identity).
3. All document IDs (`userId`, `recordId`, `settingId`, `transactionId`) match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
4. Every write enforces strict schema validation (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` + validation helper on update), explicit type checks, string/number bounds, enum restrictions, and server timestamps (`request.time`).
5. `ownerId` and `createdAt` are immutable after creation.

## Dirty Dozen Payloads (Must Return `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/u1/calc_history/r1`.
2. Authenticated user `u2` reading `/users/u1/finance_transactions/t1`.
3. User `u1` creating `/users/u1/calc_history/r1` with `ownerId: "u2"` (identity spoofing).
4. User `u1` creating `/users/u1/calc_history/r1` with shadow field `isAdmin: true`.
5. User `u1` creating `/users/u1/calc_history/r1` with `inputMethod: "hacked"`.
6. User `u1` creating `/users/u1/calc_history/r1` with `normalizedExpression` > 500 chars.
7. User `u1` creating `/users/u1/calc_settings/prefs` with invalid currency `"INVALID_CUR"`.
8. User `u1` creating `/users/u1/finance_transactions/t1` with `amount: -10`.
9. User `u1` creating `/users/u1/finance_transactions/t1` with `transaction_date: "03/01/2026"`.
10. User `u1` updating `/users/u1/finance_transactions/t1` to change `ownerId` or `createdAt`.
11. User `u1` updating `/users/u1/finance_transactions/t1` with a forged client `updatedAt` timestamp (`!= request.time`).
12. User `u1` with `email_verified: false` attempting to create `/users/u1/finance_transactions/t1`.
