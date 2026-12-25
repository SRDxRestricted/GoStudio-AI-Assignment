# Frame · image studio

## Version 1 — prototype

- Describe a scene, review the image in a thread and refine it with a follow-up. Paste a public HTTPS image URL for a reference.
- Explore four prompt examples on the landing page. Choose a theme and take any prompt into the studio.
- Add a local photo by file picker, drop or paste. Each live submission requires confirmation.
- Return to the last twelve chats in this browser. The app saves prompts and result URLs locally. URLs can expire.
- Use one server-configured reviewer login. Only the server reads FAL_KEY.

## Version 2 — priorities

1. Durable per-account quotas and request recovery so a refresh or timeout cannot multiply charges.
2. Store generated files privately so a creator can return after a provider URL expires.
3. Let creators crop uploaded photos before editing.
4. Let creators select an earlier revision to branch from.

## Run locally

Use Node 24 and npm. Run `npm install`, then `npm run dev`. Open http://127.0.0.1:3000.
For local preview leave the password empty if none is configured. Choose a suggestion and press Preview.
Preview displays a reference photo from Pexels and never contacts fal. The photos are credited in the gallery. Editing the text changes the brief only.
Use View & save to enlarge a result. After a live edit, Compare shows the previous image alongside the new one.

For live testing add these settings to the root .env, keeping your existing FAL_KEY entry.

```dotenv
STUDIO_USER=reviewer
STUDIO_PASSWORD=replace-with-a-unique-private-password
ENABLE_LIVE=true
MAX_LIVE_REQUESTS=2
```

Restart the server. Sign in with those credentials, select Live and request one image.
Try “One minimalist coastal poster with a red sun.” Follow with “Change the sun to gold.”
A clarification or approval also counts as a request. Never commit a key or put credentials in a client variable.
Use HTTPS for hosted access and share the reviewer login privately.

## Photo editing

Choose Add photo or drop or paste one still JPEG, PNG or WebP into the composer. The limit is 4 MB and 36 megapixels. Selecting a file switches to Live. It stays in the browser until you confirm an edit.

The server checks the file, applies orientation, strips metadata and converts to WebP with a maximum side of 2560 pixels. It requests a one-hour lifetime for the fal reference upload. Treat the resulting URL as accessible by anyone who has it. This setting does not control generated outputs or conversation retention. History in the browser stores prompts and output links, never the original photo.

## Engineering notes

Next.js App Router with JavaScript. The [fal Agent SDK](https://fal.ai/docs/documentation/agent/sdk/quickstart) runs in lib/chat.js.
The client sends a conversation ID for follow-ups. A pending answer resumes the existing response.
The SDK prefers fal-ai/flux/schnell for a first image. The prompt requests google/nano-banana-2.1/edit for edits.
Neither preference enforces an allowlist. Use a provider key restricted to permitted models.
A request may trigger multiple operations. The counter resets on restart and is independent per worker.
Keep this local until durable quotas and access controls are in place.
Local storage is visible to anyone with access to the same browser profile, including after logout.

## Verification

Run `npm test` for offline tests and `npm run build` for a production check. The build uses Webpack to avoid Windows junction permission errors with Sharp.
A two-turn live test returned distinct image URLs. Run `node --env-file=.env scripts/poster-links.js --models` to inspect that conversation. Live clarification handling remains unverified.
If a request times out, check fal activity before sending another request.
