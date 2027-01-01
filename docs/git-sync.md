# History and sync with Git

The app has no Git support and stores no passwords or tokens. Git works outside the app, on the linked library file. This gives a change log across PCs, a way back to any earlier state and, if wanted, review through pull requests.

## Set up (once per PC)

1. Clone the private data repository, e.g. `git clone git@github.com:<owner>/requirements-data.git ~/requirements-data`. Never use the public app repository for real data.
2. Open the app in Chrome or Edge (the linked file needs the File System Access API; Brave turns it off).
3. Innstillinger › Bibliotek › link the library to a file in the clone, e.g. `~/requirements-data/library.json`. The first PC creates the file; the others link to the existing file.

## Daily use

1. **Before you start:** `git pull` in the clone. The app reads the changes from the file.
2. Work as usual. The app saves to the file.
3. **After a natural stopping point** (e.g. a round in Gjennomgang): `git add library.json && git commit -m "Gjennomgang: SD-krav" && git push`. GitHub Desktop or the editor's Git view works just as well.
4. CI in the data repository validates the file against the schemas ([data-repo-ci.md](data-repo-ci.md)).

## Rules that avoid conflicts

- One PC at a time: pull before you start, push when you stop.
- One publisher per subject area. Requirement numbers are assigned when a requirement is published, so two people publishing in the same subject area on different branches can both take the same number.
- On a merge conflict in `library.json`: do not merge by hand. Keep one side (`git checkout --theirs` or `--ours`), and bring the other side's changes in with Import/eksport, which validates the file and rejects anything that conflicts with published history.

## Security

- The file is stored unencrypted on disk and in the Git history. Use a private repository and keep access to it limited.
- Git credentials stay in Git (SSH key or the system credential store), never in the browser.
- «Eksporter for deling» removes author names and source references if a file is to leave the organisation; a Git repository keeps the full history.

A split into one file per subject area (smaller diffs, fewer conflicts) is listed under «Possible later features» in [implementation-roadmap.md](implementation-roadmap.md).
