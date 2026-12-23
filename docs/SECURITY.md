# Security and privacy

This describes what the code does. **No outside security review has been done.** Get one before a public launch.

## In place

- Passwords: Argon2id. Login takes the same path for unknown accounts, and is limited per address and per account.
- Access tokens last 15 minutes. Refresh tokens work once and are stored as hashes. Reusing an old one ends the session.
- Tokens are in the Keychain or Keystore on phones. The browser preview uses localStorage and is for development only.
- Role and account status are read from the database on every request, so a suspension or role change applies at once.
- Every request is checked with Zod before it reaches the database, which also blocks query injection.
- Uploads: type is read from the file itself, images are re-encoded (this removes location data), videos are converted by FFmpeg with network access blocked, and sizes and lengths are limited.
- Privacy rules for private accounts, blocks and followers-only posts are applied on the server for feeds, search, tags, comments, shares and direct links.
- Accounts under 18 start private, accept messages only from people they follow, and do not show when they are online.
- Two-factor secrets are encrypted in the database, codes work once, and attempts are limited.
- Stories and snaps are refused by the server the moment they expire, even with a valid link. A snap can be opened once, only by the person who received it.
- Screenshots cannot be prevented or reliably detected, and the app says so.
- Chat photos have signed links that stop working after one to two days, are only given to members of the chat, and are deleted with the message. People who have not accepted a request do not see photos in it.
- AI keys stay on the server. Only the text a person submits is sent. Rewriting a message needs consent in the request. There are per-person and daily budget limits.
- Moderators cannot browse messages. They see a message and its photo only when someone in that chat reports it.
- Data export, account deletion, device list and remote logout.

## Known limits

- **Chat is not end-to-end encrypted**, and the app says so. Messages are readable in the database.
- **Links to media in posts are long and random, but not access-checked.** Someone who has the link of a followers-only image can open it.
- A chat photo link works for anyone who has it until it expires.
- Two-factor login is optional, also for admins. Turn it on for every staff account.
- Date of birth is not verified.
- Automatic detection of harmful content is not built. Moderation depends on reports.
- The AI budget is checked before each request, so requests that run at the same moment can go slightly over it.
- `npm audit` reports issues in Expo's build tools and react-native-svg that have no compatible fix yet. The server's own production packages reported none on 22 December 2026.
