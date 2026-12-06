---
title: Squeeze Chat
summary: A Claude Code skill that compresses long conversations into terse summary chains you can paste into a fresh chat.
year: 2026
status: shipped
tags: [LLMs, Claude Code, Summarization, Python]
links:
  repo: https://github.com/ameya690/squeeze-chat
order: 4
---

Deep into a conversation, the model starts forgetting earlier context, or you want to pick up where you left off in a new session. Pasting the whole transcript eats your context window, and most of it is filler.

Squeeze Chat breaks the conversation into chunks and recursively summarizes each into compressed, caveman-style telegraph speak: no articles, arrows for causation, pipes for separation, brackets for emotional beats. Each chunk builds on the previous summary. It reads ugly, but the model on the receiving end gets the full picture in a fraction of the tokens.
