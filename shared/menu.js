/**
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Builds the menu.
 */
function onOpen() {
  const workspaceSubMenu = ui
  .createMenu('GTM Workspace Selection')
  .addItem('List GTM Accounts', 'listAccountsWithSummary')
  .addItem('List GTM Containers', 'listContainersWithSummary')
  .addItem('List GTM Workspaces', 'listWorkspacesWithSummary');

  const modifyParamsAndUserProperties = ui
  .createMenu('Parameters and User Properties')
  .addItem('List Existing Parameters and User Properties', 'listParamsAndUserPropsWithSummary')
  .addItem('List Existing GA4 Tags', 'listGA4TagsForParamsWithSummary')
  .addItem('Modify Parameters and User Properties', 'modifyParametersAndUserProperties');

  const eventTags = ui
  .createMenu('Event Tags')
  .addItem('List GA4 Event Tags', 'listEventTagsWithSummary')
  .addItem('Modify GA4 Event Tags', 'modifyGA4EventTags');

  // Trigger Names: List and Rename have their own popups,
  // so they call writeTriggerNamesToSheet and renameTriggersFromSheet directly.
  const triggerNames = ui
  .createMenu('Trigger Names')
  .addItem('List', 'writeTriggerNamesToSheet')
  .addItem('Rename', 'renameTriggersFromSheet');

  // Variable Usage: List clears columns J to N first.
  const variableUsage = ui
  .createMenu('Variable Usage')
  .addItem('List', 'listVariableUsageForRename')
  .addItem('Rename', 'renameVariablesFromSheet')
  .addItem('Delete', 'deleteUsageVariables');

  const listVariables = ui
  .createMenu('(Optional) GTM Variables')
  .addItem('Add GTM Variable Dropdown List Items', 'listValidationVariablesWithSummary');

  ui
  .createMenu('GA4 GTM Utilities')
  .addSubMenu(workspaceSubMenu)
  .addSubMenu(modifyParamsAndUserProperties)
  .addSubMenu(eventTags)
  .addSubMenu(triggerNames)
  .addSubMenu(variableUsage)
  .addSeparator()
  .addSubMenu(listVariables)
  .addSeparator()
  .addItem('Refresh How To Tab', 'writeHowToTab')
  .addToUi();
}
