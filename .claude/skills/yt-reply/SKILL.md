---
name: yt-reply
description: >-
  Reads the comments on the user's YouTube videos in YouTube Studio through
  Chrome and drafts a reply to each in the user's voice; posts and hearts
  only after the user says yes. Use for "reply to my comments", "answer my
  YouTube comments", "what are people saying".
---

# Reply to your comments

## Chrome

This needs Claude connected to the user's Chrome: in Claude, **Customize,
then Connectors, then Chrome**, with the user signed in to YouTube there.
If it isn't connected, say how and stop. Never ask for a password.

## Read

Open **studio.youtube.com**, then **Comments** (left menu), tab **Published**,
filtered to comments you haven't replied to. Read them at a person's pace.
Group them: questions, thanks, disagreements, ideas for videos, spam.

## Draft

One reply each, in the user's voice (`~/.claude/youtube/voice.md`), short,
and never the same wording twice. Answer the actual question. Questions you
can't answer from the video: say so and leave them for the user. Note any
comment that asks for a video (that goes to `/yt-ideas`).

Show all drafts in one list. **Only after the user says yes**, post them one
by one in Studio, and heart the ones the user picks. Never delete, hide,
report or block anything yourself: point those out instead.
