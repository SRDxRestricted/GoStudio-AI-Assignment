# Frame · image studio

## Version 1 — prototype

- Live mode offers four generation models and two editing models. Choose Auto or a preferred aspect ratio. The agent may choose different settings. Edits request the model by name.
- Regenerate opens a fresh draft with the same prompt and available source. Edit from here uses the selected output as a reference in a new chat. Confirm before spending credits. Reattach private originals after reloading.

- Describe a scene, review the image in a thread and refine it with a follow-up. Paste a public HTTPS image URL for a reference.
- Explore four prompt examples on the landing page. Choose a theme and take any prompt into the studio.
- Add a local photo by file picker, drop or paste. Each live submission requires confirmation.
- Return to the last twelve chats in this browser. The app saves prompts and result URLs locally. URLs can expire.
- Use one server-configured reviewer login. Only the server reads FAL_KEY.

## Version 2 — priorities

1. Individual per-account quotas and request recovery so a refresh or timeout cannot multiply charges.
2. Store generated files privately so a creator can return after a provider URL expires.
3. Let creators crop uploaded photos before editing.
4. Let creators select an earlier revision to branch from.

## Run locally

Use Node 24 and npm. Run `npm install`, then `npm run dev`. Open http://127.0.0.1:3000.
For local preview leave the password empty if none is configured. Choose a suggestion and press Preview.
Preview displays a reference photo from Pexels and never contacts fal. The photos are credited in the gallery. Editing the text changes the brief only.
Use View & save to enlarge a result. The progress bar uses fal operation counts when available. Est. marks a time-based estimate capped at 95%. The browser shows 100% after decoding the image. The final time stays in the thread.

After a live edit, choose Compare. Drag the divider or focus it and use the arrow keys. Double-click to recenter. Side by side shows both images in full. Local originals are available for comparison in the current session only.

## Prompt suggestions

Set `GROQ_KEY` in the server's .env. The default Groq model is `openai/gpt-oss-20b`. Set `GROQ_MODEL` to override it. Remote access requires a configured reviewer password.

With Groq on, a 550 ms typing pause requests a full rewrite below the draft in either mode. The reference field, attachments, chat history and login credentials are excluded from Groq requests. The toggle disables automatic requests and is remembered in this browser. Enhance requests a rewrite on demand. Tab or Accept replaces the entire draft with the preview. Escape dismisses it. Enter sends only the text in the editor.

In Live mode, enable follow-up questions to check for unresolved choices before generation. Groq may ask up to two questions. Choose an answer, type your own or skip, then review the prompt. Precise requests can proceed straight to the fal confirmation.

Image-aware questions require separate consent to share a reduced JPEG of the selected file or an image URL (including the last generated image) with Groq. Set GROQ_VISION_MODEL to override the default qwen/qwen3.8-27b. Groq suggestions and questions share a limit of 24 requests per minute per server process. Only a confirmed fal submission uses the image allowance.

For live testing add these settings to the root .env, keeping your existing FAL_KEY entry.

```dotenv
STUDIO_USER=reviewer
STUDIO_PASSWORD=replace-with-a-unique-private-password
ENABLE_LIVE=true
```

Restart the server. Sign in with those credentials, select Live and request one image.
Try “One minimalist coastal poster with a red sun.” Follow with “Change the sun to gold.”
Never commit a key or put credentials in a client variable.
Use HTTPS for hosted access and share the reviewer login privately.

## Photo editing

Choose Add photo or drop or paste one still JPEG, PNG or WebP into the composer. The limit is 4 MB and 36 megapixels. Selecting a file switches to Live. It stays in the browser until you confirm an edit.

The server checks the file, applies orientation, strips metadata and converts to WebP with a maximum side of 2560 pixels. It requests a one-hour lifetime for the fal reference upload. Treat the resulting URL as accessible by anyone who has it. This setting does not control generated outputs or conversation retention. History in the browser stores prompts and output links, never the original photo.

## Engineering notes

Next.js App Router with JavaScript. The [fal Agent SDK](https://fal.ai/docs/documentation/agent/sdk/quickstart) runs in lib/chat.js.
The client sends a conversation ID for follow-ups. A pending answer resumes the existing response.
The SDK prefers fal-ai/flux/schnell for a first image. The prompt requests google/nano-banana-2.1/edit for edits.
## Vercel demo

Set FAL_KEY, GROQ_KEY, STUDIO_PASSWORD and ENABLE_LIVE=true in the server environment. The username defaults to reviewer. Override it with STUDIO_USER if needed. Redeploy after changing settings. For preview after the fal key expires, set ENABLE_LIVE=false and keep the reviewer password.

No database is required. MAX_LIVE_REQUESTS optionally caps submissions per server process, including approvals and clarifications. It resets on restart and is independent across instances. Without it there is no app-level submission cap. The server validates model selections but the Agent SDK treats them as preferences.

Local storage is visible to anyone with access to the same browser profile, including after logout.

## Verification

Run `npm test` for offline tests and `npm run build` for a production check. The build uses Webpack to avoid Windows junction permission errors with Sharp.
A two-turn live test returned distinct image URLs. Run `node --env-file=.env scripts/poster-links.js --models` to inspect that conversation. Live clarification handling remains unverified.
If a request times out, check fal activity before sending another request.
