---
name: yt-ideas
description: >-
  Finds video ideas from what is working in the user's niche right now: the
  videos that did far better than their own channel usually does, and the
  questions left unanswered in their comments. Use for "video ideas", "what
  should I make next", "what's working in my niche".
---

# Video ideas

1. **Channels.** Read `~/.claude/youtube/channel.md` for the niche and
   similar channels; ask for five to ten if there are none.
2. **Collect.** With Chrome connected (Customize, then Connectors, then
   Chrome), open each channel's **Videos** tab, sorted by latest, at a
   person's pace. Note about fifteen recent videos each in `videos.tsv`:

   ```
   channel	views	title	url
   ```

3. **Rank** every video against its own channel's usual views:

   ```bash
   python3 ~/.claude/skills/yt-ideas/outliers.py videos.tsv --top 10 --md ideas.md
   ```

   (Plugin or project install: `find ~/.claude . -path '*yt-ideas/outliers.py' 2>/dev/null | head -1`.)

4. **Comments.** Open the top three and read their comments for questions
   the video didn't answer.
5. **Ideas.** Ten ideas for the user's channel, each with the outlier or
   question it came from and a working title. Borrow the idea's shape,
   never someone's words or footage.
