---
name: yt-retention
description: >-
  Opens the user's YouTube Studio through Chrome, finds the exact second
  people stop watching each video, works out why from what was said right
  then, and writes the fix into the next script. Use for "find where people
  stop watching", "why do people leave my videos", "audience retention",
  "fix my next script".
---

# Where people stop watching

## Chrome

This needs Claude connected to the user's Chrome: in Claude, **Customize,
then Connectors, then Chrome**, with the user signed in to YouTube there.
If it isn't connected, say how and stop. Never ask for a password. Only
read: change nothing in Studio.

## For each video

Go through every video on the channel, newest first: long videos and
Shorts. Count them in **Content** first and say how many there are; if the
user names fewer, do those. A Shorts curve can sit above 100% because people
rewatch: the drops still count the same way.

1. **studio.youtube.com**, **Content**, open the video, **Analytics**, tab
   **Engagement**. Find the **audience retention** graph (and the "key
   moments" YouTube marks on it, if shown).
2. **Read the curve.** Hover along it and write the points to `curve.txt`,
   one a line: the time and the percent still watching (`0:42 61%`). Every
   few seconds near drops, every 15 to 30 seconds elsewhere.
3. **The transcript.** Studio, **Subtitles**, the video's language, and
   download it as .srt; or open the video on YouTube, "...more", **Show
   transcript**, and copy it into `transcript.txt`.
4. **Find the seconds:**

   ```bash
   python3 ~/.claude/skills/yt-retention/retention.py drops curve.txt --srt transcript.srt
   ```

   (Plugin or project install: `find ~/.claude . -path '*yt-retention/retention.py' 2>/dev/null | head -1`.)

5. **Why they left.** Read what was said at each drop and name the reason
   in plain words: a long intro, a tangent, a promise the title made that
   came too late, a slow setup, a repeat, a sponsor read, an ending signal
   ("so that's it") said too early.
6. **Write it down** for the next script:

   ```bash
   python3 ~/.claude/skills/yt-retention/retention.py note "Video title" 0:42 "long intro before the first step" "start on the first step, intro after"
   ```

## Then

Show a short table: video, second, what was said, why, fix. Point out
anything that repeats across videos: that's the habit to fix. Then offer
`/yt-script` for the next video, which reads these notes first.
