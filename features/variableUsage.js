/**
 * Variable Usage
 *
 * List: shows every variable in the selected workspace and where it's used.
 * Delete: deletes the variables ticked in column I, after checking again
 * that nothing uses them.
 *
 * Renaming lives in features/variableNames.gs.
 *
 * Changes from the original template:
 * - Usage is found by searching each tag, trigger and variable as text for
 *   {{variable name}}. This catches every setting (Custom HTML, Custom
 *   JavaScript, lookup tables, event parameters, Custom Event conditions,
 *   consent settings) without listing fields one by one.
 * - Delete works: it reads the path from the right column, asks before
 *   deleting, refuses the Default Workspace, skips variables that are still
 *   used, and writes the result to Status (column J).
 * - Names in the "Using This Variable" columns are one per line, with no
 *   commas.
 */

/** Column positions on the Variable Usage tab (A = 1). */
const variableUsageColumns = {
  name: 1,      // A
  path: 2,      // B
  delete: 9,    // I: checkbox
  status: 10,   // J: shared with Rename
  lastColumn: 13
};

/**
 * Menu: Variable Usage > List (through listVariableUsageForRename)
 * Writes every variable and its usage to the Variable Usage tab.
 */
function writeVariableUsageToSheet() {
  clearRangeContent('variableUsage', sheetsMeta.variableUsage.ranges[0].name);
  const variableUsageData = getAllVariableUsage();
  writeToSheet(
    variableUsageData, 'variableUsage',
    sheetsMeta.variableUsage.ranges[0].name);
  // Row heights are set by formatListedSheet (shared/loadSummaries.gs),
  // which fits each row to its contents instead of forcing 21 pixels.
}

/**
 * Checks whether a tag, trigger or variable references a variable, by
 * searching the whole item as text for {{variable name}}.
 * @param {!Object} entity A tag, trigger or variable from the GTM API.
 * @param {string} variableName The variable name, without braces.
 * @return {boolean} True if the variable is referenced.
 */
function entityUsesVariable(entity, variableName) {
  // Escaped the way JSON escapes text, so names with quotes still match.
  const reference = '{{' + JSON.stringify(variableName).slice(1, -1) + '}}';
  return JSON.stringify(entity).indexOf(reference) != -1;
}

/** Most names to list in one cell before summarizing the rest. */
const maxNamesPerCell = 20;

/** Tag types that count as GA4 tags (event tags and Google tags). */
const ga4TagTypes = ['gaawe', 'googtag', 'gaawc'];

/**
 * Lists which items in a group use a variable.
 *
 * To keep rows readable, the names are shortened when the list is long:
 * - If a variable is used by every GA4 tag in the workspace, those tags are
 *   shown as one line, "All GA4 tags (147)", followed by any non-GA4 tags.
 * - Otherwise, after 20 names the rest are summarized as "...and 12 more".
 * The count column always shows the exact number.
 * @param {!Array<!Object>} entities Tags, triggers or variables.
 * @param {!Object} variable The variable to look for.
 * @return {{count: number, names: string}} How many, and their names.
 */
function findVariableUsage(entities, variable) {
  const all = entities || [];
  const users = all.filter(entity =>
    // A variable doesn't count as using itself.
    entity.path != variable.path && entityUsesVariable(entity, variable.name));

  let names = users.map(entity => entity.name);
  const allGa4 = all.filter(e => ga4TagTypes.indexOf(e.type) != -1);
  const usedGa4 = users.filter(e => ga4TagTypes.indexOf(e.type) != -1);
  if (allGa4.length > 1 && usedGa4.length == allGa4.length) {
    names = [`All GA4 tags (${allGa4.length})`].concat(users
      .filter(e => ga4TagTypes.indexOf(e.type) == -1)
      .map(e => e.name));
  }
  if (names.length > maxNamesPerCell) {
    const more = names.length - maxNamesPerCell;
    names = names.slice(0, maxNamesPerCell).concat([`...and ${more} more`]);
  }
  return {count: users.length, names: names.join('\n')};
}

/**
 * Builds a HYPERLINK formula. Quotes in a name are doubled so the name
 * can't break the formula.
 * @param {string} url The link URL.
 * @param {string} label The text shown in the cell.
 * @return {string} The HYPERLINK formula.
 */
