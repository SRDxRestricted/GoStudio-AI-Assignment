# Frame — Product decisions

## Version 1 — Available now

- **Image Studio** generates images from text, a photo or an HTTPS image link. Follow-up edits stay in the same conversation.
- **Optional Director** asks about the project, compares three or four directions and sends the selected one to Studio in a single click.
- **Creative controls** include prompt suggestions, clarifying questions, model and aspect ratio preferences, and progress feedback.
- **Review and reuse** includes before-and-after comparison, downloads, regeneration, branching from an earlier image and browser-local chat history.

## Version 2 — Priorities in order

1. **Recover interrupted jobs.** Let people reopen a pending result after a refresh without paying for a duplicate request.
2. **Save projects privately across devices.** Keep chosen images available when temporary links expire or a user switches devices.
3. **Reuse brand settings.** Carry a chosen palette, typography and audience into the next asset so a campaign stays consistent.

## Who I designed for

A sports brand founder may know who buys their rackets and why, yet have no idea what the logo should look like. Director makes that decision concrete by comparing visual ideas, palettes and trade-offs. Choosing a direction sends it straight to Studio. Someone with a finished brief can skip Director entirely.

## Why images first

The available models supported still images. I spent the remaining scope on the next question a creator asks after getting a result. “Can I fix one detail without losing what worked?” Comparison makes changes visible, and branching preserves earlier attempts.

## What I learned

In a live test, Director proposed three directions for Play It. Studio generated a green logo and changed it to deep blue while preserving the wording and layout. Both images reopened after a refresh. Local history made that easy to ship, but links can expire and anyone sharing the browser can see the work.

Opening Director directly exposed an access check that only ran inside Studio. I fixed both entry points and learned to test each journey from a fresh visit.
