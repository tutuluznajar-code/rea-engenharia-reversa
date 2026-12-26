---
name: yt-thumb
description: >-
  Makes three YouTube thumbnails to test from the user's own video file:
  pulls the sharpest frames, adds four words at most in big letters, saves
  each at 1280x720 under 2 MB, ready for YouTube Studio's Test & compare.
  Use for "make me thumbnails", "thumbnail ideas", "thumbnails to test".
---

# Three thumbnails to test

Needs ffmpeg (`ffmpeg -version`). If it's missing, say how to install it
(Mac: `brew install ffmpeg`, Windows: `winget install ffmpeg`) and stop.

1. **Frames.** Ask for the video file, then:

   ```bash
   python3 ~/.claude/skills/yt-thumb/thumbs.py frames video.mp4 --count 12 --out frames
   ```

   (Plugin or project install: `find ~/.claude . -path '*yt-thumb/thumbs.py' 2>/dev/null | head -1`.)

   Look at the frames and pick three that show different things: a face
   with a clear feeling, the result, the moment before something happens.
2. **Words.** For each, four words at most that add to the title instead of
   repeating it. Three different ideas, so the test teaches something.
3. **Make them:**

   ```bash
   python3 ~/.claude/skills/yt-thumb/thumbs.py make frames/frame-02m14s.jpg "IT ACTUALLY WORKED" -o thumb-a.jpg
   ```

   `--side right` puts the words on the right, `--color "#FFFFFF"` changes
   their colour. Look at each result yourself and redo any where the words
   cover the face.
4. **Check** and hand over:

   ```bash
   python3 ~/.claude/skills/yt-thumb/thumbs.py check thumb-a.jpg thumb-b.jpg thumb-c.jpg
   ```

   Tell the user: in YouTube Studio, open the video, **Thumbnail**, then
   **Test & compare**, and add all three. YouTube shows each to part of the
   audience and keeps the one with the most watch time.

Nothing is uploaded by this skill: the user adds the files in Studio.