function variableHyperlinkFormula(url, label) {
  const esc = value => String(value == null ? '' : value).replace(/"/g, '""');
  return '=HYPERLINK("' + esc(url) + '","' + esc(label) + '")';
}

/**
 * Gets every variable in the selected workspace with its usage.
 * @return {!Array<!Array>} One row per variable, columns A to H.
 */
function getAllVariableUsage() {
  const workspace = getSelectedWorkspacePath();
  if (!workspace) return [];
  const variables = listGTMResources('variables', workspace) || [];
  const tags = listGTMResources('tags', workspace) || [];
  const triggers = listGTMResources('triggers', workspace) || [];
  return variables.map(variable => {
    const inTags = findVariableUsage(tags, variable);
    const inTriggers = findVariableUsage(triggers, variable);
    const inVariables = findVariableUsage(variables, variable);
    return [
      variableHyperlinkFormula(
        `https://tagmanager.google.com/#/container/${variable.path}`,
        variable.name),
      variable.path,
      inTags.count,
      inTags.names,
      inTriggers.count,
      inTriggers.names,
      inVariables.count,
      inVariables.names
    ];
  });
}

/**
 * Menu: Variable Usage > Delete
 * Deletes the variables ticked in column I.
 *
 * Before deleting, it fetches the workspace again and skips any variable
 * that is still used by a tag, trigger or other variable. Deleting one of
 * those would break whatever uses it. Delete the users first, or together:
 * for example, delete "js - pagination - debug details" before the
 * pagination variables it uses, then run List and Delete again.
 */
function deleteUsageVariables() {
  const startTime = Date.now();
  // Stop at 3.5 minutes so popups have room under the 6-minute limit.
  const outOfTime = () => Date.now() - startTime > 210000;

  // Never edit the Default Workspace; it represents what is live.
  const workspacePath = getSelectedWorkspacePath();
  if (!workspacePath) return;
  const workspaceName = getSelectedWorkspaceName();
  if (workspaceName == 'Default Workspace') {
    ui.alert('Select a workspace other than Default Workspace on the ' +
      'GTM Workspace sheet, then run List and Delete again.');
    return;
  }

  const cols = variableUsageColumns;
  const sheet = ss.getSheetByName(sheetsMeta.variableUsage.sheetName);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    ui.alert('No variables listed. Run Variable Usage > List first.');
    return;
  }
  const rows = sheet.getRange(2, 1, lastRow - 1, cols.lastColumn).getValues();
  const ticked = rows
    .map((row, i) => ({
      sheetRow: i + 2,
      name: String(row[cols.name - 1]),
      path: String(row[cols.path - 1]),
      tick: row[cols.delete - 1] === true
    }))
    .filter(r => r.tick && r.path);

  if (ticked.length == 0) {
    ui.alert('No variables ticked in the Delete column.');
    return;
  }

  // Check again, from GTM, that nothing uses them.
  const store = {
    variables: listGTMResources('variables', workspacePath) || [],
    tags: listGTMResources('tags', workspacePath) || [],
    triggers: listGTMResources('triggers', workspacePath) || []
  };
  const toDelete = [];
  let skipped = 0;
  ticked.forEach(r => {
    const statusCell = sheet.getRange(r.sheetRow, cols.status);
    const variable = store.variables.find(v => v.path == r.path);
    if (!variable) {
      statusCell.setValue('Skipped: not found in this workspace. Run List again.');
      skipped++;
      return;
    }
    const usedBy = ['tags', 'triggers', 'variables'].reduce((total, kind) =>
      total + findVariableUsage(store[kind], variable).count, 0);
    if (usedBy > 0) {
      statusCell.setValue(`Skipped: still used in ${usedBy} places`);
      skipped++;
      return;
    }
    toDelete.push({row: r, variable: variable});
  });

  if (toDelete.length == 0) {
    ui.alert(`Nothing to delete. ${skipped} skipped; see Status.`);
    return;
  }
  const answer = ui.alert(
    `Delete ${toDelete.length} variables from "${workspaceName}"? ` +
    `This can't be undone from here.\n(${skipped} skipped; see Status.)`,
    ui.ButtonSet.YES_NO);
  if (answer != ui.Button.YES) return;

  let deleted = 0;
  let failed = 0;
  let stoppedEarly = false;
  for (let i = 0; i < toDelete.length; i++) {
    if (outOfTime()) { stoppedEarly = true; break; }
    const r = toDelete[i].row;
    const variable = toDelete[i].variable;
    const url = `https://tagmanager.google.com/#/container/${variable.path}`;
    const statusCell = sheet.getRange(r.sheetRow, cols.status);
    try {
      TagManager.Accounts.Containers.Workspaces.Variables.remove(variable.path);
      Utilities.sleep(gtmRequestDelay); // stay under the GTM API rate limit
      statusCell.setValue('Deleted');
      sheet.getRange(r.sheetRow, cols.delete).setValue(false);
      logChange(variable.name, 'variable', variable.variableId, 'Deleted', url);
      deleted++;
    } catch (e) {
      statusCell.setValue(`Error: ${e.message}`);
      logChange(variable.name, 'variable', variable.variableId,
        `Delete error: ${e.message}`, url);
      failed++;
    }
    SpreadsheetApp.flush(); // show progress on the sheet right away
  }

  ui.alert(stoppedEarly
    ? `Deleted ${deleted} of ${toDelete.length} variables. Stopped early to ` +
      `stay under the Apps Script time limit. Run Delete again to continue.`
    : `Deleted ${deleted} variables.` + (failed ? ` ${failed} failed; see Status.` : ''));
}
