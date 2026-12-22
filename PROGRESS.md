# Progress

**Current phase:** 1 (functional MVP), built. Last updated 22 December 2026.

## Works

- **Accounts:** register, email code, login, password reset, sessions and devices, 5-step onboarding, data export, deletion with 30 days to change your mind
- **Profiles:** picture, cover, bio, link, interests, private accounts, follow requests, block, mute, tabs for posts, memes, Shorts, videos, thoughts and saved
- **Feed:** For you (ranked), Following (by time), Trending, Videos, Discussions, plus the 8 Vybe modes
- **Posts:** text, photos and carousels, video up to 10 minutes, memes, polls, quotes, reposts, edit, delete, likes, saves, comments with replies, mentions, hashtags, not interested
- **MemeVerse:** hot, fresh and personal feeds, 8 categories, meme of the day, 8 original templates, editor with text, colours, outline, stickers, drawing, undo, drafts and AI captions
- **Shorts:** vertical feed, only the visible video plays, neighbours preload, double-tap like, comments, speed, mute, FFmpeg processing
- **Chat:** direct and group, typing, online status, sent/delivered/read, replies, edit, delete, sending posts into a chat, message requests, mute, archive, offline outbox, catch-up after reconnecting
- **VYBE AI:** meme captions, post captions, hashtags, ideas, message rewriting and translation, assistant with history. Providers: Anthropic, OpenAI, Ollama, labelled sample
- **Discovery:** search for people, posts, memes, Shorts and tags, recent searches, trends for the world and 10 countries
- **Safety:** reports, moderation queue, suspensions, audit log
- **Admin panel:** overview, reports, users, content, trends, health, AI usage, feature flags, audit log
- **Look:** dark, AMOLED and light themes

## In phase 1 but not finished

- Google, Apple and phone sign-in. The server can check Google and Apple tokens. The app buttons are disabled and say so. Phone codes are not built.
- Push notifications: code is in place on both sides, but has never been sent to a real phone.
- Two-factor authentication
- Photos, voice notes and files in chat
- Meme editor: multiple panels, and cropping inside the editor
- Shorts: trimming inside VYBEX, filters, captions, drafts, quality choice, sound pages
- Save to collections, tag friends, audio posts, collaborative posts
- State and city trends, trending creators and sounds
- Moods, friends list, appeals, verification requests

## Not started

- **Phase 2:** stories, snaps, streaks, creator channels, subscriptions, playlists, PULSE threads, meme battles, meme chains, communities
- **Phase 3:** calls, watch parties, livestreams, creator analytics, subtitles and video summaries, semantic search, automatic moderation
- **Phase 4:** payments, load testing, security review, production launch

## Tested

| Check | Result |
|---|---|
| Server unit and integration tests, on real MongoDB 9.0 and Redis | 54 of 54 pass |
| End-to-end test in Chrome at phone size, with two accounts | 13 of 13 steps pass |
| Admin panel: login, refused non-admin, removing a reported post, every page opens | Pass |
| Type checks in all projects | Pass |
| Android and iOS JavaScript bundles, Android project generation | Build without errors |

## Not tested

- **The app has not run on a phone or emulator.** The build machine had no Android SDK or Mac. Test gestures, camera, photo picker, haptics, keyboard and saving memes from the editor first.
- Real AI providers, SMTP, S3, Google and Apple tokens, and push. The code exists, but there were no accounts to test with.
- Docker Compose and the Docker image. The same build steps were run without Docker and worked. Docker Compose uses MongoDB 8.0, the tests ran on 9.0.
- Windows. The commands are written for it, but were run on Linux.
- Load, and an outside security review

## Known issues

- See "Known limits" in docs/SECURITY.md: chat is not end-to-end encrypted, and media links are not access-checked.
- Replies to a reply appear in the same thread level.
- expo-camera is installed for snaps in phase 2 and is not used yet. The phone's own camera is used for now.

## Credentials you need for the full experience

AI provider key, SMTP server, EAS project with Firebase and Apple push keys, Google and Apple client IDs, S3-compatible storage

## Commands

See README.md.

## Next step

1. Run the app on an Android phone and fix what shows up.
2. Add native Google sign-in.
3. Start phase 2 with stories and snaps.

To continue, send this: **"Continue VYBEX from PROGRESS.md. Do not restart. Do the next step."** Attach the project ZIP.
