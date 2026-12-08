/**
 * How To tab
 *
 * Builds a "How To" tab at the front of the spreadsheet that explains each
 * menu item, which columns to edit, and what to expect afterward. Run it from
 * GA4 GTM Utilities > Refresh How To Tab, or pick writeHowToTab in the Apps
 * Script function dropdown and click Run.
 *
 * The text lives here, not on the tab, so rerunning this function always
 * restores it. To change the instructions, edit howToContent below and run
 * it again.
 */

/** Link to the original template's code and documentation. */
const howToRepoUrl = 'https://github.com/google-marketing-solutions/ga4-gtm-utilities';

/**
 * Tab content. Each row is [Area, Menu item, What it does, Columns you edit,
 * What to expect]. A row with only the first value is a section heading.
 */
const howToContent = [
  ['Start here'],
  ['GTM Workspace Selection', 'List GTM Accounts, then List GTM Containers, then List GTM Workspaces',
    'Lists your accounts, then the containers in the ticked accounts, then the workspaces in the ticked containers.',
    'GTM Workspace tab: tick Select Account, then Select Container, then exactly one Select Workspace.',
    'A popup says how many were listed. Every other menu item works on the one ticked workspace. Rename and Delete refuse to run in Default Workspace, so create a workspace in GTM first.'],

  ['Parameters and User Properties'],
  ['Parameters and User Properties', 'List Existing Parameters and User Properties',
    'Lists every parameter and user property on every GA4 event tag, one per row.',
    'None.',
    'A popup says how many rows were listed.'],
  ['Parameters and User Properties', 'List Existing GA4 Tags',
    'Lists each GA4 event tag as a row, as a starting point for adding parameters.',
    'None.',
    'A popup says how many rows were listed.'],
  ['Parameters and User Properties', 'Modify Parameters and User Properties',
    'Creates or deletes parameters and user properties based on the Action column. To change one, delete it and create the new version.',
    'Modify Parameter or User Property Settings tab: columns B to E for new rows, and Action ("Create" or "Delete").',
    'Changes are logged on the Changelog tab.'],

  ['Event Tags'],
  ['Event Tags', 'List GA4 Event Tags',
    'Lists every GA4 event tag and its settings.',
    'None.',
    'A popup says how many tags were listed.'],
  ['Event Tags', 'Modify GA4 Event Tags',
    'Creates, updates or deletes GA4 event tags based on the ticked boxes.',
    'Event Tag Settings tab: edit settings, then tick Create, Update or Delete.',
    'Changes are logged on the Changelog tab.'],

  ['Trigger Names'],
  ['Trigger Names', 'List',
    'Lists every trigger with its type, ID, how many tags use it, how it is used (Used As) and a suggested standard name. Clears New Name and Status.',
    'None.',
    'A popup says how many triggers were listed. Column J shows "match" when the current name already follows the standard, and FALSE when it does not.'],
  ['Trigger Names', 'Rename',
    'Renames every trigger with a New Name. Sorts out skips first, asks you to confirm, then renames about 40 per run (Apps Script stops any run at 6 minutes). Tags stay connected because they point to triggers by ID.',
    'Column F (New Name). Paste the Suggested Names (column H) you accept as values only (Ctrl+Shift+V). Leave F blank to keep a name.',
    'Status (G) shows "Renamed from: ..." or "Skipped: ...". Column J changes from FALSE to "match" as rows finish. If the popup says it stopped early, run Rename again; finished rows are skipped. Each rename is logged on the Changelog tab.'],

  ['Variable Usage'],
  ['Variable Usage', 'List',
    'Lists every variable and the tags, triggers and other variables that use it, plus a suggested standard name. Clears columns J to N.',
    'None.',
    'A popup says how many variables were listed. Column N shows "match" or FALSE, the same as on Trigger Names.'],
  ['Variable Usage', 'Rename',
    'Renames every variable with a New Name, then changes every {{old name}} reference in tags, triggers and variables to the new name. Variables are referenced by name, so this second step keeps them connected.',
    'Column K (New Name). Paste the Suggested Names (column M) you accept as values only. Leave K blank to keep a name.',
    'Status (J) shows "Renamed from: ... (N references updated)". "Partial" means the run stopped mid-way: run Rename again to finish. Previous Name (L) is filled in for you. Column N changes from FALSE to "match".'],
  ['Variable Usage', 'Delete',
    'Deletes ticked variables, after checking again with GTM that nothing uses them.',
    'Column I (Delete): tick the variables to delete.',
    'Status (J) shows "Deleted" or "Skipped: still used in N places". A variable used only by another variable you are deleting is skipped until that one is gone: run List and Delete again.'],

  ['Optional'],
  ['(Optional) GTM Variables', 'Add GTM Variable Dropdown List Items',
    'Fills the Validation Settings tab with every variable name, for the dropdowns on the Parameters and Event Tag tabs.',
    'None.',
    'Run it again after renaming variables, or the dropdowns will still offer the old names.'],

  ['Column reference: Trigger Names'],
  ['Trigger Names', 'A Trigger Name', 'Current name, linked to the trigger in GTM.', 'No', ''],
  ['Trigger Names', 'B to E', 'Type, ID, number of tags using it, and its API path.', 'No', ''],
  ['Trigger Names', 'F New Name', 'The name Rename will apply.', 'Yes', 'Blank means keep the current name.'],
  ['Trigger Names', 'G Status', 'Result of the last Rename for that row.', 'No', ''],
  ['Trigger Names', 'H Suggested Name', 'Standard name: [Type] - [Block -] description.', 'No', 'Copy into F to use it.'],
  ['Trigger Names', 'I Used As', 'Fires, Blocks, Fires and Blocks, or Unused.', 'No', 'Blocks means it only blocks tags, so its suggested name includes "Block".'],
  ['Trigger Names', 'J Match check', '"match" when A equals H, otherwise FALSE.', 'No', 'Live formula: updates as soon as a rename changes A.'],

  ['Column reference: Variable Usage'],
  ['Variable Usage', 'A Variable Name', 'Current name, linked to the variable in GTM.', 'No', ''],
  ['Variable Usage', 'B to H', 'Path, and the tags, triggers and variables using this variable.', 'No', 'One name per line.'],
  ['Variable Usage', 'I Delete', 'Tick to delete.', 'Yes', 'Only used by Delete.'],
  ['Variable Usage', 'J Status', 'Result of the last Rename or Delete for that row.', 'No', ''],
  ['Variable Usage', 'K New Name', 'The name Rename will apply.', 'Yes', 'Blank means keep the current name.'],
  ['Variable Usage', 'L Previous Name', 'Old name, saved by Rename.', 'No', 'Lets a stopped run finish updating references.'],
  ['Variable Usage', 'M Suggested Name', 'Standard name from the variable type (see the Standards page).', 'No', 'Copy into K to use it.'],
  ['Variable Usage', 'N Match check', '"match" when A equals M, otherwise FALSE.', 'No', 'Live formula: updates as soon as a rename changes A.'],

  ['Good to know'],
  ['All tabs', 'Every List', 'Clips long text, aligns to the top, and fits row heights to their contents.', '', ''],
  ['All tabs', 'Do not delete template tabs', 'The template cannot rebuild its own tabs (Variable Usage, Event Tag Settings and others). Trigger Names is the exception: List recreates it.', '', ''],
  ['All tabs', 'Speed', 'GTM allows about one change every 4 seconds, so large renames take several runs. Each run picks up where the last stopped.', '', '']
];

