# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Tenant Ownership**: Every document under `/users/{userId}/...` belongs solely to `userId` (`request.auth.uid == userId && incoming().ownerId == userId`). No user can read, list, create, update, or delete another user's shop data or customer PII.
2. **Verified Identity**: All read/write operations require an authenticated Firebase user with `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot change after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **No Shadow Fields**: Every `create` checks both `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` uses action-scoped `affectedKeys().hasOnly(...)`.
5. **Path ID Hardening**: Single-document `get`, `create`, `update`, `delete` validate all path IDs with `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
6. **Master Gate & Relational Sync**:
   - Subcollection `transactions` requires the parent `/users/{userId}/customers/{customerId}` to exist (via `existsAfter` on create for batch seeding or `exists`/`getAfter`).
   - Creating a `credit` bill with a non-empty `customerId` verifies that the customer document exists after the atomic write (`existsAfter`).
7. **PII Isolation**: Shop `email`, `phone`, and customer `phone` live strictly under `/users/{userId}/...` and are readable only by `userId`.
8. **Temporal & Numeric Boundaries**: All numeric amounts, weights, and rates have strict lower/upper bounds; all strings enforce `.size()` and regex checks where applicable.

## 2. The "Dirty Dozen" Malicious Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-Tenant Read**: User A reads `/users/userB/customers/c1`.
2. **Shadow Field Injection on Bill**: Create bill with extra `{ "isAdmin": true }`.
3. **Owner Spoofing**: User A creates `/users/userA/expenses/e1` with `ownerId: "userB"`.
4. **Unverified Email Access**: User with `email_verified: false` writes `/users/userA/rates/today`.
5. **Timestamp Forgery**: Create bill with client-supplied `createdAt` not equal to `request.time`.
6. **Immortal Field Mutation**: Update customer changing `createdAt` or `ownerId`.
7. **Negative Balance Poisoning**: Update customer setting `balance: -5000`.
8. **Value Poisoning on Update**: Update daily rates setting `chicken: "free"`.
9. **Invalid Category Enum**: Create bill with `category: "mutton_hack"`.
10. **Credit Bill Without Customer ID**: Create bill with `paymentMethod: "credit", customerId: ""`.
11. **Path ID Poisoning**: Create expense with document ID containing spaces or > 128 chars.
12. **Blanket List Without Ownership**: User A lists `/users/userB/bills`.
