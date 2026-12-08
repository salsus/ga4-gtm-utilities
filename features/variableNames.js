/**
 * Variable Names
 *
 * Adds renaming to the Variable Usage tab, the same way Trigger Names works.
 *
 * How to use:
 * 1. GA4 GTM Utilities > Variable Usage > List
 * 2. Type (or paste as values) new names into column K, "New Name".
 *    Leave a row blank to keep its current name. Column M, "Suggested
 *    Name", has a standard name for every variable to start from; New
 *    Name does not read from it.
 * 3. GA4 GTM Utilities > Variable Usage > Rename
 * 4. Check column J, "Status", and the Changelog sheet.
 *
 * Why this does more than the trigger rename:
 * Tags point to triggers by ID, but tags, triggers and other variables point
 * to variables by NAME, written as {{variable name}}. So after renaming a
 * variable, this script also finds every {{old name}} in the workspace and
 * changes it to {{new name}}. Without that step, those references would break.
 *
 * If a run stops early (Apps Script time limit), run Rename again. Rows with
 * a Status of "Partial" pick up where they left off. Column L, "Previous
 * Name", keeps the old name so the reference update can finish.
 *
 * Depends on helpers that already exist in this project:
 * listGTMResources, getSelectedWorkspacePath, getSelectedWorkspaceName,
 * runLoadWithSummary, logChange, gtmRequestDelay, ui, ss.
 */

/** Variable Usage tab layout for renaming. Columns are 1-based (A = 1). */
const variableRename = {
  sheetName: 'Variable Usage',
  // Header changes. D, F and H are renamed so it's clear these columns list
  // what USES the variable in column A. J to M are added: Status sits next
  // to Delete because both Delete and Rename write to it.
  headers: {
    4: 'Tags Using This Variable',      // D
    6: 'Triggers Using This Variable',  // F
    8: 'Variables Using This Variable', // H
    10: 'Status',                       // J: filled in by Rename and Delete
    11: 'New Name',                     // K: filled in by you
    12: 'Previous Name',                // L: filled in by Rename
    13: 'Suggested Name',               // M: standard name from the type
    // N: formula comparing M with A on each row
    14: 'Does the Current Name match the Suggested Name - ' +
        'The Suggested Name will be the New Name'
  },
  columns: {
    name: 1, path: 2, status: 10, newName: 11, previousName: 12,
    suggestedName: 13, matchCheck: 14
  },
  // Rename reads columns A to M.
  lastColumn: 13,
  // Apps Script stops a run after 6 minutes, and that time includes popups
  // waiting for you to click. Stop work at 3.5 minutes so the confirmation
  // and summary popups have 2.5 minutes between them.
  maxRunMilliseconds: 210000
};

/**
 * Returns the Variable Usage sheet with the rename headers in place.
 * Also removes any checkboxes from columns J to N. The template's checkbox
 * formatting can spill into new columns, but these hold text.
 * @return {!SpreadsheetApp.Sheet}
 */
function getVariableUsageSheetForRename() {
  const sheet = ss.getSheetByName(variableRename.sheetName);
  Object.keys(variableRename.headers).forEach(col => {
    sheet.getRange(1, Number(col))
      .setValue(variableRename.headers[col])
      .setFontWeight('bold');
  });
  const cols = variableRename.columns;
  if (sheet.getMaxRows() > 1) {
    sheet
      .getRange(2, cols.status, sheet.getMaxRows() - 1,
        cols.matchCheck - cols.status + 1)
      .clearDataValidations();
  }
  // Left-align columns J to N, header included.
  sheet.getRange(1, cols.status, sheet.getMaxRows(), cols.matchCheck - cols.status + 1).setHorizontalAlignment('left');

  return sheet;
}

/**
 * Prefix for each variable type, from the Standards page. Custom JavaScript
 * ('jsm') is worked out from the name and code; see suggestVariableName.
 * Types not listed here (built-ins, auto-event and others) get no suggestion.
 */
