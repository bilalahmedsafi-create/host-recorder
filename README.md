# Host Recorder

Record a voice-over and the on-camera parts of a script in one browser tab. No install, no account, nothing is uploaded: every take is saved straight into a folder on your computer.

Needs Google Chrome or Microsoft Edge on a computer.

**Open it here: https://bilalahmedsafi-create.github.io/host-recorder/**

Want it on your own computer? Press the green **Code** button, then **Download ZIP**, unpack it and open `index.html`. The web page is easier: it loads the Google Doc from its link, and it always is the newest version.

## Use it

1. Paste the link of the Google Doc (shared as "Anyone with the link"), or copy the whole doc and paste it.
2. Choose a save folder, check the microphone and the camera, press **Start recording**.
3. Read. **Space** = line done, next line. **R** = say this line again. Silence is cut, so read ahead as long as you like.
4. At a yellow part the camera opens. Read it through, press **Space**, look at the arrow. The words follow your voice.
5. Stop any time. The start page offers **Continue** the next day.
6. **Finish** makes one folder, `Send this`: `voice.wav`, `cam-01.mp4`, `cam-02.mp4` and so on, `notes.txt` and `handin.json`.

## Good to know

- **First time?** "Try a practice round" on the first page: two lines and one on camera, about a minute. It shows the keys as you use them. Nothing is kept.
- **Hear what you just read.** Stop with Enter, then press **L**. You do not have to go back to the line: L, R (read it again), Backspace (delete), the take keys, E and F all mean the line you just read, until you move the marker.
- **Takes.** Every line keeps all its takes. The arrow keys go through them and play them; the one on screen is the one that is used. Delete has an undo.
- **Keys.** Press **?** to see them all. Click a key to change it. A foot pedal or a presentation clicker can be the second key.
- **Which mic.** If the bar stays empty, press "Find my mic" and keep talking for 5 seconds. It listens to every microphone and picks the one that hears you best.
- **Mic volume.** The slider sits at the bottom, with your live level in words. "Set it for me" listens to you for 5 seconds.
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

It is three static files. Any web server works, for example `python3 -m http.server 8777 --bind 127.0.0.1` in this folder. Opened as a plain file it works as well, but then the script has to be pasted, because Google does not let a plain file load a doc link.
