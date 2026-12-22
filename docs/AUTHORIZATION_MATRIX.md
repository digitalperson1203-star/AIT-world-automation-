# Explicit Resource Authorization Matrix

This document defines the strict, server-side enforced security boundaries for all roles in the AIT Service Portal.
The client UI is not a security boundary; every API endpoint must independently verify authentication, role, ownership, and valid state transitions.

---

## Authorization Permission Matrix

| Action | Company Admin | Field Engineer | Customer Account | Anonymous / Public |
| :--- | :---: | :---: | :---: | :---: |
| **View all tickets** | ✅ Allowed | ❌ Denied (403) | ❌ Denied (403) | ❌ Denied (401) |
| **View own assigned ticket** | ✅ Allowed | ✅ Allowed (own) | ❌ Denied (403) | ❌ Denied (401) |
| **View own created ticket** | ✅ Allowed | ❌ Denied (403) | ✅ Allowed (own) | ❌ Denied (401) |
| **Create ticket** | ✅ Allowed | ❌ Denied (403) | ✅ Allowed (own) | ❌ Denied (401) |
| **Assign engineer** | ✅ Allowed | ❌ Denied (403) | ❌ Denied (403) | ❌ Denied (401) |
| **Start ticket work** | ✅ Allowed | ✅ Allowed (own) | ❌ Denied (403) | ❌ Denied (401) |
| **Submit resolution** | ✅ Allowed | ✅ Allowed (own) | ❌ Denied (403) | ❌ Denied (401) |
| **Close ticket (OTP verified)** | ✅ Allowed | ❌ Denied (403) | ✅ Allowed (own) | ❌ Denied (401) |
| **Reopen ticket** | ✅ Allowed | ❌ Denied (403) | ✅ Allowed (own) | ❌ Denied (401) |
| **QR verify service record** | ✅ Allowed | ✅ Allowed | ✅ Allowed | ✅ Limited (safe DTO only) |
| **Google Sheets sync** | ✅ Allowed | ❌ Denied (403) | ❌ Denied (403) | ❌ Denied (401) |
| **View customer directory** | ✅ Allowed | ❌ Denied (403) | ❌ Denied (403) | ❌ Denied (401) |
| **View engineer directory** | ✅ Allowed | ✅ Allowed (self only) | ❌ Denied (403) | ❌ Denied (401) |
| **Download ticket attachment** | ✅ Allowed | ✅ Allowed (own ticket) | ✅ Allowed (own ticket) | ❌ Denied (401) |

---

## Security Verification Guarantees

1. **Authentication:** All protected endpoints require a signed, tamper-proof session cookie (`ait_session`) or HTTP authorization token signed with HMAC-SHA256.
2. **Role Verification:** Roles (`company`, `engineer`, `customer`) are cryptographically sealed in the session and checked server-side on every request using `requireRole()`.
3. **Multi-Tenant Ownership:** 
   - Customers may strictly only access tickets where `ticket.customerId === session.id`.
   - Engineers may strictly only access tickets where `ticket.engineerId === session.id`.
   - Enforced by `requireTicketAccess()` and `requireTicketOwner()`.
4. **State Machine Invariants:**
   - Status changes cannot skip lifecycle stages (e.g. cannot transition directly from `NEW` to `CLOSED`).
   - Engineers can never close tickets directly; closure requires verified customer OTP.
   - Enforced by `canTransitionTicketStatus()` and `verifyAllowedTransition()`.
5. **Data Minimization:**
   - Responses are mapped through DTO serializers (`toCustomerTicketDto`, `toEngineerTicketDto`) before sending to clients.
   - Internal engineer notes, database internal cuid/id, audit metadata, and administrator sync status are strictly omitted from customer view.
