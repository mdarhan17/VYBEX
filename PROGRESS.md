# Progress

**Current phase:** 2. The main features of phases 1 and 2 are built. Last updated 22 December 2026.

## Works

- **Accounts:** register, email code, login, Google sign-in, password reset, sessions and devices, 5-step onboarding, data export, deletion with 30 days to change your mind
- **Profiles:** picture, cover, bio, link, interests, private accounts, follow requests, block, mute, tabs for posts, memes, Shorts, videos, thoughts and saved
- **Feed:** For you (ranked), Following (by time), Trending, Videos, Discussions, plus the 8 Vybe modes
- **Posts:** text, photos and carousels, video up to 10 minutes, memes, polls, quotes, reposts, edit, delete, likes, saves, comments with replies, mentions, hashtags, not interested
- **MemeVerse:** hot, fresh and personal feeds, 8 categories, meme of the day, 8 original templates, editor with text, colours, outline, stickers, drawing, undo, drafts and AI captions
- **Shorts:** vertical feed, only the visible video plays, neighbours preload, double-tap like, comments, speed, mute, FFmpeg processing
- **Chat:** direct and group, photos, typing, online status, sent/delivered/read, replies, edit, delete, sending posts into a chat, message requests, mute, archive, offline outbox, catch-up after reconnecting
- **VYBE AI:** meme captions, post captions, hashtags, ideas, message rewriting and translation, assistant with history. Providers: Anthropic, OpenAI, Ollama, labelled sample
- **Discovery:** search for people, posts, memes, Shorts and tags, recent searches, trends for the world and 10 countries
- **Two-factor login:** authenticator app with QR code, 8 backup codes, also for Google sign-in
- **Voice notes:** record, send and play in chat
- **Stories:** photo or video for 24 hours, captions, text, stickers and drawing, close friends, viewers, 5 reactions, replies in chat
- **Snaps:** view-once photo or video in direct chats, streaks
- **Communities:** public and private, join requests, rules, moderators, bans, leaderboard
- **Meme battles:** challenges, hidden votes, countdown, winners, champions list, daily challenge
- **Meme chains:** remix with credit, branching tree, creators can turn remixes off
- **Videos:** titles, subscriptions separate from follows, playlists, watch history, continue where you stopped
- **Threads:** text posts with up to 10 parts
- **Safety:** reports, moderation queue, suspensions, audit log
- **Admin panel:** overview, reports, users, content, trends, health, AI usage, feature flags, audit log
- **Look:** dark, AMOLED and light themes

## Smaller items that are not finished

- Apple and phone sign-in. The server can check Apple tokens. The app buttons are disabled and say so. Phone codes are not built.
- Push notifications: code is in place on both sides, but has never been sent to a real phone.
- Videos and documents in chat, GIFs, chat wallpapers, disappearing messages, adding people to an existing group
- Meme editor: multiple panels, and cropping inside the editor
- Shorts: trimming inside VYBEX, filters, captions, drafts, quality choice, sound pages
- Stories: highlights, camera filters, shared memories
- Communities: chat, channels, events, changing the picture
- Videos: channel banners, chapters, scheduled publishing, creator statistics
- Meme battles: seasonal tournaments. Community challenges other than memes.
- Save to collections, tag friends, audio posts, collaborative posts, moods, friends list, appeals, verification requests
- State and city trends, trending creators and sounds
- Admin panel has no page for communities or battles. Their posts can be moderated like any other post. A story can only be reported by reporting the account.

## Not started

- **Phase 3:** calls, watch parties, livestreams, creator analytics, subtitles and video summaries, semantic search, automatic moderation
- **Phase 4:** payments, load testing, security review, production launch
- Friendship Space and Time Capsule

## Tested

| Check | Result |
|---|---|
| Server unit and integration tests, on real MongoDB 9.0 and Redis | 72 of 72 pass |
| End-to-end test in Chrome at phone size, with up to three accounts | 20 of 20 steps pass |
| Admin panel: login, refused non-admin, removing a reported post, every page opens | Pass |
| Type checks in all projects | Pass |
| Android and iOS JavaScript bundles, Android project generation | Build without errors |

## Not tested

- **The app has not run on a phone or emulator.** The build machine had no Android SDK or Mac. Test gestures, camera, microphone, photo picker, haptics, keyboard and saving memes from the editor first.
- **Google sign-in with a real Google account.** The server checks were tested with signed test tokens, and the screens with a stand-in for Google's button.
- Real AI providers, SMTP, S3, Apple tokens, and push. The code exists, but there were no accounts to test with.
- Docker Compose and the Docker image. The same build steps were run without Docker and worked. Docker Compose uses MongoDB 8.0, the tests ran on 9.0.
- Windows. The commands are written for it, but were run on Linux.
- Load, and an outside security review

## Known issues

- See "Known limits" in docs/SECURITY.md: chat is not end-to-end encrypted, and links to post media are not access-checked.
- Replies to a reply appear in the same thread level.
- Photos and videos are taken with the phone's own camera screen. expo-camera is installed for a built-in one, and is not used yet.

## Credentials you need for the full experience

AI provider key, SMTP server, EAS project with Firebase and Apple push keys, Google and Apple client IDs, S3-compatible storage

## Commands

See README.md.

## Next step

1. Run the app on an Android phone and fix what shows up.
2. Test push notifications and Google sign-in with real accounts.
3. Choose a calling and streaming service, then start phase 3.

To continue, send this: **"Continue VYBEX from PROGRESS.md. Do not restart. Do the next step."** Attach the project ZIP.
