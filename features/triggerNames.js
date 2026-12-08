/**
 * Trigger Names
 *
 * Lists every trigger in the selected GTM workspace on a "Trigger Names"
 * sheet, then renames the triggers that have a value in the "New Name" column.
 *
 * How to use:
 * 1. GA4 GTM Utilities > Trigger Names > List
 * 2. Type (or paste) new names into column F, "New Name". Leave a row blank to
 *    keep its current name.
 *    Column H, "Suggested Name", has a standard name for every trigger;
 *    paste the ones you accept into F as values.
 * 3. GA4 GTM Utilities > Trigger Names > Rename
 * 4. Check column G, "Status", and the Changelog sheet.
 *
 * Renaming only changes the trigger's name. Tags point to triggers by ID, so
 * every tag that fires or is blocked by a renamed trigger stays connected.
 *
 * Depends on helpers that already exist in this project:
 * listGTMResources, getSelectedWorkspacePath, getSelectedWorkspaceName,
 * logChange, gtmRequestDelay, ui, ss.
 */

/**
 * Builds a HYPERLINK formula for the sheet. Quotes in a trigger name are
 * doubled so the name can't break the formula.
 * @param {string} url The link URL.
 * @param {string} label The text shown in the cell.
 * @return {string} The HYPERLINK formula.
 */
