# Changes in this fork

This branch starts from the template spreadsheet's Apps Script as copied in
2026 (first commit), which does not match any single commit in the upstream
repository (see upstream issue #1). The second commit adds the changes below.

## New features

- **Trigger Names tab** (`features/triggerNames.js`): lists every trigger with
  its type, ID, tag count, how it is used (Fires, Blocks, Fires and Blocks,
  Unused), a suggested standard name, and a live "match" check. Rename applies
  the names in New Name, after a confirmation, in resumable runs.
- **Variable renaming** (`features/variableNames.js`): the same for variables
  on the Variable Usage tab. Also updates every `{{old name}}` reference in
  tags, triggers and variables, since GTM references variables by name.
- **Suggested names** follow a prefix standard: trigger type first (Click,
  Link Click, CE, VIS, Page View, DOM Ready, Window Loaded, History Change,
  JS Error), with "Block" for block-only triggers; variable prefixes by type
  (dl, url, LUT, RLT, DOM, cookie, const, Event Settings, js, cjs, ss, ls, QA).
- **Summary popups** after every List (`shared/loadSummaries.js`), with
  consistent formatting: clipped text, top alignment, rows fit to contents.
- **How To tab** (`shared/howTo.js`): in-sheet instructions for every menu
  item, rebuilt from GA4 GTM Utilities > Refresh How To Tab.

## Fixes

- **Variable Usage counts**: usage is found by searching each tag, trigger and
  variable as text for `{{name}}`. The original stopped searching early,
  treated names as regex patterns, and missed Custom Event conditions, so it
  reported many used variables as unused.
- **Variable Usage Delete**: the original deleted the first ticked variable
  and then crashed. Delete now re-checks usage, skips variables still in use,
  confirms first, and refuses the Default Workspace.
- **Missing workspace message**: `messageText.missingGTMWorkspace` was never
  defined; the popup now explains what to tick.
- **Formula injection**: ported upstream commit 2f01fe4 (escaped HYPERLINK
  formulas in `shared/shared.js` and `features/dataDictionary.js`).

## Safety

- Rename and Delete never run in the Default Workspace.
- Each run stops at 3.5 minutes so it finishes cleanly under Apps Script's
  6-minute limit; rerunning continues where it stopped.
- Every change is logged on the Changelog tab.