/**
 * Menu: GA4 GTM Utilities > Refresh How To Tab
 * Creates or rebuilds the How To tab as the first tab.
 */
function writeHowToTab() {
  const tabName = 'How To';
  let sheet = ss.getSheetByName(tabName);
  if (sheet == null) {
    sheet = ss.insertSheet(tabName, 0);
  }
  sheet.clear();

  // Title and introduction.
  sheet.getRange(1, 1).setValue('GA4 GTM Utilities: How To')
    .setFontSize(14).setFontWeight('bold');
  sheet.getRange(2, 1, 1, 5).merge().setValue(
    'This copy adds trigger and variable renaming, suggested standard ' +
    'names, summary popups, safer Delete and formatting fixes to Google\'s ' +
    'original template. The original code and its documentation are on ' +
    'GitHub (link below). The changes in this copy are not in that ' +
    'repository.');
  sheet.getRange(3, 1).setFormula(
    '=HYPERLINK("' + howToRepoUrl + '","Original template on GitHub")');

  // Column headings.
  const headerRow = 5;
  sheet.getRange(headerRow, 1, 1, 5).setValues([[
    'Area', 'Menu item or column', 'What it does', 'Columns you edit',
    'What to expect'
  ]]).setFontWeight('bold').setBackground('#f0efec');

  // Body. Section headings span the row and are bold.
  const rows = howToContent.map(row =>
    row.length == 1 ? [row[0], '', '', '', ''] : row);
  const body = sheet.getRange(headerRow + 1, 1, rows.length, 5);
  body.setValues(rows);
  rows.forEach((row, i) => {
    if (howToContent[i].length == 1) {
      sheet.getRange(headerRow + 1 + i, 1, 1, 5)
        .merge()
        .setFontWeight('bold')
        .setBackground('#e7f1fb');
    }
  });

  // Readable layout: wrap text here (unlike the list tabs), top aligned.
  sheet.getRange(1, 1, headerRow + rows.length, 5)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP)
    .setVerticalAlignment('top');
  sheet.setColumnWidth(1, 170);
  sheet.setColumnWidth(2, 220);
  sheet.setColumnWidth(3, 360);
  sheet.setColumnWidth(4, 300);
  sheet.setColumnWidth(5, 360);
  sheet.setFrozenRows(headerRow);
  sheet.autoResizeRows(1, headerRow + rows.length);
  // Auto-fit skips merged cells, so give the introduction room by hand.
  sheet.setRowHeight(2, 60);
  ss.setActiveSheet(sheet);
}
