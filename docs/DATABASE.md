# Database

MongoDB with Mongoose. The schemas are in apps/server/src/models.

## Collections in phase 1

| Area | Collections |
|---|---|
| Accounts | users (private data), profiles (public data, same _id), sessions, refreshtokens, verificationcodes, pushtokens |
| Relationships | follows (also holds follow requests), blocks, mutes |
| Content | posts, media, comments, reactions, bookmarks, hiddenposts, pollvotes, memetemplates |
| Trends | engagements, hashtags, trendingtopics |
| Chat | conversations, conversationmembers, messages |
| AI | aiconversations, aimessages, aiusages |
| Operations | notifications, reports, moderationactions, auditlogs, featureflags |

## Where this differs from the original list

- **Posts, Shorts, Videos and Memes share one collection** with a `kind` field. Likes, comments, search and feeds then need one implementation instead of four.
- **MessageReceipts and Groups are part of conversationmembers.** Each member stores the position they have read up to. One receipt per message per person would grow without limit in busy groups.
- **Followers is called follows.** Friends and channel subscribers will be separate collections, as the brief asks.
- Collections for phases 2 to 4 (stories, snaps, streaks, channels, playlists, battles, communities, payments and others) are not created yet. Empty schemas would look finished without being used.

## Rules

- **No unbounded arrays.** Lists that can grow are their own collection.
- **Repeat actions are safe.** Unique indexes stop double likes, votes, follows and bookmarks, and duplicate messages.
- **Pagination uses cursors.** Newest-first lists use _id. Ranked feeds save their order in Redis for 15 minutes, so scrolling does not repeat or skip posts.
- **Counts** on posts and profiles are updated with $inc. There are no multi-document transactions, so a crash at the wrong moment can leave a count off by one. Add a recount job before a large launch.

## How long data is kept

| Data | Kept for |
|---|---|
| Sessions and refresh tokens | 30 days after last use |
| Verification codes | 15 minutes |
| Engagement rows | 8 days |
| Trend results | 2 days |
| Not-interested marks, notifications | 90 days |
| AI usage counts | 180 days |
| Audit log | 1 year |
| Uploaded files that no post uses | 1 day |
| Deleted accounts | 30 days, then erased |
