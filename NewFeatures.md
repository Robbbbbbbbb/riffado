# New features

What changed on top of upstream Riffado (`a1f9694`), December 2026.

## Before upgrading

- **Database migration.** `0042` adds a nullable, encrypted `transcriptions.segments` column. Run the migrations before starting the app.
- **New dependencies.** `@ui-sdk/core` and `@ui-sdk/react` (both beta). Run `pnpm install`.
- **Older transcripts** have no speaker segments. Transcribe them again to get the features that need them.

## Speakers and word timings

These need a transcription server that returns speaker labels, such as WhisperX, and a model with "diarize" in its name. Click-to-play also needs word timestamps.

- Speaker segments and word timings are now stored, not only the flat text.
- Click any word to play the recording from it.
- Hover or drag on the waveform to see who is speaking there and what they say.
- Rename a speaker, or move a block of text to another speaker.
- Select words (or right-click one) to move just those to another speaker, from a toolbar that appears over the selection.
- With two or more speakers, their names use the same colours as the waveform.
- If the speaker count is wrong, transcribe again with the number you give. OpenAI models ignore it.
- Only `gpt-*` models are still split into 20-minute parts. Other servers get the whole recording, so speaker numbers stay consistent.

## Editing transcripts

- Edit a block in place with its Edit button or a double-click. Changes save on their own. Escape or a click elsewhere ends editing; an emptied block keeps its last saved text.
- Edits and speaker names are kept in a separate copy. The original is never changed, and **Revert to original** removes the copy.
- Unchanged words keep their timings, so click-to-play still works after editing.
- The edited copy is what the library, summaries, exports and the v1 API use first.
- Transcribing again replaces the original and discards your edits, after a warning.

## Check transcript

The **Check transcript** button asks your text AI model to find words given to the wrong speaker and words that were clearly misheard. It applies its fixes to the edited copy and lists each change so you can check it against the audio. The model reads text only, not audio.

## Ask

A chat about your recordings, in a panel beside the transcript. Open it from **Ask** in the sidebar or **Ask about this recording**, and switch between this recording and all of them. On narrow screens the panel covers the transcript. It replaces the separate Ask page; `/ask` links open the panel.

- Uses your own text AI provider, which receives the question and the passages it needs.
- Answers cite their sources. A citation opens the recording at that moment.
- Read-only: it can draft text, but cannot send or change anything.
- The chat is kept for the browser tab; **New chat** clears it.
- Limited to 120 questions an hour.

## Agent access (MCP)

AI agents can search and read your transcripts at `/api/mcp`, using an API key as a Bearer token. The address is shown in Settings with your API keys. Three read-only tools are offered: `search_transcripts`, `list_recordings` and `get_transcript`.

## Provider setup

- Adding or editing a provider now lists the models your server offers, not only OpenRouter's.
- It says what a transcription model cannot do (speaker labels, word timestamps, correcting the speaker count) when that can be known.

## Exports

Both export formats include speaker segments, and include the edited transcript beside the original.

## New design

- Apple-style neutrals with a purple accent, in light and dark, using system fonts.
- Liquid Glass tabs, filter controls and play button (WebGL2, with a plain fallback).
- Translucent sidebar, menus, dialogs and player.
- The sidebar is on the Library, recording and Settings pages on desktop, and folds to a narrow rail. Expand it for your recorders and account menu.
- A light/dark button in the sidebar and phone menu; the choice is saved to your account.
- A new waveform of rounded bars, coloured by speaker when there are two or more, with a glowing playhead.
- A floating two-row player, and a gradient waveform on the sign-in pages.

`docs/design/DESIGN.md` describes the design in detail. The colours and fonts also apply to the public landing page.
