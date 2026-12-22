# Sonara

[Open Sonara](https://hazfr21.github.io/sonara/) · A personal, offline-capable music player for the browser.

Import your own audio, like tracks, build playlists, search by title or artist, reorder the queue, shuffle, repeat and set a sleep timer. The library starts empty. Only songs you import appear in it.

## Start listening

1. Open the app online and wait for **Offline ready** in Settings.
2. On iPad, use Safari’s **Share → Add to Home Screen**. Launch that copy before importing because browser and installed storage can be separate.
3. Choose **Import music** and select one or more audio files from Files. You can also drop files into the app or use **Add folder** in supported browsers. File support depends on your browser’s decoders. Sonara reads ID3 tags and looks for embedded JPEG or PNG covers in MP3, FLAC and M4A files. A music note appears if no cover is available. A filename like `Artist - Title.m4a` also works.
4. Start a song, or open **Your library → Play all**. Repeat starts on **all** to loop the queue. Tap the repeat control to cycle through one track, off and all. Leave the player open for background playback.

Sonara uses the browser’s audio element and Media Session controls where available. Background playback, advancing while locked, and sleep timer precision depend on the browser and operating system. Closing the player stops playback. For a device check, start a short playlist, switch apps, lock the screen and verify both track changes and the lock-screen controls.

## Storage and privacy

Audio stays in IndexedDB and preferences in local storage. The service worker caches the application files. There is no upload service, analytics or account. Storage is local to the browser, device and site origin. Clearing website data or browser storage eviction can remove library copies and playlists. Keep your originals. Removing a song in Sonara leaves the source file untouched.

## Development

Use Node.js 20 or newer. There are no package dependencies.

```sh
node serve.js
node --test
```

Open [the local player](http://127.0.0.1:4173/). Serve the repository root over HTTPS or localhost for service worker support. GitHub Pages serves the root of the main branch. Increment the cache version in `sw.js` when changing the application shell. Close existing tabs and reopen for an updated worker to activate.

The tests cover empty libraries, saved playlists and queues, file metadata, playback and the offline cache. To check persistence manually, import local tracks, make a playlist, pause halfway through a song, reload and resume. Try removing the last track and importing again. Disconnect after offline setup and reload to test local playback.
