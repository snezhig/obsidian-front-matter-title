# Features

A **feature** is a single place in Obsidian where the plugin replaces the displayed filename with your frontmatter title. Each one is independent: turn on only the places you care about in **Settings → Front Matter Title → Features**.

Every feature uses your title [template](./Templates.md). By default they all share the **Common main template** (`title`), but each feature can use its own template — click **Manage** next to a feature to set one.

The features below are grouped by where you'll notice them.

---

## Navigation & lists

These help you find notes by their real title instead of a cryptic filename.

### Explorer

> Replace shown titles in the file explorer.

The most common feature to enable first.

|          Disabled           |          Enabled           |
|:---------------------------:|:--------------------------:|
| ![](img/Explorer%20Off.png) | ![](img/Explorer%20On.png) |

#### Folder titles from index notes

Explorer can label a folder using the title of a note inside it. For example, the folder `projects/p042` can appear as **Billing migration**.

1. In **Settings → Front Matter Title**, enable **Explorer** and open **Manage**.
2. Turn on **Folder titles from index notes**. This option is off by default.
3. Set **Index note filename** to the Markdown filename you use, including `.md`, and close settings. The default is `index.md`. Explorer looks directly inside each folder for that file.

![Explorer Manage with Folder titles from index notes enabled and Index note filename set to index.md](img/ExplorerFolderTitles%20Manage.png)

With the default Explorer template (`title`), put this frontmatter in `projects/p042/index.md`.

```yaml
---
title: Billing migration
---
```

The selected note appears as **Billing migration** in both screenshots because Explorer also uses `title` for notes. Its file on disk is `projects/p042/index.md`. Watch the folder row directly above it change from **p042** to **Billing migration**.

| Folder titles off | Folder titles on |
|---|---|
| ![Folder p042 above the selected note. The caption shows projects/p042/index.md with title set to Billing migration.](img/ExplorerFolderTitles%20Off.png) | ![Folder Billing migration above the same selected note. Its path and title match the first screenshot.](img/ExplorerFolderTitles%20On.png) |

Choose **Rename** on the folder and the editable name is `p042`.

The open Explorer updates when you create or edit the index note. Moving it to another folder updates both labels. Renaming `index.md` to `archive.md` or deleting it brings back **p042**. Explorer also shows **p042** when neither template produces a title or when you turn off folder titles.

