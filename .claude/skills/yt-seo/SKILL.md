---
name: yt-seo
description: >-
  Writes a YouTube video's description with chapters, tags and three
  hashtags, and checks them against YouTube's rules (chapters at 0:00
  first, at least three, ten seconds each), so more people find the video
  in search. Use for "write my description", "add chapters", "YouTube SEO",
  "tags for this video".
---

# Description, chapters, tags

1. **Search words.** Ask what someone would type to find this video, or
   work it out from the title and script: one main phrase and two or three
   others. Check a few in YouTube's own search box suggestions through
   Chrome if it's connected.
2. **Description.** The first two lines show before "...more" and in
   search: put the main phrase there, in a sentence a person would say.
   Then what the video covers, then links, then three hashtags.
3. **Chapters** from the transcript or script: the first at 0:00, at least
   three, each ten seconds or longer, named the way a viewer would search.
4. **Tags:** the main phrase, its variations, common misspellings, the
   topic. 500 characters in all at most.
5. **Check:**

   ```bash
   python3 ~/.claude/skills/yt-seo/seocheck.py description description.txt --length 12:48 --words "main phrase, second phrase"
   python3 ~/.claude/skills/yt-seo/seocheck.py tags tags.txt
   ```

   (Plugin or project install: `find ~/.claude . -path '*yt-seo/seocheck.py' 2>/dev/null | head -1`.)

   Fix whatever it flags, run `/yt-human` on the description, and hand
   over the description and tags to paste in Studio.
