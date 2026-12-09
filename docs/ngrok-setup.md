# Ngrok setup for M-Pesa callbacks

Safaricom Daraja must `POST` payment results to a **public HTTPS** URL. Your API runs on `localhost`, so Ngrok creates a temporary public tunnel to it.

This guide is for **Windows + PowerShell** (Cursor / VS Code terminals).

---

## What you need

| Item | Where it comes from |
|------|---------------------|
| Ngrok CLI | Install on your PC |
| Ngrok authtoken | [Ngrok dashboard](https://dashboard.ngrok.com/get-started/your-authtoken) (your account) |
| App running locally | `npm run dev` (default port from `.env` `PORT`, often `3000`) |
| `MPESA_WEBHOOK_SECRET` | You generate it (already in `.env` if you followed project hardening) |
| `MPESA_CALLBACK_URL` | Ngrok HTTPS host + webhook path (you paste into `.env`) |

Ngrok does **not** provide `MPESA_WEBHOOK_SECRET`. That secret is yours; Ngrok only gives the public host.

---

## 1. Install Ngrok

```powershell
winget install ngrok.ngrok
```

After install, Winget may say: *Path environment variable modified; restart your shell*.

**Do one of:**

- Close the terminal tab and open a **new** one, or  
- Fully quit and reopen **Cursor**, or  
- Use the full path commands in [§ PATH not found](#error-ngrok-is-not-recognized)

Check version:

```powershell
ngrok version
```

Or full path:

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" version
```

You want a recent agent (this project was verified with **3.39.x**). If you see **3.3.x**, update — see [§ Agent too old](#error-agent-version-too-old-err_ngrok_121).

---

## 2. Add your Ngrok authtoken (once per machine)

1. Sign up / log in: [https://dashboard.ngrok.com](https://dashboard.ngrok.com)  
2. Open **Your Authtoken**: [https://dashboard.ngrok.com/get-started/your-authtoken](https://dashboard.ngrok.com/get-started/your-authtoken)  
3. Copy the token (this is **not** `APP_API_KEY` or `MPESA_WEBHOOK_SECRET`)  
4. Run:

```powershell
ngrok config add-authtoken PASTE_YOUR_NGROK_TOKEN_HERE
```

Full-path variant:

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" config add-authtoken PASTE_YOUR_NGROK_TOKEN_HERE
```

You should see a success message. Config is stored under something like:

`C:\Users\<you>\AppData\Local\ngrok\ngrok.yml`

---

## 3. Start the app, then the tunnel

Use **two terminals**.

### Terminal A — API

```powershell
cd "C:\Users\ENVY 14\OneDrive\Desktop\personal-challenge-projects\mpesa-app"
npm run dev
```

Confirm it prints something like `Server running on http://localhost:3000` (or your `PORT`).

### Terminal B — Ngrok

```powershell
ngrok http 3000
```

If your `.env` uses another port, match it:

```powershell
ngrok http 8000
```

Full-path variant:

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" http 3000
```

Leave this terminal **running**. Closing it kills the public URL.

---

## 4. Copy the public HTTPS URL

In the Ngrok terminal UI, find **Forwarding**:

```text
Forwarding   https://a1b2-102-68.ngrok-free.app -> http://localhost:3000
```

The host is:

```text
https://a1b2-102-68.ngrok-free.app
```

Optional inspector while Ngrok is running: open [http://127.0.0.1:4040](http://127.0.0.1:4040) in a browser to see requests (useful when debugging callbacks).

---

## 5. Wire `.env`

You need **both**:

```env
MPESA_WEBHOOK_SECRET="your-long-random-secret"
MPESA_CALLBACK_URL="https://YOUR-NGROK-HOST/api/payments/webhook/your-long-random-secret"
```

Rules:

1. Host must be the **HTTPS** Ngrok URL (no trailing slash on the host alone).  
2. Path must be exactly: `/api/payments/webhook/<same value as MPESA_WEBHOOK_SECRET>`.  
3. `MPESA_CALLBACK_URL` must equal what Daraja will call — that is how Safaricom reaches your webhook.

Example shape (fake values):

```env
MPESA_WEBHOOK_SECRET="a1b2c3d4e5f6..."
MPESA_CALLBACK_URL="https://a1b2-102-68.ngrok-free.app/api/payments/webhook/a1b2c3d4e5f6..."
```

Then **restart** Terminal A (`Ctrl+C`, then `npm run dev`) so `src/config/env.ts` reloads.

Free Ngrok hostnames usually **change every time** you restart `ngrok http …`. Update `MPESA_CALLBACK_URL` and restart the app whenever the host changes.

---

## 6. Quick verification checklist

1. `GET http://localhost:3000/health` → `{ "status": "ok" }`  
2. Ngrok Forwarding HTTPS is up  
3. In browser or REST client, open:  
   `https://YOUR-NGROK-HOST/health`  
   (free tier may show an interstitial once; for APIs, Daraja POSTs usually still work — if blocked, use Ngrok’s docs for free-tier headers / paid plan)  
4. `MPESA_CALLBACK_URL` matches current host + webhook secret  
5. STK Push → phone prompt → callback appears in Ngrok inspector (`4040`) and in your `CallbackLog` table  

Protected payment routes still need `X-API-Key: <APP_API_KEY>` (see `test.http`). The webhook uses the path secret only.

---

## Common errors and fixes

### Error: `ngrok` is not recognized

**Cause:** Shell started before Winget updated `PATH`, or Cursor never reloaded env.

**Fix (session-only):**

```powershell
$env:Path += ";$env:LOCALAPPDATA\Microsoft\WinGet\Links"
ngrok version
```

**Fix (commands without PATH):**

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" version
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" http 3000
```

**Fix (permanent for Cursor):** Quit Cursor completely and reopen, then open a new terminal.

---

### Error: Agent version too old (`ERR_NGROK_121`)

Example message:

> Your ngrok-agent version "3.3.1" is too old. The minimum supported agent version … is "3.30.0".

**Cause:** Winget installed an old binary; your Ngrok account requires a newer agent.

**Fix:**

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" update
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" version
```

Confirm you see **3.30+** (e.g. `3.39.13`). Then:

```powershell
& "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe" http 3000
```

**Note:** There may be an old `ngrok.exe` under `WinGet\Packages\...` still reporting 3.3.1. Prefer the **Links** shim above after `ngrok update`.

Alternative: download the latest Windows build from [https://ngrok.com/download](https://ngrok.com/download).

---

### Error: authentication failed / invalid authtoken

**Cause:** Token missing, mistyped, or never configured.

**Fix:** Copy a fresh token from the [dashboard](https://dashboard.ngrok.com/get-started/your-authtoken) and run `ngrok config add-authtoken …` again.

---

### Error: tunnel starts but callbacks never hit your app

Check in order:

1. Is `npm run dev` still running on the **same port** Ngrok forwards to?  
2. Is `MPESA_CALLBACK_URL` still the **current** Ngrok host? (Restarting Ngrok changes free hosts.)  
3. Does the path include `/api/payments/webhook/<MPESA_WEBHOOK_SECRET>` with the **exact** secret?  
4. Did you restart Node after editing `.env`?  
5. Open [http://127.0.0.1:4040](http://127.0.0.1:4040) — do you see Daraja’s POST?  
   - **No request in 4040** → Daraja isn’t reaching Ngrok (wrong URL in STK request / env).  
   - **Request in 4040, 401 from app** → webhook secret mismatch.  
   - **200 from app** → check DB `CallbackLog` / `Transaction` next.

---

### Error: `Missing required environment variable: MPESA_CALLBACK_URL`

**Cause:** Empty or unset in `.env`; `src/config/env.ts` fails fast on boot.

**Fix:** Set a full HTTPS callback URL (with webhook path), save, restart `npm run dev`.

---

### Winget: “Found an existing package… No applicable upgrade”

**Cause:** Winget’s catalog/installer mapping may not upgrade cleanly on your machine.

**Fix:** Use `ngrok update` on the Links binary (see above), or install from [ngrok.com/download](https://ngrok.com/download).

---

## Command cheat sheet

```powershell
# Prefer after PATH works:
ngrok version
ngrok config add-authtoken YOUR_NGROK_TOKEN
ngrok http 3000

# Always-safe full path (Windows Winget Links):
$ngrok = "$env:LOCALAPPDATA\Microsoft\WinGet\Links\ngrok.exe"
& $ngrok version
& $ngrok update
& $ngrok config add-authtoken YOUR_NGROK_TOKEN
& $ngrok http 3000

# App
npm run dev
```

`.env` shape:

```env
PORT=3000
MPESA_WEBHOOK_SECRET="..."
MPESA_CALLBACK_URL="https://<ngrok-host>/api/payments/webhook/<same-secret>"
```

---

## Related docs

- [README.md](../README.md) — project quick start  
- [mpesa-app-project-guide.md](../mpesa-app-project-guide.md) — architecture & API security  
- [test.http](../test.http) — sample authenticated requests  
- [Ngrok docs](https://ngrok.com/docs) — official reference  