Folder labels use the same **Main** and **Fallback** templates as notes in Explorer. See the [heading and custom template examples](./TemplateExamples.md#folder-title-examples).

#### Explorer → Sort

Enable **Sort** in **Explorer → Manage** to sort folders and files by their displayed titles in either alphabetical direction. Folders appear before files. With **Sort** off, Obsidian controls the order. The creation-time and modification-time modes always use Obsidian's sorting.

|            Sort off             |            Sort on             |
|:-------------------------------:|:------------------------------:|
| ![](img/ExplorerSort%20Off.png) | ![](img/ExplorerSort%20On.png) |

### Search

> Replace shown titles in the search results panel.

|         Disabled          |         Enabled          |
|:-------------------------:|:------------------------:|
| ![](img/Search%20Off.png) | ![](img/Search%20On.png) |

### Suggest

#### Quick Switcher

Enable **Suggest**, open Quick Switcher with **Ctrl/Cmd+O**, and type part or all of a note’s title. Quick Switcher searches the title produced by the Suggest **Main** template, using **Fallback** when Main yields no title. Filenames and existing aliases are searchable too. **Alias** can stay off.

The same query is shown below with **Alias** off in both cases. With Suggest on, two notes match **Le Guin — A Wizard of Earthsea**. Use the paths to choose one with the arrow keys, then press **Enter** to open it or **Ctrl/Cmd+Enter** to open it in a new tab. [Book note and template](./TemplateExamples.md#find-a-book-in-quick-switcher)

| Suggest off | Suggest on |
|---|---|
| ![Quick Switcher offers to create a note named Le Guin — A Wizard of Earthsea](img/Suggest%20Off%201.png) | ![Quick Switcher finds Le Guin — A Wizard of Earthsea at books/0042 and books/0084](img/Suggest%20On%201.png) |

#### Link suggestions

When you type `[[`, Suggest shows readable titles in Obsidian’s link suggestions.

Under **Suggest → Manage**, **Add title to inserted links** controls whether selecting a file
suggestion adds its displayed title as the link alias, e.g. `[[note|My title]]`. It is on by
default. Turn it off to keep the readable title in the suggestions while letting Obsidian
insert its normal link text, e.g. `[[note]]`. Existing aliases chosen explicitly are preserved.

The same setting applies when you drag a Markdown note from the file explorer into the editor.
For example, suppose `20261202.md` is at the vault root and its Suggest title is “Release plan”.
With wikilinks and shortest paths, dropping it inserts `[[20261202|Release plan]]`.
With Markdown links and relative paths, dropping it into `Meetings/Agenda.md` inserts
`[Release plan](../20261202.md)`. Both work with **Note Link** turned off.

On an Android phone in portrait mode, the open file explorer can cover the editor and intercept
the drop. In that layout, type `[[` and select the note to insert the link with its title.

The separate **Note Link** feature can still rewrite links inside your notes. Turn off
**Note Link** too if you want to prevent that automatic rewriting.

|            Disabled            |            Enabled            |
|:------------------------------:|:-----------------------------:|
| ![](img/Suggest%20Off%202.png) | ![](img/Suggest%20On%202.png) |

### Bookmarks

> Replace shown titles in the built‑in Bookmarks plugin.

|         Disabled          |         Enabled          |
|:-------------------------:|:------------------------:|
| ![](img/BookmarksOff.png) | ![](img/BookmarksOn.png) |

### Backlink

> Replace shown titles in the Backlinks panel (Linked mentions).

|          Disabled           |          Enabled           |
|:---------------------------:|:--------------------------:|
| ![](img/Backlink%20Off.png) | ![](img/Backlink%20On.png) |

---

## Editor & tabs

These show the title while you read and write the note.

### Tabs

> Replace shown titles in tabs.

|        Disabled        |        Enabled        |
|:----------------------:|:---------------------:|
| ![](img/Tab%20Off.png) | ![](img/Tab%20On.png) |

### Header

> Replace titles in the header of open panes (leaves) and keep them updated.

|          Disabled          |          Enabled          |
|:--------------------------:|:-------------------------:|
| ![](img/Heading%20Off.png) | ![](img/Heading%20On.png) |

### Inline

> Replace the shown title in the **Inline Title** (the large title rendered at the top of the note body).

|         Disabled          |         Enabled          |
|:-------------------------:|:------------------------:|
| ![](img/Inline%20Off.png) | ![](img/Inline%20On.png) |

### Window Frame Title

> Replace the shown title in the window frame (the OS / app title bar).

|          Disabled           |          Enabled           |
|:---------------------------:|:--------------------------:|
| ![](img/WindowFrameOff.png) | ![](img/WindowFrameOn.png) |

---

## Visual

### Graph

> Replace shown titles in the graph and local‑graph.

|         Disabled         |         Enabled         |
|:------------------------:|:-----------------------:|
| ![](img/Graph%20Off.png) | ![](img/Graph%20On.png) |

### Canvas

> Replace shown titles in Canvas cards.

|         Disabled          |         Enabled          |
|:-------------------------:|:------------------------:|
| ![](img/Canvas%20Off.png) | ![](img/Canvas%20On.png) |

---

## Content‑changing features

> [!WARNING]
> Unlike the features above, these two affect the metadata cache or the text of your notes. Read the notes before enabling.

### Alias

> Modify the alias in the metadata cache. Your real alias in the file is **not** affected — only Obsidian's cache, so the title becomes searchable/linkable as an alias.

This feature has two options (click **Manage**):

**Validator** — which files it processes:

| Option | What it does |
|---|---|
| **Frontmatter Auto** | If a note has no frontmatter, an entry is created **in the cache**. Convenient, but side‑effects may occur. |
| **Frontmatter Required** | Only notes that already have frontmatter are processed. Safer. |

**Strategy** — what it does with the alias:

| Option | What it does |
|---|---|
| **Ensure** | Set the title as an alias only if no alias exists yet. |
| **Adjust** | Add the title to the aliases without touching existing ones. |
| **Replace** | Replace the current alias with the title. |

If the title is the same as the filename, no alias is added and existing aliases stay as they are.

|         Disabled         |         Enabled         |
|:------------------------:|:-----------------------:|
| ![](img/Alias%20Off.png) | ![](img/Alias%20On.png) |

### Note Link

> Replace the link text of internal `[[links]]` inside your notes so they read as the target's title. **This edits your note files.**

Full guide, options and examples: **[Note Link](./Features/NoteLink.md)**.

In short, it has two options:

- **Strategy** — *Replace all links* or *Replace only links without alias* (don't override links you've already aliased).
- **Approval** — *Show approve modal* (confirm each batch of changes) or *Use auto approve* (apply automatically).