function triggerHyperlinkFormula(url, label) {
  const esc = value => String(value == null ? '' : value).replace(/"/g, '""');
  return '=HYPERLINK("' + esc(url) + '","' + esc(label) + '")';
}

/** Sheet layout for this feature. Columns are 1-based. */
const triggerNamesSheet = {
  sheetName: 'Trigger Names',
  headers: [
    'Trigger Name',   // A: link to the trigger in GTM
    'Trigger Type',   // B: for example LINK_CLICK, CUSTOM_EVENT
    'Trigger ID',     // C
    'Tags Using',     // D: number of tags that fire on or are blocked by it
    'Trigger Path',   // E: API path, used to find the trigger when renaming
    'New Name',       // F: filled in by you
    'Status',         // G: filled in by the Rename step
    'Suggested Name', // H: standard name from the type and usage
    'Used As',        // I: see triggerUsedAs for the values
    // J: live formula comparing H with A on each row
    'Does the Current Name match the Suggested Name - ' +
      'The Suggested Name will be the New Name'
  ],
  columns: {name: 1, path: 5, newName: 6, status: 7},
  // Apps Script stops a run after 6 minutes, and that time includes popups
  // waiting for you to click. Stop work at 3.5 minutes so the confirmation
  // and summary popups have 2.5 minutes between them.
  maxRunMilliseconds: 210000
};

/**
 * Returns the Trigger Names sheet, creating it with headers if it is missing.
 * A new sheet is placed right after "Event Tag Settings" (before
 * "Variable Usage"). If Event Tag Settings is missing, it goes at the end.
 * @return {!SpreadsheetApp.Sheet}
 */
function getTriggerNamesSheet() {
  let sheet = ss.getSheetByName(triggerNamesSheet.sheetName);
  if (sheet == null) {
    const eventTagSheet = ss.getSheetByName('Event Tag Settings');
    // getIndex() is 1-based and insertSheet() is 0-based, so passing
    // Event Tag Settings' index puts the new sheet directly after it.
    const position = eventTagSheet
      ? eventTagSheet.getIndex()
      : ss.getSheets().length;
    sheet = ss.insertSheet(triggerNamesSheet.sheetName, position);
  }
  sheet
    .getRange(1, 1, 1, triggerNamesSheet.headers.length)
    .setValues([triggerNamesSheet.headers])
    .setFontWeight('bold');
  sheet.setFrozenRows(1);
  return sheet;
}

/**
 * Counts how many tags fire on, are blocked by, or use at all, each
 * trigger ID.
 * @param {!Array<!Object>} tags All tags in the workspace.
 * @return {!Object<string, {fires: number, blocks: number, tags: number}>}
 */
function countTagsPerTrigger(tags) {
  const counts = {};
  const add = (id, field) => {
    counts[id] = counts[id] || {fires: 0, blocks: 0, tags: 0};
    counts[id][field]++;
  };
  // A tag that lists the same trigger twice still counts once.
  const unique = ids => ids.filter((id, i) => ids.indexOf(id) == i);
  (tags || []).forEach(tag => {
    const fires = tag.firingTriggerId || [];
    const blocks = tag.blockingTriggerId || [];
    unique(fires).forEach(id => add(id, 'fires'));
    unique(blocks).forEach(id => add(id, 'blocks'));
    unique(fires.concat(blocks)).forEach(id => add(id, 'tags'));
  });
  return counts;
}

/**
 * Describes how tags use a trigger, for the Used As column:
 * - Fires: only used to fire tags
 * - Blocks: only used to block tags (gets "Block" in its suggested name)
 * - Fires and Blocks: fires some tags and blocks others
 * - Unused: no tag uses it
 * @param {?{fires: number, blocks: number}} count From countTagsPerTrigger.
 * @return {string} One of the values above.
 */
function triggerUsedAs(count) {
  if (!count) return 'Unused';
  if (count.fires && count.blocks) return 'Fires and Blocks';
  if (count.fires) return 'Fires';
  if (count.blocks) return 'Blocks';
  return 'Unused';
}

/**
 * Prefix for each trigger type, from the Standards page.
 * The GTM API reports types in camelCase (windowLoaded); a container export
 * file uses UPPER_CASE (WINDOW_LOADED). Both are listed.
 */
const triggerTypePrefixes = {
  click: 'Click', CLICK: 'Click',
  linkClick: 'Link Click', LINK_CLICK: 'Link Click',
  customEvent: 'CE', CUSTOM_EVENT: 'CE',
  elementVisibility: 'VIS', ELEMENT_VISIBILITY: 'VIS',
  pageview: 'Page View', PAGEVIEW: 'Page View',
  domReady: 'DOM Ready', DOM_READY: 'DOM Ready',
  windowLoaded: 'Window Loaded', WINDOW_LOADED: 'Window Loaded',
  historyChange: 'History Change', HISTORY_CHANGE: 'History Change',
  jsError: 'JS Error', JS_ERROR: 'JS Error'
};

/**
 * Suggests a standard name for a trigger: [Type] - [Block -] [description].
 * Only the prefix, "Block" and spacing change. The description keeps its
 * exact case, because it often holds values copied from code (event names,
 * CSS selectors, application names like RSPE).
 * @param {!Object} trigger A trigger from the GTM API.
 * @param {string} usedAs A value from triggerUsedAs.
 * @return {string} The suggested name.
 */
function suggestTriggerName(trigger, usedAs) {
  const name = String(trigger.name);
  const prefix = triggerTypePrefixes[trigger.type] || trigger.type;
  // Block-only triggers get "Block". So do triggers already named as blocks.
  const isBlock = usedAs == 'Blocks' ||
    /^(block|event - blocking)\b/i.test(name);

  let rest = name
    // Remove any old prefix, whatever its case or spelling.
    // "?" after a space means the space is optional, so camelCase API types
    // like windowLoaded and linkClick are removed too.
    .replace(/^(event - blocking|block|event|custom ?event|ce|element ?visibility|vis|link ?click|link|cilck|click|load|page ?view|page|dom ?ready|window ?loaded|history ?change|js ?error)\s*([-–]\s*|$)/i, '')
    // Remove the type if it's repeated in the words, e.g. "History Change
    // replaceState" or "JS Error on Prod".
    .replace(new RegExp('^' + prefix + '\\s+(is\\s+|on\\s+)?', 'i'), '');
  if (isBlock) {
    // Remove an old "Block" so it isn't added twice.
    rest = rest.replace(/^block\b\s*[-–]?\s*/i, '');
  }
  // " - " between parts: a dash with a space on at least one side.
  // Hyphenated words like data-track stay as they are.
  rest = rest
    .replace(/\s*[-–]\s+|\s+[-–]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();

  const parts = [prefix];
  if (isBlock) parts.push('Block');
  if (rest) parts.push(rest);
  return parts.join(' - ');
}

/**
 * Menu: Trigger Names > List
 * Writes every trigger in the selected workspace to the Trigger Names sheet.
 * Clears any previous list, including New Name and Status.
 */
function writeTriggerNamesToSheet() {
  const workspacePath = getSelectedWorkspacePath();
  if (!workspacePath) return;

  const triggers = listGTMResources('triggers', workspacePath) || [];
  const tags = listGTMResources('tags', workspacePath) || [];
  const tagCounts = countTagsPerTrigger(tags);

  // Sort by type, then name, so similar triggers sit together.
  triggers.sort((a, b) =>
    a.type.localeCompare(b.type) || a.name.localeCompare(b.name));

  const rows = triggers.map((trigger, i) => {
    const count = tagCounts[trigger.triggerId];
    const usedAs = triggerUsedAs(count);
    // Tags Using counts each tag once, whether it fires or blocks.
    const tagsUsing = count ? count.tags : 0;
    return [
      triggerHyperlinkFormula(
        `https://tagmanager.google.com/#/container/${trigger.path}`,
        trigger.name),
      trigger.type,
      trigger.triggerId,
      tagsUsing,
      trigger.path,
      '',
      '',
      suggestTriggerName(trigger, usedAs),
      usedAs,
      // Match check: a live formula, so it updates to "match" after a
      // rename changes column A. Compares Suggested Name (H) with A.
      `=IF(H${i + 2}=A${i + 2},"match",FALSE)`
    ];
  });

  const sheet = getTriggerNamesSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet
      .getRange(2, 1, lastRow - 1, triggerNamesSheet.headers.length)
      .clearContent();
  }
  if (rows.length > 0) {
    sheet
      .getRange(2, 1, rows.length, triggerNamesSheet.headers.length)
      .setValues(rows);
  }
  formatListedSheet(triggerNamesSheet.sheetName);
  ui.alert(`Listed ${rows.length} triggers from "${getSelectedWorkspaceName()}".`);
}

/**
 * Menu: Trigger Names > Rename
 * Works in two passes:
 * 1. Sorts every row with a New Name, with no GTM changes: rows that need no
 *    rename are marked "Skipped" all at once, so the confirmation popup
 *    counts only real renames.
 * 2. Renames the rest, one at a time, writing Status after each so progress
 *    is saved if the run stops early.
 *
 * Rows are skipped when:
 * - New Name is blank (left alone, no Status)
 * - Status already starts with "Renamed" (from an earlier run)
 * - New Name matches the trigger's current name in GTM
 * - Another trigger already uses the New Name
 * - The trigger is no longer in the workspace
 */
function renameTriggersFromSheet() {
  const startTime = Date.now();

  // Never edit the Default Workspace; it represents what is live.
  const workspacePath = getSelectedWorkspacePath();
  if (!workspacePath) return;
  const workspaceName = getSelectedWorkspaceName();
  if (workspaceName == 'Default Workspace') {
    ui.alert('Select a workspace other than Default Workspace on the ' +
      'GTM Workspace sheet, then run List and Rename again.');
    return;
  }

  const sheet = getTriggerNamesSheet();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    ui.alert('No triggers listed. Run Trigger Names > List first.');
    return;
  }
  const cols = triggerNamesSheet.columns;
  const rows = sheet
    .getRange(2, 1, lastRow - 1, triggerNamesSheet.headers.length)
    .getValues();

  // Fetch the current triggers once. Each one carries its latest fingerprint,
  // which GTM checks so a rename can't overwrite someone else's newer edit.
  const triggers = listGTMResources('triggers', workspacePath) || [];
  const triggersByPath = {};
  const namesInUse = {};
  triggers.forEach(t => {
    triggersByPath[t.path] = t;
    namesInUse[t.name] = t.path;
  });

  // Pass 1: decide what each row needs. No GTM changes here.
  // statuses holds column G for every row, starting from what's there now.
  const statuses = rows.map(row => [row[cols.status - 1]]);
  const toRename = [];
  let skipped = 0;
  rows.forEach((row, i) => {
    const newName = String(row[cols.newName - 1]).trim();
    const status = String(row[cols.status - 1]);
    if (!newName || status.indexOf('Renamed') == 0) return;
    const path = String(row[cols.path - 1]);
    const trigger = triggersByPath[path];
    let skip = '';
    if (!trigger) {
      skip = 'Skipped: not found in this workspace. Run List again.';
    } else if (newName == trigger.name) {
      skip = 'Skipped: New Name matches current name';
    } else if (namesInUse[newName] && namesInUse[newName] != path) {
      skip = 'Skipped: another trigger already uses this name';
    }
    if (skip) {
      statuses[i] = [skip];
      skipped++;
    } else {
      toRename.push({sheetRow: i + 2, path: path, newName: newName});
      // Reserve the name so two rows can't both claim it.
      namesInUse[newName] = path;
    }
  });
  // Write every skip in one go.
  sheet.getRange(2, cols.status, statuses.length, 1).setValues(statuses);

  if (toRename.length == 0) {
    ui.alert(`Nothing to rename. ${skipped} rows skipped; see Status.`);
    return;
  }
  const answer = ui.alert(
    `Rename ${toRename.length} triggers in "${workspaceName}"?\n` +
    `(${skipped} rows skipped; see Status.)`,
    ui.ButtonSet.YES_NO);
  if (answer != ui.Button.YES) return;

  // Pass 2: rename, one trigger at a time.
  let renamed = 0;
  let stoppedEarly = false;
  for (let i = 0; i < toRename.length; i++) {
    if (Date.now() - startTime > triggerNamesSheet.maxRunMilliseconds) {
      stoppedEarly = true;
      break;
    }
    const r = toRename[i];
    const trigger = triggersByPath[r.path];
    const oldName = trigger.name;
    const url = `https://tagmanager.google.com/#/container/${trigger.path}`;
    const statusCell = sheet.getRange(r.sheetRow, cols.status);
    try {
      // Send the full trigger back with only the name changed, so type,
      // filters and settings stay exactly as they are.
      trigger.name = r.newName;
      const updated = TagManager.Accounts.Containers.Workspaces.Triggers
        .update(trigger, trigger.path, {fingerprint: trigger.fingerprint});
      Utilities.sleep(gtmRequestDelay); // stay under the GTM API rate limit

      sheet.getRange(r.sheetRow, cols.name)
        .setFormula(triggerHyperlinkFormula(url, updated.name));
      statusCell.setValue(`Renamed from: ${oldName}`);
      SpreadsheetApp.flush(); // show progress on the sheet right away
      logChange(updated.name, 'trigger', updated.triggerId,
        `Renamed from: ${oldName}`, url);
      renamed++;
    } catch (e) {
      trigger.name = oldName; // keep the local copy accurate
      statusCell.setValue(`Error: ${e.message}`);
      logChange(oldName, 'trigger', trigger.triggerId,
        `Rename error: ${e.message}`, url);
    }
  }

  const left = toRename.length - renamed;
  ui.alert(stoppedEarly
    ? `Renamed ${renamed} of ${toRename.length} triggers. Stopped early to ` +
      `stay under the Apps Script time limit. Run Rename again to continue.`
    : `Renamed ${renamed} triggers.` +
      (left ? ` ${left} failed; see Status.` : ''));
}
