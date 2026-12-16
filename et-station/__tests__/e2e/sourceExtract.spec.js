/**
 * E2E Tests for 版本原始碼擷取 (Source Extract) workflow
 *
 * Covers the full user workflow:
 *   參數維護 (add project) → 版本原始碼擷取 (fill form, validate, submit readiness)
 *
 * NOTE: These tests require a built React frontend and Electron environment.
 *       Real GitLab API calls are NOT made; tests verify UI workflow up to submission.
 *
 * Validates Requirements: 1.1–1.5
 */

const { test, expect } = require('@playwright/test');
const { _electron: electron } = require('playwright');
const path = require('path');

let electronApp;
let window;

test.describe('版本原始碼擷取 E2E Workflow', () => {
  test.beforeAll(async () => {
    // Launch Electron app
    electronApp = await electron.launch({
      args: [path.join(__dirname, '../../public/electron.js')],
      env: {
        ...process.env,
        NODE_ENV: 'test',
      },
    });

    // Wait for first window
    window = await electronApp.firstWindow();

    // Wait for app to be ready
    await window.waitForLoadState('domcontentloaded');
  });

  test.afterAll(async () => {
    if (electronApp) {
      await electronApp.close();
    }
  });

  // --- 1. Navigate to 參數維護 page and add a test project ---

  test('should navigate to 參數維護 page', async () => {
    await window.click('text=參數維護');

    const heading = await window.locator('h4:has-text("參數維護")');
    await expect(heading).toBeVisible();
  });

  test('should add a test project via CRUD UI', async () => {
    // Click "新增專案" button
    const addButton = window.locator('button:has-text("新增專案")');
    await expect(addButton).toBeVisible();
    await addButton.click();

    // Wait for dialog to appear
    const dialog = window.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();

    // Fill in project name
    const nameField = dialog.locator('input').first();
    await nameField.fill('TestProject');

    // Fill in project path
    const pathField = dialog.locator('input').nth(1);
    await pathField.fill('group/subgroup/test-project');

    // Click save (新增 button inside dialog)
    const saveButton = dialog.locator('button:has-text("新增")');
    await saveButton.click();

    // Wait for dialog to close
    await expect(dialog).not.toBeVisible();

    // Verify the project appears in the list
    const projectName = window.locator('text=TestProject');
    await expect(projectName).toBeVisible();

    const projectPath = window.locator('text=group/subgroup/test-project');
    await expect(projectPath).toBeVisible();
  });

  // --- 2. Navigate to 版本原始碼擷取 page ---

  test('should navigate to 版本原始碼擷取 page', async () => {
    await window.click('text=版本原始碼擷取');

    const heading = await window.locator('h4:has-text("版本原始碼擷取")');
    await expect(heading).toBeVisible();
  });

  // --- 3. Verify the added project appears in the checkbox list ---

  test('should display the added project in checkbox list', async () => {
    const projectCheckbox = window.locator('text=TestProject');
    await expect(projectCheckbox).toBeVisible();

    const projectPathLabel = window.locator('text=(group/subgroup/test-project)');
    await expect(projectPathLabel).toBeVisible();
  });

  // --- 4. Fill in form fields ---

  test('should fill program list (程式清單)', async () => {
    const listField = window.locator('textarea').first();
    await listField.fill('src/main/App.java\nlib/Helper.java\nREADME.md');

    await expect(listField).toHaveValue('src/main/App.java\nlib/Helper.java\nREADME.md');
  });

  test('should fill Git Ref', async () => {
    const refField = window.locator('input[placeholder*="v1.0.0"]');
    await refField.fill('v2.0.0');

    await expect(refField).toHaveValue('v2.0.0');
  });

  test('should fill GitLab credentials', async () => {
    const usernameField = window.locator('input[placeholder*="GitLab 登入帳號"]');
    await usernameField.fill('testuser');
    await expect(usernameField).toHaveValue('testuser');

    const tokenField = window.locator('input[placeholder*="glpat-..."]');
    await tokenField.fill('glpat-test-token');
    await expect(tokenField).toHaveValue('glpat-test-token');
  });

  test('should check a project in the checkbox list', async () => {
    // Find the checkbox for TestProject and click it
    const projectCheckbox = window.locator('label', { hasText: 'TestProject' }).locator('input[type="checkbox"]');
    await projectCheckbox.check();

    await expect(projectCheckbox).toBeChecked();
  });

  // --- 5. Form validation: empty list blocks execution ---

  test('should block execution when program list is empty', async () => {
    // Clear the program list
    const listField = window.locator('textarea').first();
    await listField.fill('');

    // Click execute button
    const executeButton = window.locator('button:has-text("執行擷取")');
    await executeButton.click();

    // Should NOT start running (button text should remain "執行擷取", not "擷取中...")
    await expect(executeButton).toHaveText('執行擷取');
  });

  test('should block execution when no project is selected', async () => {
    // Re-fill the program list
    const listField = window.locator('textarea').first();
    await listField.fill('src/main/App.java');

    // Uncheck project checkbox
    const projectCheckbox = window.locator('label', { hasText: 'TestProject' }).locator('input[type="checkbox"]');
    if (await projectCheckbox.isChecked()) {
      await projectCheckbox.uncheck();
    }

    // Click execute button
    const executeButton = window.locator('button:has-text("執行擷取")');
    await executeButton.click();

    // Should NOT start running
    await expect(executeButton).toHaveText('執行擷取');
  });

  // --- 6. Verify form is ready for submission with all fields filled ---

  test('should have form ready for submission when all fields are filled', async () => {
    // Fill all required fields
    const listField = window.locator('textarea').first();
    await listField.fill('src/main/App.java\nlib/Helper.java');

    const refField = window.locator('input[placeholder*="v1.0.0"]');
    await refField.fill('v2.0.0');

    const usernameField = window.locator('input[placeholder*="GitLab 登入帳號"]');
    await usernameField.fill('testuser');

    const tokenField = window.locator('input[placeholder*="glpat-..."]');
    await tokenField.fill('glpat-test-token');

    // Check a project
    const projectCheckbox = window.locator('label', { hasText: 'TestProject' }).locator('input[type="checkbox"]');
    await projectCheckbox.check();

    // Verify execute button is enabled (not disabled)
    const executeButton = window.locator('button:has-text("執行擷取")');
    await expect(executeButton).toBeEnabled();
  });

  // --- 7. Actual execution against real GitLab (skipped) ---

  test.skip('should execute extraction against real GitLab', async () => {
    // This test requires a real GitLab server and valid credentials.
    // It is skipped in automated test environments.
    // To run manually: provide GITLAB_URL, GITLAB_USERNAME, GITLAB_PASSWORD env vars
    // and remove the test.skip.

    // Select target directory would require dialog interaction
    // Execute and verify results display
  });

  test.skip('should display extraction results after successful execution', async () => {
    // This test requires a complete extraction run with a real GitLab server.
    // Verify: targetDir displayed, totalMatched chip, perProject chips, notFound list
  });

  test.skip('should display error message on extraction failure', async () => {
    // This test requires triggering a real failure (e.g., invalid credentials).
    // Verify: error Alert is displayed with descriptive message
  });
});
