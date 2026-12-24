# Backend Requirements — UptimeRelay

This document lists every backend change required to support the updated frontend (Google Auth + Supabase JWT, `proxy.ts`, single-owner organization management, marketplace org separation, and live RGP verification).

---

## 1. CORS Configuration (Immediate Fix)

Browser requests send `Content-Type: application/json` and `Authorization: Bearer <token>`, triggering `OPTIONS` preflight requests. Currently, Lightning Studios dev origins are being rejected with `403 Origin not allowed`.

Update CORS middleware:
- **Allowed origins:**
  - `http://localhost:3000`
  - `https://junction-omega.vercel.app`
  - `https://3000-01makzxzwwae10pgk10zxrdtx4-app.studios.litng.ai` (or pattern `*.studios.litng.ai` for Lightning Studios dev previews)
- **Allowed methods:** `GET, POST, PATCH, PUT, DELETE, OPTIONS`
- **Allowed headers:** `Content-Type, Authorization, x-demo-reset-secret`
- **Credentials / Preflight:** Return `204` / `200` on `OPTIONS` with the headers above.

---

## 2. Supabase JWT Auth Middleware

Verify `Authorization: Bearer <supabase_access_token>` on protected routes using the Supabase JWT secret or `supabase.auth.getUser(token)`.

Rules:
- Extract `user.id` and `user.email` from the **verified JWT** (never trust `userId` from the request body alone).
- Return `401` (`{ "error": "Unauthorized" }`) when missing or invalid on protected endpoints.
- Return `403` (`{ "error": "Forbidden" }`) when a user tries to modify or delete an organization or inventory listing they do not own.
- **Public (no auth required):**
  - `GET /health`
  - `GET /api/rgp/verify/:token` (so gate security can scan QR codes without logging in)

---

## 3. Organization / Unit Schema

Ensure the org/unit model stores:

```ts
export interface Unit {
  id: string;
  name: string;
  status: "ONLINE" | "DEGRADED" | "OFFLINE" | "UNKNOWN";
  lastPingAt: string | null; // ISO-8601
  type?: "FACTORY" | "DEALER" | "FABRICATOR" | string;
  zone?: "HINGNA_MIDC" | "BUTIBORI_MIDC" | "MIHAN" | string;
  gstin?: string;
  trustScore?: number;
  ownerUserId?: string; // Supabase auth.users.id
}
```

---

## 4. Required Endpoints

### 4.1 `POST /api/orgs/ensure` *(update existing)*

Creates or retrieves the authenticated user's organization.

- **Auth:** `Authorization: Bearer <jwt>`
- **Request:**
  ```json
  {
    "userId": "supabase-user-uuid",
    "email": "operator@company.com",
    "orgName": "Nagpur Agro Industries",
    "zone": "HINGNA_MIDC",
    "type": "FACTORY"
  }
  ```
  - All fields except `userId` are optional.
  - Prefer `user.id` and `user.email` from the verified JWT over the request body.
- **Response (`200` or `201`):**
  ```json
  {
    "org": {
      "id": "unit_nagpur_agro_14",
      "name": "Nagpur Agro Industries",
      "status": "ONLINE",
      "lastPingAt": null,
      "type": "FACTORY",
      "zone": "HINGNA_MIDC",
      "gstin": "27AAAAA0000A1Z5",
      "trustScore": 85
    },
    "created": false
  }
  ```
- **Errors:** `401` if unauthenticated.

---

### 4.2 `GET /api/orgs/me` *(new)*

Returns the authenticated user's organization.

- **Auth:** `Authorization: Bearer <jwt>`
- **Response (`200`):**
  ```json
  {
    "org": {
      "id": "unit_nagpur_agro_14",
      "name": "Nagpur Agro Industries",
      "status": "ONLINE",
      "lastPingAt": null,
      "type": "FACTORY",
      "zone": "HINGNA_MIDC",
      "gstin": "27AAAAA0000A1Z5",
      "trustScore": 85
    }
  }
  ```
- **Errors:**
  - `401` if unauthenticated.
  - `404` if no org exists yet (frontend automatically falls back to `POST /api/orgs/ensure`).

---

### 4.3 `PATCH /api/orgs/:orgId` *(new)*

Updates the authenticated user's organization profile.

- **Auth:** `Authorization: Bearer <jwt>` (caller must own `:orgId`)
- **Request:** *(all fields optional)*
  ```json
  {
    "name": "Nagpur Agro Industries Pvt Ltd",
    "zone": "BUTIBORI_MIDC",
    "type": "FACTORY",
    "gstin": "27AAAAA0000A1Z5"
  }
  ```
- **Response (`200`):**
  ```json
  {
    "org": {
      "id": "unit_nagpur_agro_14",
      "name": "Nagpur Agro Industries Pvt Ltd",
      "status": "ONLINE",
      "lastPingAt": null,
      "type": "FACTORY",
      "zone": "BUTIBORI_MIDC",
      "gstin": "27AAAAA0000A1Z5",
      "trustScore": 85
    }
  }
  ```
