# Deployment

**This has not been deployed anywhere yet.** These steps describe what the code needs.

## Before you launch

1. Change `app.vybex.mobile` in apps/mobile/app.json to an identifier you own, and check that the name VYBEX is free to use as a trademark.
2. Write the privacy policy, terms and community rules. Both app stores require them, and also a way to delete an account (built in) and to report and block (built in).
3. Check the rules for minors and personal data where you operate, such as India's DPDP Act and GDPR.
4. Read [SECURITY.md](SECURITY.md) and close the known limits that apply to you.

## Server

Build the image, or run everything with Docker:

```
docker compose --profile full up -d --build
```

Settings that production needs:

| Setting | Value |
|---|---|
| NODE_ENV | production |
| JWT_SECRET, CODE_SECRET | Different random values of at least 32 characters |
| MONGO_URL, REDIS_URL | With passwords, and not reachable from the internet |
| SMTP_URL, MAIL_FROM | Required. The server refuses to start without SMTP_URL. |
| STORAGE_DRIVER | s3, with the S3_ settings |
| CORS_ORIGINS | The address of the admin panel |
| TRUST_PROXY | Number of proxies in front of the server, usually 1. Rate limits are wrong without it. |
| AI_PROVIDER | A real provider, or off. The server refuses to start with mock. |

- In the S3 bucket, make only the folder `u/` public. Chat photos are in `p/` and must stay private: the server hands them out itself.
- Put an HTTPS proxy with WebSocket support in front of port 4000.
- To run more than one server, set RUN_WORKER=false on them and start jobs separately with `node dist/worker.js`. Socket.IO already shares events through Redis. Clients use WebSocket only, so sticky sessions are not needed.
- Never change CODE_SECRET after launch. Two-factor secrets are encrypted with it, so people would be locked out except for their backup codes.
- Back up MongoDB, and test restoring it.

To make the first admin, register in the app, then run in mongosh:

```
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

## Admin panel

`npm run build:admin` creates apps/admin/dist. Serve it from a web server that sends /api and /media to the API. Limit who can reach it.

## App

```powershell
cd apps/mobile
npx eas-cli init
npx eas-cli build --platform android
```

Set EXPO_PUBLIC_API_URL to your HTTPS address in the EAS environment first. A release build stops at start without it.
