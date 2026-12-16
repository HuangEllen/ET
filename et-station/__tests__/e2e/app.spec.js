/**
 * E2E Tests for WS2 Electron Manager
 */

const { test, expect } = require('@playwright/test');
const { _electron: electron } = require('playwright');
const path = require('path');

let electronApp;
let window;

test.describe('WS2 Electron Manager E2E', () => {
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

  test('should launch application', async () => {
    const title = await window.title();
    expect(title).toContain('WS2');
  });

  test('should display header with app name', async () => {
    const header = await window.locator('h6:has-text("WS2 Tools Manager")');
    await expect(header).toBeVisible();
  });

  test('should display sidebar with navigation items', async () => {
    const dashboard = await window.locator('text=Dashboard');
    const filesList = await window.locator('text=Files List');
    const netFolder = await window.locator('text=Net Folder');

    await expect(dashboard).toBeVisible();
    await expect(filesList).toBeVisible();
    await expect(netFolder).toBeVisible();
  });

  test('should navigate to Files List page', async () => {
    await window.click('text=Files List');

    const heading = await window.locator('h4:has-text("Files List Generator")');
    await expect(heading).toBeVisible();
  });

  test('should navigate to Net Folder page', async () => {
    await window.click('text=Net Folder');

    const heading = await window.locator('h4:has-text("Net Folder Mapper")');
    await expect(heading).toBeVisible();
  });

  test('should navigate to Settings page', async () => {
    await window.click('text=Settings');

    const heading = await window.locator('h4:has-text("設定")');
    await expect(heading).toBeVisible();
  });

  test('should toggle theme', async () => {
    // Find theme toggle button
    const themeToggle = await window.locator('button[aria-label="toggle theme"]');
    await expect(themeToggle).toBeVisible();

    // Click to toggle
    await themeToggle.click();

    // Wait for theme change
    await window.waitForTimeout(500);

    // Theme should have changed (check body background or MUI theme)
  });

  test('should toggle sidebar', async () => {
    // Find menu toggle button
    const menuToggle = await window.locator('button[aria-label="toggle sidebar"]');
    await expect(menuToggle).toBeVisible();

    // Click to close sidebar
    await menuToggle.click();
    await window.waitForTimeout(500);

    // Click to open sidebar
    await menuToggle.click();
    await window.waitForTimeout(500);
  });

  test('should display status bar', async () => {
    const statusBar = await window.locator('text=WS2 Tools Manager v1.0.0');
    await expect(statusBar).toBeVisible();
  });

  test('should navigate back to Dashboard', async () => {
    await window.click('text=Dashboard');

    const heading = await window.locator('h4:has-text("Dashboard")');
    await expect(heading).toBeVisible();
  });
});
