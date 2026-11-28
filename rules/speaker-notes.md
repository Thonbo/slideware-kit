# Speaker notes

All notes live in one file: `src/presentation/speaker-notes.ts`, keyed by
registry id (`COVER_NOTES` for the cover). They show in the presenter window (S)
and on the phone speaker app.

## Format

```
**Bold title line**

• bullet, a few words
• bullet, a few words
• (third bullet only if needed)

“One line to say out loud, in quotes.”     ← optional

~1 min
```

- Use the presenter's own voice: short, concise and very easy to skim. No full sentences in bullets.
- Write in the language the presenter will speak (the deck `CLAUDE.md` says which).
- Use two or three bullets. Never a paragraph.
- Use at most one quoted line. Quoted lines Claude writes are guesses; mark them for review in the hand-off.
- End with the time: `~45 sec`, `~1 min`, `~1.5 min`. It should match `presenter.estimatedDuration` in the registry.
- Detail that was cut from a light slide belongs here, in bullets.
- A build slide's notes list what each click reveals, in order.
