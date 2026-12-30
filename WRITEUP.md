# Frame — From a rough idea to a finished image

## Version 1 — What I shipped

- **Image Studio** creates and edits images from text, photos or image links.
- **Director** helps people choose a visual direction before using image credits.
- **Creative controls** include prompt suggestions, follow-up questions, model choice and aspect ratios.
- **Revision tools** let users compare, download or branch from earlier images in a saved chat.

## Version 2 — What I would prioritise

1. **Learn who uses Frame.** Ask what people make, observe a real task and find out where they switch tools.
2. **Build an image gallery.** Let users browse by project, favourite a result and reopen its original chat.
3. **Protect unfinished work.** Save projects privately across devices and recover interrupted jobs without resubmitting.
4. **Give designers precise controls.** Add colour picking, manual adjustments and masks for editing one region.
5. **Remember brand choices.** Reuse approved colours, type and references across a campaign.
6. **Test specialist tools.** Explore voiceovers for creators and photo-to-video tours for property agents.
7. **Simplify review.** Let collaborators comment on a specific version and mark the approved image.

## Why I built Director

A founder may know why someone would buy their racket
but struggle to choose a typeface or describe a logo.
Director helps them explore alternatives.
People with a clear brief can go straight to Studio.

### A worked example — Play It

I asked for a sports equipment logo. Director asked for the brand name,
the intended customer and what made the product different.
These questions appeared as a short numbered list.

I described Play It, a brand offering repairable rackets to college tennis players.
Director proposed three directions and compared them side by side.
Each column explained the visual idea, typography, colour swatches,
audience fit and one practical drawback.
A recommendation below the table explained which approach best fit the brief.

I chose **Iconic**, a green mark built from interlocking letters.
**Generate with this direction** sent that choice and the brand details
to a fresh Studio chat. The other two concepts stayed out of the prompt.

I then asked Studio to change the green to deep blue.
The comparison slider showed that the wording and layout stayed intact.
I could still return to the green version and try another edit.

### What the implementation taught me

Director uses Groq to turn the conversation into structured design options.
The server checks the response and builds the comparison.
Studio uses the fal Agent SDK to generate and refine the selected image.

A test exposed a flaw in how I interpreted answers.
Someone described affordability twice without naming a customer.
Three lines of text looked like three answers.
Director now recognises that case and asks only about the audience.

## How I would decide what to build next

I would invite users to walk me through their last project,
including the steps they completed outside Frame.
The examples below are hypotheses I would test.

- **Designer.** If changing one colour takes three generations,
  can a colour picker and a selection brush do it in one edit?
- **Content creator.** If narration requires a separate app,
  can a voice assistant turn a script into a timed voiceover for a reel?
- **Real estate agent.** Can listing photos become a short video tour
  while preserving the actual room layout, fixtures and proportions?

I would test the gallery across all three groups.
Can someone find last week's preferred image without remembering the prompt,
compare its revisions and resume editing from the right one?

I would measure time to a usable result, repeat edits and abandoned tasks,
then ask which outputs people actually used.
I would change the roadmap based on how often a problem occurs,
how much time a fix saves and what it costs to build and run.
