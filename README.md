# Host Recorder

Record a voice-over and the on-camera parts of a script. No account, nothing is uploaded: every take is saved straight into a folder on your computer.

Needs Google Chrome or Microsoft Edge on a computer.

**Open it here: https://bilalahmedsafi-create.github.io/host-recorder/**

Want it as a program? Open the page and press **Install it on this computer**. It gets its own window and icon, starts without internet, and takes a new version by itself, never while you record. (No button? In Chrome: the three dots, Cast, save and share, Install page as app. In Edge: the three dots, Apps.)

## Use it

1. Paste the link of the Google Doc (shared as "Anyone with the link"), or copy the whole doc and paste it.
2. Check that the microphone bar moves, press **Choose a folder and start**. Use a normal folder on your computer: Google Drive or OneDrive can lock a file while it is being written.
3. Press **Space** once and read, as long as you like, with no key between the lines. Slipped? Click the line you want to start again from and go on reading. **Space** again = this part is done.
4. At a yellow part the camera opens. Read it through, press **Space**, look at the arrow. The words follow your voice.
5. Stop any time. The start page offers **Continue** the next day.
6. Only the camera parts, or only the voice? Choose it under "How you record", or at the top while you work.
7. **Finish** makes one folder, `Send this`: `voice.wav`, `cam-01.mp4`, `cam-02.mp4` and so on, `notes.txt` and `handin.json`.

## Good to know

- **First time?** "Try a practice round" on the first page: two lines and one on camera, about a minute. It shows the keys as you use them. Nothing is kept.
- **Reading on.** The marked line follows your voice and finds your speed by itself. It can be a line off for a moment, and that does not matter: where each line sits, and where a new start joins the old one, is found afterwards from the sound. If the page is not sure where you stopped, it asks. If it is not sure of a join, it says so on that line: listen there. Do you like a key after every line better? Choose "One line at a time" under "How you record".
- **Raw sound.** It records at 48 kHz, 24 bit, with the browser's noise suppression, echo cancellation and auto gain off. The page checks that with your microphone and says it under "Microphone". The mic volume slider is plain volume and nothing else. Between days the volume is evened out; Settings turns that off.
- **Voice effects.** Finish puts EQ, gate, compressor and limiter on `voice.wav` and on the sound of every camera file. "Hear it raw" and "Hear it with effects" play your own voice first. Choose "On", "On, 2 dB quieter" (if it sounds distorted) or "Off, raw sound". Nothing is permanent: change it and press Finish again. The raw voice is kept as `voice-raw.wav` next to the folder. The numbers are at the top of `voice.js`.
- **Your own sound.** Rather do it yourself? Set the voice effects to "Off, raw sound", finish, take `voice.wav` into your audio app, clean it up without cutting or moving anything, save it as WAV, 48 kHz, and drop it on the Finish window. It becomes the voice file and the sound of every camera file. The picture is not touched. A file that runs differently is refused, and the raw voice is kept as `voice-raw.wav` next to the folder.
- **Hear what you just read.** Stop with Enter, then press **L**. You do not have to go back to the line: L, R (read it again), Backspace (delete), the take keys, E and F all mean the line you just read, until you move the marker.
- **No sound coming in?** If the microphone hangs, the page stops, keeps what you read, opens the microphone again and says so. If your speakers do not answer (another audio program may hold them), only listening waits: recording works all the same.
- **A crash?** While you read on, the sound is put on your disk every 15 seconds. Open the script again and it is there.
- **Takes.** Every line keeps all its takes. The arrow keys go through them and play them; the one on screen is the one that is used. Delete has an undo.
- **Keys.** You only need **Space**. Press **?** to see them all. Click a key to change it. A foot pedal or a presentation clicker can be the second key.
- **Which mic.** If the bar stays empty, press "Find my mic" and keep talking for 5 seconds. It listens to every microphone and picks the one that hears you best.
- **Mic volume.** The slider is on the first page and under **More**. Your live level is at the bottom, in words. "Set the volume for me" listens to you for 5 seconds.
- **Picture.** Press **P** at a camera part: zoom, brightness, colours, sharpness, grain. "Set it for me" reads your face and the light. What you see is what is recorded. With everything at zero the camera's own picture is recorded untouched.
- **Lips and sound.** Watch your first camera take. If the picture is late, choose how much in Settings.

## The hand-in folder

`voice.wav` (48 kHz, 24 bit, the whole read in order, camera parts inside), `cam-01.mp4` and so on (numbered like the script's yellow parts), `notes.txt` (for people) and `handin.json` (for tools: the doc's id, every line with its place in `voice.wav`, every camera file with the words it covers, changed words, notes, what is missing).

## The script

- Headings are chapters. Every paragraph is one line to read.
- Yellow highlight = camera part. Pink or green highlight = a note, not read out loud.
- `Say it: Name = how to say it | Name = how to say it` shows the pronunciation under each line that has the name.
- Plain text works too: `# Chapter`, and `[CAM] ... [/CAM]` around a camera part.

## Run it yourself

It is a few static files. Any web server works, for example `python3 -m http.server 8777 --bind 127.0.0.1` in this folder. Opened as a plain file it works as well, but then the script has to be pasted, because Google does not let a plain file load a doc link.