const variableTypePrefixes = {
  v: 'dl',              // Data Layer Variable
  u: 'url',             // URL
  smm: 'LUT',           // Lookup Table
  remm: 'RLT',          // RegEx Table
  d: 'DOM',             // DOM Element
  k: 'cookie',          // 1st Party Cookie
  c: 'const',           // Constant
  gtes: 'Event Settings', // Google Tag: Event Settings
  j: 'js'               // JavaScript Variable
};

/**
 * Suggests a standard name for a variable: [prefix] - [description].
 * Only the prefix and spacing change; the description keeps its exact case.
 *
 * Custom JavaScript prefixes:
 * - cjs or QA (or Debug) already on the name: kept (QA for Debug)
 * - code reads click data: js, even if it also uses storage
 * - code uses only sessionStorage: ss
 * - code uses only localStorage: ls
 * - anything else: js
 * @param {!Object} variable A variable from the GTM API.
 * @return {string} The suggested name, or the current name if the type has
 *     no standard prefix.
 */
function suggestVariableName(variable) {
  const name = String(variable.name);
  let prefix = variableTypePrefixes[variable.type];

  if (variable.type == 'jsm') {
    const codeParam = (variable.parameter || [])
      .find(p => p.key == 'javascript');
    const code = codeParam ? String(codeParam.value) : '';
    const usesClick = /\{\{Click |gtm\.element|gtm\.click/.test(code);
    const usesSession = code.indexOf('sessionStorage') != -1;
    const usesLocal = code.indexOf('localStorage') != -1;
    if (/^cjs\b/i.test(name)) prefix = 'cjs';
    else if (/^(qa|debug)\b/i.test(name)) prefix = 'QA';
    else if (usesClick) prefix = 'js';
    else if (usesSession && !usesLocal) prefix = 'ss';
    else if (usesLocal && !usesSession) prefix = 'ls';
    else prefix = 'js';
  }
  if (!prefix) return name;

  let rest = name
    // Remove any old prefix, whatever its case or spelling.
    .replace(/^(cjs|js ss|js ls|js|jsm|dlv|dl|url|lut|rlt|dom|cookie|const|event settings|settings|qa|debug|ss|ls)(\s*[-–]\s*|\s+|$)/i, '');
  if (prefix == 'ss' || prefix == 'ls' || prefix == 'QA') {
    // Remove a storage label left over, e.g. "js - ls - ..." or "QA - ss - ...",
    // but keep it for QA, where it says what is being checked.
    if (prefix != 'QA') rest = rest.replace(/^(ss|ls)\s*[-–]\s*/i, '');
  }
  rest = rest
    .replace(/\s*[-–]\s+|\s+[-–]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
  return rest ? prefix + ' - ' + rest : prefix;
}

/**
 * Menu: Variable Usage > List
 * Clears Status, New Name, Previous Name, Suggested Name and the match
 * check first. The list
 * can come back in a different order, and a leftover New Name could
 * otherwise end up next to the wrong variable. Then runs the template's
 * list with a summary popup, and fills Suggested Name.
 */
function listVariableUsageForRename() {
  const sheet = getVariableUsageSheetForRename();
  const cols = variableRename.columns;
  let lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet
      .getRange(2, cols.status, lastRow - 1, cols.matchCheck - cols.status + 1)
      .clearContent();
  }
  runLoadWithSummary('variableUsage');

  // Fill Suggested Name, matching rows by Variable Path (column B).
  lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const workspacePath = getSelectedWorkspacePath();
  if (!workspacePath) return;
  const variables = listGTMResources('variables', workspacePath) || [];
  const byPath = {};
  variables.forEach(v => { byPath[v.path] = v; });
  const paths = sheet.getRange(2, cols.path, lastRow - 1, 1).getValues();
  const suggestions = paths.map(row => {
    const variable = byPath[String(row[0])];
    return [variable ? suggestVariableName(variable) : ''];
  });
  sheet.getRange(2, cols.suggestedName, suggestions.length, 1)
    .setValues(suggestions);

  // Match check: a live formula per row, so it updates to "match" after a
  // rename changes column A. Compares Suggested Name (M) with the current
  // name (A).
  const matchFormulas = suggestions.map((row, i) =>
    [`=IF(M${i + 2}=A${i + 2},"match",FALSE)`]);
  sheet.getRange(2, cols.matchCheck, matchFormulas.length, 1)
    .setFormulas(matchFormulas);
  formatListedSheet(variableRename.sheetName);
}

/**
 * Swaps every {{old name}} for {{new name}} inside a GTM tag, trigger or
 * variable. Works on the whole object as text, so it catches references in
 * any setting: parameters, Custom HTML, Custom JavaScript, lookup tables and
 * trigger conditions.
 * @param {!Object} entity A tag, trigger or variable from the GTM API.
 * @param {string} oldName The variable's previous name.
 * @param {string} newName The variable's new name.
 * @return {?Object} The changed copy, or null if it had no reference.
 */
function replaceVariableReference(entity, oldName, newName) {
  // Names are escaped the way JSON escapes them, so a name containing a
  // quote or backslash still matches.
  const escape = s => JSON.stringify(s).slice(1, -1);
  const oldRef = '{{' + escape(oldName) + '}}';
  const newRef = '{{' + escape(newName) + '}}';
  const text = JSON.stringify(entity);
  if (text.indexOf(oldRef) == -1) return null;
  return JSON.parse(text.split(oldRef).join(newRef));
}

/**
 * Menu: Variable Usage > Rename
 * Works in two passes:
 * 1. Sorts every row with a New Name, with no GTM changes: rows that need no
 *    rename are marked "Skipped" all at once, so the confirmation popup
 *    counts only real renames.
 * 2. Renames the rest, one at a time. For each, renames the variable, then
 *    updates every {{old name}} reference. Status is written as it goes, so
 *    progress is saved if the run stops early.
 *
 * Rows are skipped when:
 * - New Name is blank (left alone, no Status)
 * - Status already starts with "Renamed" (finished on an earlier run)
 * - New Name matches the variable's current name in GTM (and it isn't a
 *   "Partial" row still finishing its references)
 * - Another variable already uses the New Name
 * - The variable is no longer in the workspace
 */
function renameVariablesFromSheet() {
  const startTime = Date.now();
  const outOfTime = () =>
    Date.now() - startTime > variableRename.maxRunMilliseconds;

  // Never edit the Default Workspace; it represents what is live.
  const workspacePath = getSelectedWorkspacePath();
  if (!workspacePath) return;
  const workspaceName = getSelectedWorkspaceName();
  if (workspaceName == 'Default Workspace') {
    ui.alert('Select a workspace other than Default Workspace on the ' +
      'GTM Workspace sheet, then run List and Rename again.');
    return;
  }

  const sheet = getVariableUsageSheetForRename();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    ui.alert('No variables listed. Run Variable Usage > List first.');
    return;
  }
  const cols = variableRename.columns;
  const rows = sheet
    .getRange(2, 1, lastRow - 1, variableRename.lastColumn)
    .getValues();

  // Fetch everything once. Each item carries its latest fingerprint, which
  // GTM checks so an update can't overwrite someone else's newer edit.
  const api = TagManager.Accounts.Containers.Workspaces;
  const store = {
    variables: listGTMResources('variables', workspacePath) || [],
    tags: listGTMResources('tags', workspacePath) || [],
    triggers: listGTMResources('triggers', workspacePath) || []
  };
  const apiFor = {
    variables: api.Variables, tags: api.Tags, triggers: api.Triggers
  };
  const namesInUse = {};
  store.variables.forEach(v => { namesInUse[v.name] = v.path; });

  // Pass 1: decide what each row needs. No GTM changes here.
  // statuses holds column J (Status) for every row, starting from what's there now.
  const statuses = rows.map(row => [row[cols.status - 1]]);
  const toRename = [];
  let skipped = 0;
  rows.forEach((row, i) => {
    const newName = String(row[cols.newName - 1]).trim();
    const status = String(row[cols.status - 1]);
    if (!newName || status.indexOf('Renamed') == 0) return;
    const path = String(row[cols.path - 1]);
    const previousName = String(row[cols.previousName - 1]);
    const variable = store.variables.find(v => v.path == path);
    let skip = '';
    if (!variable) {
      skip = 'Skipped: not found in this workspace. Run List again.';
    } else if (newName == variable.name && !previousName) {
      skip = 'Skipped: New Name matches current name';
    } else if (namesInUse[newName] && namesInUse[newName] != path) {
      skip = 'Skipped: another variable already uses this name';
    }
    if (skip) {
      statuses[i] = [skip];
      skipped++;
    } else {
      toRename.push({
        sheetRow: i + 2, path: path, newName: newName,
        previousName: previousName
      });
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
    `Rename ${toRename.length} variables in "${workspaceName}" and update ` +
    `every reference to them?\n(${skipped} rows skipped; see Status.)`,
    ui.ButtonSet.YES_NO);
  if (answer != ui.Button.YES) return;

  // Pass 2: rename, one variable at a time.
  let renamed = 0;
  let failed = 0;
  let stoppedEarly = false;

  for (let i = 0; i < toRename.length && !stoppedEarly; i++) {
    const r = toRename[i];
    const statusCell = sheet.getRange(r.sheetRow, cols.status);
    const index = store.variables.findIndex(v => v.path == r.path);
    const variable = store.variables[index];
    // On a rerun of a "Partial" row, the variable is already renamed;
    // the old name comes from Previous Name.
    const oldName = r.previousName || variable.name;
    const url = `https://tagmanager.google.com/#/container/${variable.path}`;

    try {
      // Step 1: rename the variable itself, if not done yet.
      if (variable.name != r.newName) {
        if (outOfTime()) { stoppedEarly = true; break; }
        variable.name = r.newName;
        const updated = api.Variables.update(
          variable, variable.path, {fingerprint: variable.fingerprint});
        Utilities.sleep(gtmRequestDelay); // stay under the GTM API rate limit
        store.variables[index] = updated; // keep the newest fingerprint

        sheet.getRange(r.sheetRow, cols.name).setValue(updated.name);
        sheet.getRange(r.sheetRow, cols.previousName).setValue(oldName);
        statusCell.setValue('Partial: renamed, updating references...');
        SpreadsheetApp.flush(); // save progress on the sheet right away
        logChange(updated.name, 'variable', updated.variableId,
          `Renamed from: ${oldName}`, url);
      }

      // Step 2: change {{old name}} to {{new name}} everywhere.
      let referencesUpdated = 0;
      let partial = false;
      ['tags', 'triggers', 'variables'].forEach(kind => {
        if (partial) return;
        store[kind].forEach((entity, entityIndex) => {
          if (partial) return;
          const changed = replaceVariableReference(entity, oldName, r.newName);
          if (!changed) return;
          if (outOfTime()) { partial = true; return; }
          const saved = apiFor[kind].update(
            changed, changed.path, {fingerprint: entity.fingerprint});
          Utilities.sleep(gtmRequestDelay);
          store[kind][entityIndex] = saved; // keep the newest fingerprint
          referencesUpdated++;
        });
      });

      if (partial) {
        statusCell.setValue(`Partial: renamed, ${referencesUpdated} ` +
          `references updated so far. Run Rename again to finish.`);
        stoppedEarly = true;
      } else {
        statusCell.setValue(`Renamed from: ${oldName} ` +
          `(${referencesUpdated} references updated)`);
        renamed++;
      }
      SpreadsheetApp.flush();
    } catch (e) {
      statusCell.setValue(`Error: ${e.message}`);
      logChange(oldName, 'variable', variable.variableId,
        `Rename error: ${e.message}`, url);
      failed++;
    }
  }

  ui.alert(stoppedEarly
    ? `Renamed ${renamed} of ${toRename.length} variables. Stopped early to ` +
      `stay under the Apps Script time limit. Run Rename again to continue.`
    : `Renamed ${renamed} variables.` +
      (failed ? ` ${failed} failed; see Status.` : ''));
}
