# Change log of Folder Note Revamped (originally Folder Note Plugin by xpgo)

**For updating from version < 0.4.0**, please refer to [Update from old version](update-old-version.md).

## 1.2.x

<!-- release-notes:1.2.0 -->
> **What's New in v1.2.0 — New Folder Brief Card Types:** Folder briefs (`ccard`) can now show cards for more of your vault: Obsidian **Bases** (`.base`) and **Canvases** (`.canvas`) appear automatically, and an opt-in **Include non-note files** setting adds cards for PDFs, images and other common attachments.
<!-- /release-notes:1.2.0 -->

- Obsidian Bases (`.base`) and Canvas (`.canvas`) files in a folder now get their own cards in folder briefs, with distinct labels and colors; they always appear regardless of the new setting (1.2.0)
- new **Include non-note files** setting (off by default) adds cards for PDFs, images, documents, media and archives to folder briefs, with a fixed built-in list of supported file types (1.2.0)
- attachment cards show a colored type banner and default text; they are read from file metadata only, so large files are never opened (1.2.0)

## 1.1.x

<!-- release-notes:1.1.0 -->
> **What's New in v1.1.0 — First Net-New Feature Release:** Previous `1.0.x` updates focused on reviving the plugin, modernizing the codebase for current Obsidian, and squashing long-standing bugs. **Version 1.1.0 marks our first major wave of net-new feature enhancements and workflow upgrades** built specifically for Folder Note Revamped.

### Interactive Folder Note Creation & Linking in `ccard`

Folder cards inside `ccard` blocks are now interactive: linked folders show a folder-note badge and open on click, while unlinked folders give you a one-click quick-create `sparkles` button right on the card banner to create and attach a folder note on the spot—no file explorer hunting required.