- **Errors:**
  - `400` validation error (`{ "error": "...", "details": [...] }`)
  - `401` unauthenticated
  - `403` caller does not own `:orgId`
  - `404` org not found

---

### 4.4 `DELETE /api/inventory/:itemId` *(new)*

Deletes an inventory listing belonging to the caller's organization.

- **Auth:** `Authorization: Bearer <jwt>` (caller must own the listing's `unitId`)
- **Response (`200`):**
  ```json
  {
    "deleted": true
  }
  ```
- **Errors:**
  - `401` unauthenticated
  - `403` listing belongs to another organization
  - `404` listing not found

---

### 4.5 `GET /api/inventory` *(verify existing filters)*

Used by `/marketplace` (**Browse network** vs **My listings**) and `/org`.

- **Query params:**
  - `excludeUnitId=<myOrgId>` — returns listings from **other** orgs (Browse network)
  - `unitId=<myOrgId>` — returns **only** the caller's listings (My listings & `/org`)
  - `category=<CATEGORY>` — optional filter (`BEARING`, `V_BELT`, `PROXIMITY_SENSOR`, `SOLENOID_VALVE`, `VFD_DRIVE`, `HYDRAULIC_VALVE`, `OTHER`)
- **Response (`200`):**
  ```json
  {
    "count": 1,
    "items": [
      {
        "id": "inv_123",
        "unitId": "unit_nagpur_agro_14",
        "sellerName": "Nagpur Agro Industries",
        "sku": "SKF-6205-2RS",
        "partName": "Deep Groove Ball Bearing 6205-2RS",
        "brand": "SKF",
        "category": "BEARING",
        "quantity": 4,
        "unitPriceInr": 650,
        "imageUrls": ["https://..."],
        "validFrom": "2026-01-01",
        "validUntil": "2026-12-31",
        "details": "Sealed, unused spare stock",
        "createdAt": "ISO-8601"
      }
    ]
  }
  ```

---

### 4.6 `GET /api/rgp/verify/:token` *(verify existing fields)*

Used by both `/rgp/:token` and `/rgp/verify/:token`. The frontend no longer hardcodes `SWAP-4471` or GSTIN values.

- **Auth:** Public (no JWT required)
- **Response (`200`):**
  ```json
  {
    "verified": true,
    "gatePass": {
      "token": "RGP-...",
      "swapId": "swp_...",
      "borrowerUnitId": "unit_...",
      "lenderUnitId": "unit_...",
      "borrowerGstin": "27...",
      "lenderGstin": "27...",
      "sku": "SKF-6205-2RS",
      "partName": "Deep Groove Ball Bearing",
      "quantity": 1,
      "issuedAt": "ISO-8601",
      "expiresAt": "ISO-8601",
      "status": "ACTIVE"
    },
    "swap": {
      "id": "swp_...",
      "status": "RGP_ISSUED"
    }
  }
  ```
- **Invalid/Unknown token (`404` or `200`):**
  ```json
  {
    "verified": false,
    "message": "Invalid or unknown RGP token"
  }
  ```

---

## 5. Error Response Format

The frontend parses errors in this format:
```json
{
  "error": "Human-readable error message",
  "code": "OPTIONAL_ERROR_CODE",
  "details": [
    { "path": ["fieldName"], "message": "Validation reason" }
  ]
}
```

---

## 6. Optional Enhancements (For Full Live Parity)

1. **Image uploads to Supabase Storage / S3:**
   - Currently, the frontend sends images as base64 data URLs in JSON to:
     - `POST /api/inventory` (`images: [{ base64, mimeType }]`)
     - `POST /api/uploads/shelf-photo` (`{ pingId, imageBase64, mimeType }`)
     - `POST /api/crisis/search` (`{ imageBase64 }`)
     - `POST /api/inventory/ingest` (`{ contentBase64 }`)
     - `POST /api/rgp/verify-return/:token` (`{ imageBase64 }`)
   - Recommended: decode base64 on the backend, upload to a Supabase Storage bucket, and return `https://...` URLs in `imageUrls` / `photoUrl` instead of storing raw base64 in the database.

2. **WebSocket endpoint (`NEXT_PUBLIC_WS_URL`):**
   - Emit events matching `contract/events.ts`: `unit.ping`, `unit.status_changed`, `crisis.updated`, `rgp.redeemed`, `inventory.updated`.
   - Without a WS endpoint, realtime pings only sync across tabs in the same browser via `BroadcastChannel` (not laptop → phone).

3. **Dedicated read endpoints (currently derived from `/api/cluster/immunity`):**
   - `GET /api/crises` → `{ crises, units, generatedAt }`
   - `GET /api/storekeeper/:unitId` → `{ unit, recentPings, activeCrises }`
   - `GET /api/immunity` → `{ records, generatedAt }`
