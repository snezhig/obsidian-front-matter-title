# Changelog

Notable changes per release. The release workflow publishes the section matching
the released version as the GitHub Release notes, then appends a "Full Changelog"
compare link. Headings must be `## X.Y.Z` (the version, no `v`) so CI can find them.

At release time, rename `## Unreleased` to the version being released.

## 4.5.1

### Fixed

- File Explorer shows note and folder titles again on Obsidian 1.16 (#309).
- On Obsidian 1.16, hiding inline titles hides the plugin title too. Showing them again displays just one title (#313).

## 4.5.0

### Added

- Find plugin settings by name or description in Obsidian’s settings search. Search also recognizes English names, translated processor modes, and former Russian labels.

### Changed

- Titles appear up to three seconds sooner at startup. The Boot delay setting still applies.
- This release requires Obsidian 1.13.4 or later. If you use Obsidian 1.12.0–1.13.3, keep Front Matter Title 4.4.2.
- Note Link now shows proposed link changes in Obsidian’s standard confirmation dialog.

### Fixed

- Bookmarks no longer reports an error when the core plugin is disabled or its pane is closed (#307).
- Note Link no longer rewrites existing notes or prompts for changes when Obsidian indexes the vault at startup.
- Plugin settings follow the Obsidian interface language even when the date formatting language differs.
- Note Link preserves edits from open tabs and other plugins, leaves code blocks untouched, and keeps links inside their table cells.
- Each open File Explorer shows note titles and keeps its own sort order.
- Search results keep their note titles when you reopen Search or use it in another window.

## 4.4.2

### Fixed

- With Backlink enabled, the Links section of the Outgoing links pane shows the configured title of each linked note (#284).

## 4.4.1

### Fixed

- The mobile file explorer shows note titles as soon as the sidebar opens, including after returning from a note (#300).

## 4.4.0

### Added

- Explorer can show a folder's title from its index note. Choose the note's filename in Explorer → Manage.
- Dragging a note from the file explorer into the editor now uses its Suggest title when “Add title to inserted links” is on.
- Quick Switcher can find notes by their Suggest title, even when Alias is off.

### Fixed

- With the Backlink feature enabled, Unlinked mentions now show the configured title
  of the source note in Backlinks and of each possible destination in Outgoing links (#284).
- Hovering over the Outline, Backlinks, or Outgoing links tab now shows the panel name
  when the Tabs feature is enabled (#298).

## 4.3.0

### Added
- Suggest can show note titles without adding them as aliases to inserted links (#292).

### Fixed
- Canvas titles update more reliably when cards load or the plugin is reloaded.
- Explorer titles stay in place when its file list is rebuilt or the workspace changes (#294).
- Switching between reading and editing modes no longer shows both the filename and title (#295).
- Templates such as `title|#heading` now use the heading when the title property is missing,
  including notes without frontmatter (#296).

## 4.2.0

### Added
- New `#h1` to `#h6` template placeholders take the first heading of that exact level.
  For example, `#h1` uses only the H1 and falls back when the note has none. `#heading`
  still takes the first heading of any level (#286).

### Fixed
- The note title no longer disappears when an image (or any other file) is added to the
  vault while a note is open. Adding a file made the plugin drop the title of every open
  note and leave nothing in its place until a reload (#285).

## 4.1.1

### Fixed
- The note title and the file name no longer appear together at the top of a note. This
  happened with themes that style the inline title, such as anuPpuccin. Now only the note
  title is shown (#280, #234, #123).

## 4.1.0

### Added
- Note titles now also show under "Unlinked mentions" in the backlinks panel (#190).

### Fixed
- Files added from outside Obsidian (e.g. via sync) now get their title in the file
  explorer right away, without needing a reload (#250).
- Bookmarked files placed inside a group now show their title (#257).
- Composite templates now work with non-Latin frontmatter keys, such as Chinese (#256).
- Tab titles are no longer lost when switching between tabs (#248, #277).
- Fixed a crash that could leave the interface blank after switching a workspace that has
  pinned tabs (#251).

### Changed
- The "loading" notifications on startup now only appear in Debug mode (#270).

## 4.0.0

### Added
- After the plugin updates, a short note pops up explaining what changed and where the
  project stands.

### Fixed
- Sorting the file explorer by created or modified date works again. Before, turning the
  plugin on left you stuck with name sorting only (#262).

### Changed
- The plugin is more robust when Obsidian updates. If a new Obsidian version changes
  something a feature depends on, only that one feature turns off (with a short notice)
  instead of the whole plugin breaking or showing a blank screen (#233, #251).

### Internal
- Added a Docker-based dev/test setup and end-to-end tests that run against a real Obsidian,
  fixed a build error, and fixed cloning the plugin's submodule (#273).
