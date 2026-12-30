# Frame · product decisions

**V1** — A public gallery of prompt examples, local photo and URL references, follow-up edits, side-by-side comparison and browser history.
A sample mode demonstrates the interaction without spending credits.

**V2** — Add per-user budgets and reconcile timeouts with provider billing. Hosted V1 shares one durable request allowance across reviewers. Then preserve results beyond URL expiry and let users branch from past revisions.

## Who it serves

A small shop owner wants a product image and has a particular look in mind. They might know the lighting feels wrong only after seeing the first draft. A conversation lets them say “keep the bottle and soften the shadows” without reconstructing the original brief.

## What matters in the first session

Suggestions demonstrate how to describe light, composition and subject. They populate the composer so the creator can revise the brief before sending it. The result appears beside its instructions. Starting a new chat separates unrelated projects.

## Scope and learning

Image work takes priority over video because the available account supports images. A shared reviewer login and browser-local history keep setup small, at the cost of cross-device access. Testing concurrent requests showed why the server must reserve a slot before waiting for the provider. A failed network response can still mean a task started, so the app avoids automatic retries. The live smoke test returned distinct image URLs in one conversation. Its generation summary matched both requested endpoints. The test checks the conversation and image results, but visual fidelity still needs human review.
