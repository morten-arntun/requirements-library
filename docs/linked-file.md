# Linked Library File

Settings › Bibliotek › «Koblet bibliotekfil» keeps the library in a complete backup JSON file on disk, for example in a Nextcloud or OneDrive folder. IndexedDB stays the working store; the file is the shared copy.

- **Connect:** «Opprett ny fil…» writes the current library to a new file. «Koble til eksisterende fil…» reads the file and merges it into the library (same rules as import: new objects are added, drafts changed in the file replace local drafts, published versions never change), then writes the combined result back. On an empty browser this loads the library from the file.
- **Saving:** about one second after each change the whole library is written to the file. Each write counts as an export, so the unexported-changes warning disappears.
- **Changes elsewhere:** the file is checked on window focus and every 30 seconds. If the file changed and there are no unsaved local changes, it is read in automatically. If both changed, saving pauses and a banner offers «Les inn endringer fra filen» or «Overskriv filen med dette biblioteket».
- **Conflict:** if the file cannot be combined (for example a different published version with the same ID), saving pauses and the issues are listed. Nothing is overwritten without an explicit choice.
- **Permission:** after a restart Chrome and Edge ask once more for access; the banner shows «Gi tilgang til filen».
- **Limits:** File System Access API, Chrome and Edge only. Meant for one person on several computers, not simultaneous editing. Demo mode never uses the file. The file handle is stored per environment (production, previews).
