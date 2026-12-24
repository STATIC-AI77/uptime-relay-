# Backend Contract Specification: Razorpay Test Mode Escrow Flow

This document defines the exact API contract the UptimeRelay frontend expects from the backend for Razorpay Test Mode escrow checkout, gate-scan capture, and offline demo fallback.

---

## 1. Security Rules (Non-Negotiable)
- Never expose Razorpay `key_secret` to the frontend.
- Only return the public `keyId` (`rzp_test_...`) and `orderId` from `POST /api/swaps/:id/payment/order`.
- Use **manual capture** (`payment_capture: 0` / authorize-only) when creating the Razorpay order so funds are **held** on checkout and **captured** only when the gate QR is scanned.
- Verify the Razorpay HMAC-SHA256 signature (`order_id + "|" + payment_id`) server-side in `/payment/verify`.
- If Razorpay env keys (`RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`) are missing, gracefully return `mode: "SIMULATED"` so the app still works without crashing.

---

## 2. Shared Data Model Additions

### Swap object (`MarketplaceSwap`)
Add these fields to every swap returned by the API:
```json
{
  "razorpayOrderId": "order_Q1AbCdEfGhIjKl",
  "razorpayPaymentId": "pay_Q1MnOpQrStUvWx",
  "paymentStatus": "PENDING",
  "escrowBreakdown": {
    "partMrpInr": 1450,
    "bountyInr": 218,
    "platformFeeInr": 29,
    "totalInr": 1697,
    "swapMode": "BORROW_REPLACE"
  }
}
```

- `paymentStatus`: `"PENDING" | "AUTHORIZED" | "CAPTURED" | "SIMULATED"`
- `escrowBreakdown.swapMode`: `"BORROW_REPLACE" | "DIRECT_BUY"`
- **Breakdown rules:**
  - `BORROW_REPLACE`:
    - `bountyInr = Math.round(partMrpInr * 0.15)`
    - `platformFeeInr = Math.round(partMrpInr * 0.02)`
    - `totalInr = partMrpInr + bountyInr + platformFeeInr`
  - `DIRECT_BUY`:
    - `bountyInr = 0`
    - `platformFeeInr = Math.round(partMrpInr * 0.02)`
    - `totalInr = partMrpInr + platformFeeInr`

---

## 3. Required Endpoints

### A. `POST /api/swaps/:id/payment/order`
Creates a Razorpay Test Mode **authorize-only** order for the swap's escrow total.

- **Auth:** Same auth header as other swap routes (`Authorization: Bearer <supabase_jwt>`).
- **Request Body:** `{}` (empty JSON object; backend computes the amount from the swap record so the client cannot tamper with prices).
- **Response (`200 OK`) — Live Razorpay Mode:**
```json
{
  "mode": "RAZORPAY",
  "orderId": "order_Q1AbCdEfGhIjKl",
  "amountPaise": 169700,
  "currency": "INR",
  "keyId": "rzp_test_xxxxxxxxxxxxx",
  "escrowBreakdown": {
    "partMrpInr": 1450,
    "bountyInr": 218,
    "platformFeeInr": 29,
    "totalInr": 1697,
    "swapMode": "BORROW_REPLACE"
  }
}
```
- **Response (`200 OK`) — Keys Not Configured (`SIMULATED` fallback):**
```json
{
  "mode": "SIMULATED",
  "orderId": null,
  "amountPaise": 169700,
  "currency": "INR",
  "keyId": null,
  "escrowBreakdown": {
    "partMrpInr": 1450,
    "bountyInr": 218,
    "platformFeeInr": 29,
    "totalInr": 1697,
    "swapMode": "BORROW_REPLACE"
  }
}
```
- **Errors:**
  - `404` if swap `:id` doesn't exist
  - `409` if escrow is already locked or captured

---

### B. `POST /api/swaps/:id/payment/verify`
Verifies the Razorpay payment signature (or accepts offline demo simulation), locks escrow, and **issues the Returnable Gate Pass (RGP)** in one step.

- **Request Body (Razorpay flow):**
```json
{
  "razorpay_payment_id": "pay_Q1MnOpQrStUvWx",
  "razorpay_signature": "a1b2c3d4e5f6..."
}
```
- **Request Body (Offline/Demo Fallback flow):**
```json
{
  "simulate": true
}
```
- **Backend actions:**
  1. For Razorpay: verify HMAC-SHA256 signature using `swap.razorpayOrderId + "|" + razorpay_payment_id` and `RAZORPAY_KEY_SECRET`.
  2. Set `swap.paymentStatus = "AUTHORIZED"` (or `"SIMULATED"` for fallback) and save `razorpayPaymentId`.
  3. Advance swap status (e.g. `RGP_ISSUED`) and generate the RGP token linked to this swap.
