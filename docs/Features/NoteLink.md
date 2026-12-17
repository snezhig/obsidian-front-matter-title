# Note Link Feature

![img.png](../img/NoteLinkSettings.png)

Settings opened by manage button

![img.png](../img/NoteLinkSettingsManage.png)

Note Link checks [internal links to files](https://help.obsidian.md/Linking+notes+and+files/Internal+links#Link+to+a+file)
in notes created or modified while the feature is enabled. This includes changes from other plugins and external editors.
Opening a vault and indexing existing notes leaves their links untouched.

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

