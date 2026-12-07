# Note Link Feature

![img.png](../img/NoteLinkSettings.png)

Settings opened by manage button

![img.png](../img/NoteLinkSettingsManage.png)

This feature work with
internal [links to files](https://help.obsidian.md/Linking+notes+and+files/Internal+links#Link+to+a+file)

When feature is enabled, and you are editing a file plugins will check internal links to update their aliases.

When the title of a note is set or changed, the notes that link to it are checked as well, so a link
inserted before the note had a title (e.g. `[[202210141918]]`) is updated without editing the note that holds it.

**Options**

- **Approve**:
    - **Use auto approve** - Any changes will be applied automatically
    - **Show approve modal** - Any changes will trigger modal with supposed changes, which can be declined
- **Replace**:
    - **Replace all links** - Feature will compare any link and change them
    - **Replace only without alias** - Feature will only compare links without aliases

## Example

Try to change out file with option when `Replace` is `Replace all links`

The following modal asks to approve some changes:

- Replace `[[202210141918|Go]]` with `[[202210141918|GoLang]]`
- Replace `[[202211141914]]` with `[[202211141914|PHP]]`

![img.png](../img/NoteLinkAllChanges.png)

But if `Replace` is `Replace only without alias` the modal will be different:

![img.png](../img/NoteLinkWithoutAlias.png)

Because `[[202210141918|Go]]` already has `Go` alias, this feature does not try to change it.

