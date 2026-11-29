# Sign in with Microsoft Entra ID

How to switch on real sign-in (#494). The app is built for it, and nothing here is on until you set the variables below and turn the dev switcher off. With the variables unset the app behaves as it does today.

## How it works

- Authorization code flow with PKCE against one Entra tenant (`https://login.microsoftonline.com/<tenant>/v2.0`, never `common` or `organizations`).
- Who may sign in is decided in Entra: the enterprise application requires user assignment. Roles are not read from Entra; they stay in the app (Admin -> Users).
- First sign-in of an Entra account:
  1. A User already linked to that account (tenant id + object id) is that User. Their name, and their email unless another User holds it, are refreshed.
  2. Otherwise an active User with the same email (case-insensitive) and no Entra account yet is linked, once. Their role stays.
  3. Otherwise a new User is created as a **Viewer**. An Admin changes the role later.
  4. An email that belongs to a User linked to a different Entra account is refused ("contact an Admin"). Nothing is linked or created.
  5. A deactivated User is refused.
  From then on matching is on tenant id + object id only; the email is a contact field.
- The session is an encrypted cookie, valid 8 hours from sign-in (no sliding). Every request still loads the User from the database, so deactivating someone in Admin -> Users takes effect on their next request.
- Leavers: an Admin deactivates them in the app. Provisioning from Entra (SCIM) is a separate, future issue (#497).

## When is it used

| `NODE_ENV` / `ALLOW_DEV_AUTH_STUB` | Behaviour |
|---|---|
| Not production, or `ALLOW_DEV_AUTH_STUB=true` | The dev switcher (acting-user cookie), exactly as before. An Entra session is ignored. |
| Production without `ALLOW_DEV_AUTH_STUB=true` | Only an Entra session acts. If Entra is not fully configured, nobody can act and the sign-in route answers 503 (it fails closed). |

The current production deployment keeps `ALLOW_DEV_AUTH_STUB=true` (it is still development), so it has no real authentication until that variable is removed.

## 1. Register the application in Entra

In the Entra admin center (single tenant):

1. **App registrations -> New registration.** Name it (for example "Requirement"). Supported account types: **Accounts in this organizational directory only** (single tenant).
2. **Redirect URI:** platform **Web**, value `<AUTH_BASE_URL>/api/auth/callback`, for example `https://requirement.example.com/api/auth/callback`. Add `http://localhost:3000/api/auth/callback` as a second URI only if you will try it locally.
3. Note the **Application (client) ID** and the **Directory (tenant) ID** from the Overview page.
4. **Certificates & secrets -> New client secret.** Copy the secret **Value** at once (it is shown once) and note its expiry; sign-in stops when it expires, so put the renewal in a calendar. Certificate credentials are a possible later option.
5. **API permissions:** `openid`, `profile` and `email` (Microsoft Graph, delegated). No admin consent is needed for these. The app asks for the scopes `openid profile email` and calls no other API.
6. **Token configuration -> Add optional claim -> ID token -> `email`.** The app uses the `email` claim, and falls back to `preferred_username` when it looks like an email. A sign-in with neither is refused.
7. **Front-channel logout URL** (Authentication): `<AUTH_BASE_URL>/`, optional. Sign-out sends the browser to Entra's logout endpoint and back to `<AUTH_BASE_URL>/`; add that as a redirect URI too if Entra asks for it.
8. **Enterprise applications -> your app -> Properties -> Assignment required = Yes**, then **Users and groups** and assign who may sign in. Without this every account in the tenant could sign in and be created as a Viewer.

## 2. Set the variables

| Variable | Value |
|---|---|
| `AUTH_ENTRA_TENANT_ID` | The Directory (tenant) ID, a GUID. |
| `AUTH_ENTRA_CLIENT_ID` | The Application (client) ID. |
| `AUTH_ENTRA_CLIENT_SECRET` | The client secret value. |
| `AUTH_SESSION_SECRET` | 32 or more random characters, for example `openssl rand -base64 48`. Changing it signs everyone out. |
| `AUTH_BASE_URL` | The app's own origin, for example `https://requirement.example.com`. `https` unless it is `localhost`. The redirect URI and the post-logout URI are built from it, never from the request's Host header. |

Put them in the deployment's environment (Vercel project settings), never in the repository. `.env.example` lists them as commented placeholders. All five are needed: with some set and some missing, sign-in answers 503 and the server log names the missing variables (names only; values, tokens, codes and cookies are never logged).

## 3. Try it locally (stub off)

The stub is on whenever `NODE_ENV` is not production, so a trial needs a production build:

```bash
export AUTH_ENTRA_TENANT_ID=... AUTH_ENTRA_CLIENT_ID=... AUTH_ENTRA_CLIENT_SECRET=... 
export AUTH_SESSION_SECRET="$(openssl rand -base64 48)" AUTH_BASE_URL=http://localhost:3000
npm run build && npm run start      # ALLOW_DEV_AUTH_STUB must be unset
```

Open `http://localhost:3000/`, choose **Sign in with Microsoft**, and sign in with an assigned account. You land on `/home` as a Viewer (or as the linked User). The header shows your name and **Sign out**.

## 4. Go live

1. Set the five variables in Production.
2. Remove `ALLOW_DEV_AUTH_STUB` from Production (this is the switch that turns the dev switcher off and Entra sign-in on).
3. **Before the first sign-in, make sure an Admin User exists whose email is the first Admin's Entra email** (Admin -> Users, while the switcher is still on). Their first sign-in links to that row and keeps the Admin role. Without such a row the first sign-in creates a Viewer, and nobody can promote them from inside the app.
4. Redeploy and sign in with that Admin account. Then create or re-role the other Users in Admin -> Users.
5. To go back, set `ALLOW_DEV_AUTH_STUB=true` again.

## Troubleshooting

- **503 from `/api/auth/sign-in`:** Entra is not fully configured (see the server log for variable names), or Entra's discovery document could not be reached.
- **"Sign-in did not complete":** the state or nonce did not match (an old tab, or cookies blocked), the ID token did not validate (wrong tenant, audience or issuer, or expired), the account has no email claim, or the user denied consent.
- **"Your email is already linked to a different Microsoft account":** an Admin needs to look at the User; the app never merges two Entra accounts into one User.
- **"Your account is deactivated":** an Admin reactivates the User in Admin -> Users.