| 1. Quick-create button (sparkles) | 2. Hover tooltip | 3. Instant in-place morph |
| :---: | :---: | :---: |
| ![Unlinked folder card with quick-create sparkles button](https://raw.githubusercontent.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/main/image/ccard-create-note-button.png) | ![Hovering the quick-create sparkles button shows the 'Create folder note' tooltip](https://raw.githubusercontent.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/main/image/ccard-create-note-hover.png) | ![Folder card morphs in place into a linked card with the folder-note badge](https://raw.githubusercontent.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/main/image/ccard-create-note-morphed.png) |
| Unlinked folder cards show a quick-create `sparkles` button in the top-right corner of the banner. | Hovering the `sparkles` button previews the **Create folder note** action. | Clicking the `sparkles` button creates the folder note (using your configured layout & template) and immediately morphs the card into a linked card with the folder-note badge. |
<!-- /release-notes:1.1.0 -->

- **Clickable linked `ccard` cards:** folder cards in `ccard` blocks (`folder_brief_live`, `{{FOLDER_BRIEF}}`, and "Insert Folder Brief") now link directly to their folder note when one exists across Inside, Index, and Outside layouts (avoiding duplicate cards in Outside mode); clicking anywhere on a linked card opens the note (with `Ctrl`/`Cmd` opening in a new tab), hover lift applies only to linked cards, and clicks are ignored while text is selected so card text can still be copied; folder linking was inspired by an initial proof-of-concept (PoC) PR by [marquiswang](https://github.com/marquiswang) in the original repo, with all production code written independently from scratch including layout support and note existence checks ([#71](https://redirect.github.com/xpgo/obsidian-folder-note-plugin/issues/71), 1.1.0)
- **Quick-create folder notes from `ccard`:** folder cards display a folder-note badge when linked or a quick-create `sparkles` button when unlinked in the top-right corner of the thumbnail banner (in both `cute` and `strip` views); clicking the `sparkles` button creates and opens the folder note using your configured template and morphs the card in place into a linked card without waiting for a code-block re-render (1.1.0)
- **Exclude filter for `folder_brief_live`:** add an `exclude` option (single string or list, supporting exact matches, relative paths, and `*`/`?` wildcards) to `folder_brief_live` `ccard` blocks to filter out matching folders and files ([#50](https://redirect.github.com/xpgo/obsidian-folder-note-plugin/issues/50), 1.1.0)

## 1.0.x

Version numbering restarts at 1.0.1 for Folder Note Revamped. The jump accounts for the differences from the original plugin: the original's last release was 0.7.3 (its `package.json` said 0.9.7), and this revamp has a new plugin ID, so it is a separate plugin from there on.

- rename to Folder Note Revamped with new plugin ID `folder-note-revamped` (1.0.1)
- fix plugin not loading in current Obsidian by compiling to ES2018 (1.0.1)
- use `view.editor` instead of removed `view.sourceMode.cmEditor` (1.0.1)
- fix typos in the README, docs and settings page; thanks to [GitAritron](https://github.com/GitAritron) for reporting them in the original repo (1.0.2)
- the "Insert Folder Brief" and "Make Current Note to Folder" commands no longer throw when no file is active; thanks to [RyzenFromFire](https://github.com/RyzenFromFire) for the fix in the original repo (1.0.2)
- show Cmd/Option instead of Ctrl/Alt in the "Key for New Note" setting on macOS (1.0.2)
- files that share the folder's name but are not the folder note (for example `<folder>.pdf` or `<folder>.base`) are no longer hidden in the file explorer; the folder note is now matched by its full path instead of its title ([#9](https://github.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/issues/9), 1.0.3)
- the `folder_brief_live` ccard block now lists the folder of the note that contains it instead of the active note, so it works in split panes, hover previews, embeds and canvas, and no longer throws when no file is active; based on [headhunter45](https://github.com/headhunter45)'s PR in the original repo ([#2](https://github.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/issues/2), 1.0.4)
- ccard blocks now list a folder from the vault tree (`TFolder.children`) instead of the file system, so hidden folders such as `.obsidian` and anything inside dot-folders no longer show up, and `folder: /` lists the vault root; based on [headhunter45](https://github.com/headhunter45)'s PR in the original repo ([#2](https://github.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/issues/2), 1.0.5)
- add a Waypoint section to the README for graph view (docs only) and tidy the README; thanks to [erwanp](https://github.com/erwanp) for the idea in the original repo ([#8](https://github.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/issues/8), 1.0.6)
- document card image sizing and that a card `link` cannot open folders outside the vault in `doc/ccard-syntax.md` ([#8](https://github.com/SamPlaysKeys/obsidian-folder-note-revamped-plugin/issues/8), 1.0.6)
- the settings page title now uses `Setting.setHeading()` instead of a raw heading element, as the Obsidian plugin review recommends (1.0.6)
- raise the minimum Obsidian version from 0.9.12 to 0.14.8, the newest `@since` version of the Obsidian APIs the plugin uses (`registerDomEvent`); the old value was inherited and too low, and the Obsidian plugin review flagged that the plugin uses newer APIs than the listed minimum (1.0.6)
- raise the minimum Obsidian version from 0.14.8 to 0.16.0; 1.0.6 listed 0.14.8 but `openLinkText` needs 0.16.0 (1.0.7)
- remove the title from the settings page (1.0.7)
- clean up the code for the Obsidian plugin review: `let`/`const` instead of `var`, typed ccard and rename/delete code, awaited promises, Obsidian's element helpers, popout window support for the explorer click handler and timers, and the default settings are no longer overwritten (1.0.7)
- stop attaching a zip file to releases; only `main.js`, `manifest.json` and `styles.css` are published (1.0.7)
- fix a note being treated as a folder note when its name only ends with the folder's name (for example `Meeting Notes/Notes.md` with the Inside method); renaming such a note no longer renames its parent folder (1.0.8)
- rename folders and notes through Obsidian's file manager instead of the raw file system, so links to renamed items are updated according to your Obsidian settings (1.0.8)
- replace theme CSS variables that no longer exist in Obsidian (`--text-nav-selected`, `--background-accent`) with current ones, so folders that have a note and the ccard card background use your theme's colors again (1.0.8)
- a `folder_brief_live` ccard block in a note at the vault root now lists the vault root instead of rendering nothing; `folder: /` and an empty `folder:` also mean the vault root (1.0.9)
- ccard blocks now explain in the developer console why they render nothing: a `folder:` that does not exist in the vault, a block with no source note, a folder that cannot be determined, and an unknown `type:` (1.0.9)
- fix the new folder note template mangling text that contains `$` patterns: a folder name like `Price $& list`, or a note abstract with `$$` (for example LaTeX), no longer breaks `{{FOLDER_NAME}}`, `{{FOLDER_PATH}}` and `{{FOLDER_BRIEF}}` (1.0.9)
- document the Obsidian community plugin directory as the recommended install method in the README, and keep BRAT as the manual method for testing releases early (1.0.9)
- fix folder note sync losing renames in "Inside" mode: when several folders or folder notes are renamed at once (a script, a sync, a multi-select), every one now gets its folder note or folder renamed, not just the first; a rename that cannot be done (the name is taken, or the folder moved again) is skipped and logged instead of raising an unhandled error; moving a folder note out of its folder no longer renames the folder (1.0.10)

## 0.7.x

- add strip style view of item data (0.7.3)
- use {{FOLDER_BRIEF_LIVE}} for default initial content (0.7.2)
- add Keyword {{FOLDER_PATH}} for initial content (0.7.1)
- fix multiple usage of some keywords for initial content (0.7.1)
- add imagePrefix key for ccard (0.7.0)
- add noteOnly Key for folder_brief_live (0.7.0)
- fix showing both folder and note for outside mode (0.7.0)
- hide settings according to folder method (0.7.0)

## 0.6.x

- fix inserted card header for folder (0.6.6)
- fix yaml head for note brief (0.6.5)
- use local image path in ccard (0.6.4)
- better folder note brief (0.6.4)
- folder_brief_live use plain text of md paragraph (0.6.3)
- fix the escape of quotes (0.6.2)
- folder_brief_live uses the first paragraph note for its brief (0.6.1)
- folder_brief_live supports wiki style image (0.6.1)
- Add option for the key to create new note (0.6.0)
- Add command for creating a folder based on a note file (0.6.0)

## 0.5.x

- Fix the folder overview card for folder (0.5.2)
- Fix the hiding issue for Outside-Folder method (0.5.1)
- Add automatically rename for Inside-Folder method (0.5.1)
- Add options for three different folder note file method (0.5.0)
- Add options for auto rename (0.5.0)

## 0.4.x

- auto rename folder when the note file name changes.
- move note filename with {{FOLDER_NAME}} to out of folder for better orgnization. (0.4.0)

## 0.3.x

- add keyword {{FOLDER_BRIEF_LIVE}} for initial content to generate folder overview in real time. (0.3.3)
- Insert folder overview by command: ctrl+p, Insert Folder Overview (0.3.2)
- Reorganized source code and fixed a mini bug (0.3.2)
- Fix the command key on Mac (0.3.1)
- Automatically generate card-view of folder overview (Experimental).
- Add keyword {{FOLDER_BRIEF}} for generating the folder overview.

## 0.2.x

- Fix folder and note name check for hiding. (0.2.5)
- Add settings option to hide or unhide folder note file. (0.2.3)
- Fix: failed to create note file when create a new folder. (0.2.2)
- Change: change the default note name to _about_ because of folder rename problem. (0.2.2)
- Add: settings tab (0.2.1)
- Note name and contents can be configured. (0.2.1)

## 0.1.0

- Add description note for a folder: CTRL+Click on a folder node in the file explorer panel.
- Show description note of a folder: Just Click the folder.
- Delete description note of a folder: Just delete the opened note file.