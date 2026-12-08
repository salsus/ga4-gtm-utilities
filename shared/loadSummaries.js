/**
 * Load summaries
 *
 * Shows a popup after each "List" menu item finishes, saying how many rows
 * were loaded and from which workspace. For example:
 *   Listed 142 GA4 event tags from "SH - RSPS dazzlers".
 *
 * Each function below runs the template's original function unchanged, then
 * counts the filled rows on the sheet it wrote to. Point the menu items in
 * shared/menu.gs at these functions instead of the originals.
 */

/**
 * Settings for each load: the original function, the sheet and column it
 * fills, what to call the rows, and whether to name the workspace.
 * Columns are 1-based (A = 1).
 */
const loadSummarySettings = {
  accounts: {
    run: () => writeGtmAccountsToSheet(),
    sheet: 'GTM Workspace', column: 1, label: 'GTM accounts',
    showWorkspace: false
  },
  containers: {
    run: () => writeSelectedGtmContainersToSheet(),
    sheet: 'GTM Workspace', column: 4, label: 'GTM containers',
    showWorkspace: false
  },
  workspaces: {
    run: () => writeSelectedGtmWorkspacesToSheet(),
    sheet: 'GTM Workspace', column: 7, label: 'GTM workspaces',
    showWorkspace: false
  },
  paramsAndUserProps: {
    run: () => writeExistingParamsAndUserPropsToSheet(),
    sheet: 'Modify Parameter or User Property Settings', column: 1,
    label: 'parameter and user property rows', showWorkspace: true
  },
  ga4TagsForParams: {
    run: () => writeGA4TagsToParamsAndUserPropertiesSheet(),
    sheet: 'Modify Parameter or User Property Settings', column: 1,
    label: 'rows', showWorkspace: true
  },
  eventTags: {
    run: () => writeGA4EventTagstoSheet(),
    sheet: 'Event Tag Settings', column: 3, label: 'GA4 event tags',
    showWorkspace: true
  },
  variableUsage: {
    run: () => writeVariableUsageToSheet(),
    sheet: 'Variable Usage', column: 1, label: 'variables',
    showWorkspace: true
  },
  validationVariables: {
    run: () => writeGTMVariablesToValidationSheet(),
    sheet: 'Validation Settings', column: 1,
    label: 'variables for the dropdown lists', showWorkspace: true
  }
};

/**
 * Counts filled cells in one column, starting at row 2 (below the header).
 * Unticked checkboxes and blank cells are not counted.
 * @param {string} sheetName The sheet to count.
 * @param {number} column The column to count (A = 1).
 * @return {number} Number of filled cells.
 */
function countFilledRows(sheetName, column) {
  const sheet = ss.getSheetByName(sheetName);
  if (sheet == null || sheet.getLastRow() < 2) return 0;
  return sheet
    .getRange(2, column, sheet.getLastRow() - 1, 1)
    .getValues()
    .filter(row => String(row[0]).trim() != '')
    .length;
}

/**
 * Formats a listed tab so it's easy to scan:
 * - Text is clipped at the cell edge instead of wrapping.
 * - Text sits at the top of each cell.
 * - Rows are resized to fit. Long single lines are clipped, but cells with
 *   one name per line (like "Tags Using This Variable") show every line.
 * @param {string} sheetName The tab to format.
 */
function formatListedSheet(sheetName) {
  const sheet = ss.getSheetByName(sheetName);
  if (sheet == null) return;
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < 1 || lastColumn < 1) return;
  sheet.getRange(1, 1, lastRow, lastColumn)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
    .setVerticalAlignment('top');
  if (lastRow > 1) {
    sheet.autoResizeRows(2, lastRow - 1);
  }
}

/**
 * Runs one load and shows its summary. If the load fails, shows the error
 * instead of a count, so a failed load never looks like it worked.
 * @param {string} key A key in loadSummarySettings.
 */
function runLoadWithSummary(key) {
  const settings = loadSummarySettings[key];
  try {
    settings.run();
  } catch (e) {
    ui.alert(`Could not list ${settings.label}: ${e.message}`);
    return;
  }
  formatListedSheet(settings.sheet);
  const count = countFilledRows(settings.sheet, settings.column);
  const from = settings.showWorkspace
    ? ` from "${getSelectedWorkspaceName()}"`
    : '';
  ui.alert(`Listed ${count} ${settings.label}${from}.`);
}

/* Menu functions: one per List item. */
function listAccountsWithSummary() { runLoadWithSummary('accounts'); }
function listContainersWithSummary() { runLoadWithSummary('containers'); }
function listWorkspacesWithSummary() { runLoadWithSummary('workspaces'); }
function listParamsAndUserPropsWithSummary() {
  runLoadWithSummary('paramsAndUserProps');
}
function listGA4TagsForParamsWithSummary() {
  runLoadWithSummary('ga4TagsForParams');
}
function listEventTagsWithSummary() { runLoadWithSummary('eventTags'); }
function listVariableUsageWithSummary() {
  runLoadWithSummary('variableUsage');
}
function listValidationVariablesWithSummary() {
  runLoadWithSummary('validationVariables');
}
