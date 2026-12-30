# Frame — Conversational image studio

## Version 1 — Available now

- **Image Studio** generates images from text, a photo or an HTTPS image link. Follow-up edits stay in the same conversation.
- **Optional Director** asks about the project, compares three or four directions and sends the selected one to Studio in a single click.
- **Creative controls** include prompt suggestions, clarifying questions, model and aspect ratio preferences, and progress feedback.
- **Review and reuse** includes before-and-after comparison, downloads, regeneration, branching from an earlier image and browser-local chat history.

## Version 2 — Priorities in order

1. **Recover interrupted jobs.** Let people reopen a pending result after a refresh without paying for a duplicate request.
2. **Save projects privately across devices.** Keep chosen images available when temporary links expire or a user switches devices.
3. **Reuse brand settings.** Carry a chosen palette, typography and audience into the next asset so a campaign stays consistent.

## Try Frame

[Live app](https://go-studio-ai-assignment.vercel.app/) · [Image Studio](https://go-studio-ai-assignment.vercel.app/#studio) · [Director](https://go-studio-ai-assignment.vercel.app/#director) · [One-page write-up](./WRITEUP.md)

Choose **Sign in** and enter the reviewer username and password supplied separately. Both Studio and Director require the same account. Sessions last eight hours. Sign out from the Studio sidebar. Saved chats remain in this browser after sign-out.

### A two-turn walkthrough

1. In Studio, enter “A minimalist coastal poster with a red sun over a dark sea.” Answer the follow-up or skip it, then confirm the live request.
2. Ask “Change only the sun to gold.” You can decline sharing the image with Groq and still edit it with fal. Use **Compare** to drag the divider or see both versions. **View & save** opens the result.
3. To explore alternatives, choose **Edit from here** on an earlier result. **Regenerate** reopens its prompt as a draft. Reattach private originals after a reload.

### Start with a rough idea

In Director, try “I need a logo for a sports equipment brand.” Supply the brand name, audience and differentiator. Compare the visual concept, type, palette, fit and trade-off. On a phone, swipe across the table. **Create brief** requests a written summary.

**Generate with this direction** immediately submits the selected option to a new Studio conversation and can consume fal credits. Director chat alone uses Groq. Regular Studio drafts offer a follow-up before submission. When **Enhance prompt** is on, Tab or Accept applies the suggestion and Escape dismisses it.

## Run locally

Use Node.js 24 and npm. The hosted demo uses a single reviewer account. For a separate deployment replace the username, random salt and scrypt verifier in `lib/reviewer.js` with your own. Never commit a plaintext password. From the repository root, install dependencies and copy the template only if you need a new environment file.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

| Server variable | Purpose |
| --- | --- |
| `FAL_KEY` | Authorizes image generation and editing through fal Agent. |
| `ENABLE_LIVE` | Set to `true` for live images. The template defaults to `false`. |
| `GROQ_KEY` | Enables automatic prompt suggestions and contextual Studio questions. Local fallback questions work without it. |
| `GROQ_KEY_DIRECTOR` | Enables Director independently of Studio. |
| `FRAME_SESSION_SECRET` | Optional independent random signing secret. Defaults to the server's fal key with a separate signing context. One of these is required for login. |

Keep keys in the server environment. Never commit them or use a client-visible prefix. Restart after changes.

```sh
npm run dev
```

Open [localhost on port 3000](http://127.0.0.1:3000). For production, run `npm run build` followed by `npm start`. On Vercel, configure the same variables for Production and redeploy. A public deployment lets visitors spend the configured provider credits. Optional `MAX_LIVE_REQUESTS` limits submissions per server process and resets on restart. It cannot enforce an account-wide budget.

## How it works

| Component | Responsibility |
| --- | --- |
| Next.js App Router and React | Render chats, track progress and retain up to 12 recent conversations per space and display name. |
| `/api/director` | Sends recent messages to Groq, checks for missing facts and formats comparable design options. |
| `/api/enhance` | Handles prompt rewrites and clarifying questions. Image-aware questions require separate sharing consent. |
| `/api/chat` | Validates inputs and runs the [fal Agent SDK](https://fal.ai/docs/documentation/agent/sdk/quickstart) in JavaScript. Conversation IDs preserve edit context. Signed tickets allow polling without resubmitting a job. |

Studio offers FLUX Schnell, FLUX Dev, Nano Banana 2.1 and GPT Image 2 for creation. The latter two also support edits. Model choices are preferences. Progress marked **Est.** is time-based. If a request times out, check provider activity before retrying.

## Photos and retention

Choose Add photo or drop or paste one still JPEG, PNG or WebP into the composer. The limit is 4 MB and 36 megapixels. A reduced preview can go to Groq with permission. Confirming an edit sends the photo to the server for fal.

The server checks the file, applies orientation, strips metadata and converts to WebP with a maximum side of 2560 pixels. It requests a one-hour lifetime for the fal reference upload. Treat the resulting URL as accessible by anyone who has it. This setting does not control generated outputs or conversation retention. History in the browser stores prompts and output links, never the original photo.

## Verification

Run `npm test` for the automated suite and `npm run build` for the production build. The default suite skips the paid integration test. Live results depend on active provider access. Save important outputs before their links expire.
