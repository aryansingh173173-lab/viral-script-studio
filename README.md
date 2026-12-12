# Viral Script Studio

## Hosted website and video styles

Vercel serves the browser-only demo from public/. No server secrets, disk projects or paid generation endpoints are deployed. Drafts live in the current browser and demo uploads are temporary. The local edition below supports persistent media and optional paid requests.

Open **Video style** on Idea or Viral script. Browse 58 recipes, choose one of 8 base families or describe your own look. Search by name or use case. Select a tile and press **Use this style**. Visual direction is included in script generation, planning, media prompts and text export. Changes preserve dialogue. Regenerate if you want the existing script rewritten. Reopen an approved script before changing its style and then replan. The Last Chai is fixed sample artwork. Styles guide future generation and do not repaint existing files.

Style summaries come from [Cinecode](https://github.com/sarpstar/cinecode) with 51 preview posters from [LemoLab](https://github.com/lemomo-ai/lemo-opuscar/tree/d33bdea74eeecde3922b0fbad227f0d3dc7afe75/styles). The seven additional recipes use original illustrated tiles. See NOTICE.txt for MIT licences. No third-party hooks or rendering code run in the studio.

## Local website

Plan a 9:16 short, review every image and line, then assemble clips in order. Start with **The Last Chai** to try an 80-second film with two characters, two locations and ten shots.

## Open the website

1. Clone the repository or extract the release ZIP and keep the folders together. Use Node.js 18 or newer. The local server needs no extra packages.
2. On Windows, double-click `start.bat`. It opens [localhost:5178](http://localhost:5178) by default. If another program occupies that port, the launcher tries 5179, 5180 and then an available port. Use the address printed in the terminal.
3. On any supported computer, you can instead open a terminal in the folder containing `server.js`, run `node server.js` and visit [localhost:5178](http://localhost:5178). This command uses the default port unless you set `PORT`.
4. Keep the terminal open while working. Press **Ctrl+C** in that window to stop the server. Launch again and reopen your project to continue.

Run `node build.cjs` to create the portable file. For a quick look without a server, open `Viral-Script-Studio.html` directly. The portable page includes the sample stills. You can also open `public/index.html` with the supplied media folder in place. Use the server for work you want to keep.

## Choose a working mode

| Mode | How to enter | What to expect |
| --- | --- | --- |
| Demo | Open the HTML file directly | Local sample text, drawn layouts, prepared stills and browser voices. Uploaded media lasts for the current session only. |
| Manual Flow | Start the server without an API key | Save projects on disk. Edit the local draft, copy prompts into Google Flow and upload the results. Flow may require its own account and credits. |
| Live | Start the server with your own Gemini API key | Request a script, plan, image, speech file or clip individually. You can still copy prompts and upload images or clips manually. |

The studio itself has no sign-in. A Live indicator means the server found a key. Actual model access, billing and provider compatibility still need verification on your account.

The example uses **prepared AI-generated stills**. The offline sample text and drawn placeholders are separate, labelled aids. Local drafting applies simple rules to your idea and edits. Review phrasing and translations yourself. A moving still rehearses the timing of a clip. It produces no MP4.

## Walk through one film

1. **Idea.** Enter a short premise, choose a platform and spoken language, and optionally set a tone. Keep the sample idea for your first walkthrough.
2. **Script.** Check the opening, beat timing, spoken lines, silent-viewing text, payoff and caption. Keep the speaker name on each line, for example `Ramu: Ek tumhari. / Aditya: Aur woh?`. Edit directly or request a rewrite.
3. **Optional reference.** Pick a local video. The browser samples frames and estimates cuts, first cut, average shot length, duration and dimensions. Four thumbnails help you check the result. Flashes and camera movement can look like cuts. A pasted link stays a note. The studio does not download reels. Review any rewrite and approve the script.
4. **Shot list.** Set the maximum length and models before planning. The defaults are Nano Banana 2 at Medium (1K) and Omni 1.2 Flash at 4K. At most eight seconds fit in a shot. An 80-second plan has ten shots. Check each location, character, prop, camera move, line and sound before approval. Replan after changing length. Shortening a film can leave too many words to fit.
5. **Characters and locations.** Copy each editable prompt into Flow or generate that item in Live mode. Use a full-body character image and an empty location. Upload and approve each result, then approve its group.
6. **First frames.** Supply the location image first, followed by the character images in the order shown. Check the face, clothes, place and opening action. Approve every frame and then the group.
7. **Audio.** Choose one voice per speaker and add a delivery style if needed. Browser speech depends on installed voices. Live speech creates individual WAV files. Preview the film with timing, captions and camera movement. Press **Escape** to stop. Approve audio before paying for clips.
8. **Video.** Use the approved first frame and the clip prompt for each shot. Upload a real clip from Flow or request it in Live mode. Check each clip, play the whole sequence and approve the film.

To change a completed stage, confirm **Reopen** twice. This clears that approval and later approvals while keeping saved files. Generating a new script resets the plan and approvals. Review any earlier media before using it again.

## Join the clips

Install FFmpeg separately if you want a single video. Open PowerShell in the studio folder containing `server.js` and run the join command shown at the video stage. Its first line changes into the right project's `assets` folder. Check that all real clips are present first. Matching codecs, resolution, frame rate and audio settings give the most reliable stream copy. If clips differ, normalize them in an editor before joining. The preview's overlays and subtitles remain editing guides. Add final titles, subtitles and any audio mix in your editor.

## Privacy, costs and backups

The server listens on `127.0.0.1` only. The reference video and thumbnails stay on this computer. A Live rewrite uses the script, idea, reference measurements, creator note and requested changes. Keep private information out of these text fields. Paid media requests send the relevant prompt, approved reference images or first frame, or the chosen spoken line and style to the provider. Copying content into Flow shares what you paste there.

To enable Live mode, copy `.env.example` to `.env` beside `server.js`, fill in `GEMINI_API_KEY` there and restart. Never put the key in the page, project, prompt or shared ZIP. Remove the key from the server environment and restart to return to Manual mode.

**Check the price on the individual button before clicking.** The side panel separates estimated production cost from logged spend. The 12 December 2026 rates in `config.json` come from the supplied brief and starter configuration. Confirm model IDs and current prices with your provider. For the example, 14 images at $0.067 each come to about $0.94. Eighty seconds at $0.209 per second come to $16.72 before speech and script costs. Flow credits are separate. Treat “price not checked” as unknown. Check the provider's own billing record before repeating a failed request.

Each server project lives under `projects/<id>/`.

| Location | Contents |
| --- | --- |
| `project.json` | Current script, plan, prompts, selections, progress and approvals |
| `backups/` | Up to 30 previous project saves |
| `reference/` | Local reference video and previous copies in `history/` |
| `assets/` | Character, location and shot images, speech files and video clips |
| `assets/history/` | Earlier versions of replaced media |
| `spend.json` | Dated, estimated API costs for this project |

For an independent backup, stop the server and copy the entire project folder. A single JSON file cannot restore replaced media.

## Quick checks

- Generate a local draft without a key. Confirm later steps stay locked until approval.
- Add a reference, check four thumbnails and reopen the server project after a refresh.
- Plan 80 seconds and confirm ten shots. Change the length and confirm replanning is required.
- Replace one image and check its earlier version in `assets/history/`.
- Preview speech and subtitles. Try **Escape**. Check that no video request runs when you approve audio.

For development, edit the source under `src/` and run `node build.cjs` to rebuild the single-page site. Run `node test-server.cjs` for local server checks with temporary projects and simulated provider responses.
