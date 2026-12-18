# Google Auth Setup (GCP + Supabase)

This guide covers setting up Google OAuth in Google Cloud Console and connecting it to Supabase for `uptime-relay-frontend`.

## 1. Google Cloud Console

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select your project.
2. Go to **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding / Audience**):
   - Choose **External** (unless restricting to your Google Workspace organization).
   - Fill in **App name**, **User support email**, and **Developer contact email**, then save.
3. Go to **APIs & Services → Credentials → + Create Credentials → OAuth client ID** (or **Google Auth Platform → Clients → + Create Client**):
   - **Application type**: `Web application`
   - **Name**: e.g. `UptimeRelay Supabase`
   - **Authorized JavaScript origins**:
     - `http://localhost:3000`
     - Your hosted/production URL (e.g. `https://3000-01ma423eb963v5dd595r8amcww-app.studios.litng.ai` or `https://junction-omega.vercel.app`)
   - **Authorized redirect URIs**:
     - `https://<YOUR_SUPABASE_PROJECT_REF>.supabase.co/auth/v1/callback`
     *(You can copy this exact URL from Supabase → Authentication → Providers → Google.)*
4. Click **Create** and copy the **Client ID** and **Client Secret**.

## 2. Supabase Dashboard

1. Go to **Authentication → Providers → Google** and toggle it **Enabled**.
2. Paste the **Client ID** and **Client Secret** from Google Cloud Console and click **Save**.
3. Go to **Authentication → URL Configuration**:
   - **Site URL**: Set to your frontend URL (e.g. `https://3000-01ma423eb963v5dd595r8amcww-app.studios.litng.ai` or `http://localhost:3000`).
   - **Redirect URLs**: Add your callback URLs:
     - `http://localhost:3000/auth/callback`
     - `https://<YOUR_DOMAIN>/auth/callback`

## 3. Frontend Environment (`.env.local`)

Create `.env.local` in `uptime-relay-frontend/`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<YOUR_SUPABASE_PROJECT_REF>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<YOUR_SUPABASE_ANON_KEY>
NEXT_PUBLIC_SITE_URL=https://<YOUR_DOMAIN>
```

> **Note for proxied dev environments (e.g. Lightning Studios):**  
> Ensure your host is listed in `allowedDevOrigins` in `next.config.ts` so Next.js dev resources (`/_next/*`) are not blocked.