- **Response (`200 OK`):**
```json
{
  "swap": {
    "id": "swp_12345",
    "sku": "SKF-6205-2RS",
    "status": "RGP_ISSUED",
    "partMrpInr": 1450,
    "bountyInr": 218,
    "escrowInr": 1697,
    "tier": 1,
    "createdAt": "2026-12-24T14:00:00.000Z",
    "razorpayOrderId": "order_Q1AbCdEfGhIjKl",
    "razorpayPaymentId": "pay_Q1MnOpQrStUvWx",
    "paymentStatus": "AUTHORIZED",
    "escrowBreakdown": {
      "partMrpInr": 1450,
      "bountyInr": 218,
      "platformFeeInr": 29,
      "totalInr": 1697,
      "swapMode": "BORROW_REPLACE"
    }
  },
  "rgp": {
    "token": "RGP-7F3A-99B1",
    "swapId": "swp_12345",
    "status": "ACTIVE",
    "issuedAt": "2026-12-24T14:05:00.000Z",
    "expiresAt": "2026-12-25T14:05:00.000Z"
  },
  "paymentStatus": "AUTHORIZED",
  "escrowBreakdown": {
    "partMrpInr": 1450,
    "bountyInr": 218,
    "platformFeeInr": 29,
    "totalInr": 1697,
    "swapMode": "BORROW_REPLACE"
  }
}
```
- **Errors:**
  - `400` if signature is invalid
  - `404` if swap `:id` doesn't exist

---

### C. `GET /api/rgp/verify/:token` *(extend existing endpoint)*
When Gate Security opens/scans the QR code, the backend must **capture** the held Razorpay payment (if currently `AUTHORIZED`) and return the updated payment fields.

- **Backend actions:**
  1. Validate `:token`.
  2. If linked swap has `paymentStatus === "AUTHORIZED"` and a `razorpayPaymentId`, call Razorpay's capture API (`POST /v1/payments/{id}/capture` with `amount: totalInr * 100`, `currency: "INR"`).
  3. Update `swap.paymentStatus = "CAPTURED"` and mark the 3-way split as dispatched (idempotent: repeated scans should still return `CAPTURED` without double-capturing).
  4. *(Optional if WebSocket/realtime is enabled)* Broadcast the `payment.updated` event below.
- **Response (`200 OK`):**
Keep all existing fields (`verified`, `gatePass`, `swap`) and add:
```json
{
  "verified": true,
  "gatePass": { "...existing fields..." },
  "swap": { "...existing fields..." },
  "paymentStatus": "CAPTURED",
  "razorpayPaymentId": "pay_Q1MnOpQrStUvWx",
  "escrowBreakdown": {
    "partMrpInr": 1450,
    "bountyInr": 218,
    "platformFeeInr": 29,
    "totalInr": 1697,
    "swapMode": "BORROW_REPLACE"
  }
}
```

---

## 4. Optional Realtime Event (Cross-Device Live Update)
Same-browser tabs already sync automatically via `BroadcastChannel`. For **phone-scan → laptop Crisis Console** live updates, push this event over WebSocket (`NEXT_PUBLIC_WS_URL`):
```json
{
  "v": 1,
  "id": "evt-pay-001",
  "type": "payment.updated",
  "at": "2026-12-24T14:10:00.000Z",
  "source": "server",
  "payload": {
    "swapId": "swp_12345",
    "rgpToken": "RGP-7F3A-99B1",
    "paymentStatus": "CAPTURED",
    "razorpayPaymentId": "pay_Q1MnOpQrStUvWx",
    "escrowBreakdown": {
      "partMrpInr": 1450,
      "bountyInr": 218,
      "platformFeeInr": 29,
      "totalInr": 1697,
      "swapMode": "BORROW_REPLACE"
    }
  }
}
```

---

## 5. CORS & Error Format
- Standard error shape: `{ "error": "Human readable message", "code": "SIGNATURE_INVALID" }`.
- Ensure `POST /api/swaps/:id/payment/order`, `POST /api/swaps/:id/payment/verify`, and `GET /api/rgp/verify/:token` allow requests from the frontend origin with `Authorization` and `Content-Type` headers.
