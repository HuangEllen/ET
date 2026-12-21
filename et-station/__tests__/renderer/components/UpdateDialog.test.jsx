/**
 * Tests for UpdateDialog component and release notes parser
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import {
  UpdateAvailableDialog,
  parseReleaseNotes,
} from '../../../src/components/Update/UpdateDialog';

describe('parseReleaseNotes', () => {
  test('parses GitHub HTML release notes without keeping HTML tags', () => {
    const html = `
      <h2>更新內容</h2>
      <h3>系統匣常駐與快速操作</h3>
      <ul>
        <li>新增「關閉視窗時隱藏至系統匣」功能（可在 <strong>設定 → 一般設定</strong> 調整，預設開啟）</li>
        <li>支援雙擊系統匣圖示重新開啟主視窗</li>
      </ul>
      <h3>下載自動分類器強化</h3>
      <ul>
        <li>支援啟動時自動開啟下載自動分類器</li>
      </ul>
    `;

    expect(parseReleaseNotes(html)).toEqual([
      { type: 'heading', text: '系統匣常駐與快速操作' },
      {
        type: 'item',
        text: '新增「關閉視窗時隱藏至系統匣」功能（可在 設定 → 一般設定 調整，預設開啟）',
      },
      { type: 'item', text: '支援雙擊系統匣圖示重新開啟主視窗' },
      { type: 'heading', text: '下載自動分類器強化' },
      { type: 'item', text: '支援啟動時自動開啟下載自動分類器' },
    ]);
  });

  test('parses electron-updater array format release notes', () => {
    const notes = [
      { version: '1.2.2', note: '<h3>新功能</h3><ul><li>項目 A</li></ul>' },
      { version: '1.2.1', note: '<p>修復問題 B</p>' },
    ];

    expect(parseReleaseNotes(notes)).toEqual([
      { type: 'heading', text: '新功能' },
      { type: 'item', text: '項目 A' },
      { type: 'item', text: '修復問題 B' },
    ]);
  });

  test('parses plain text and markdown release notes', () => {
    const md = '## 更新內容\n### 修正\n- 修正 **自動更新** 問題\n* 支援 `v1.2.2`';

    expect(parseReleaseNotes(md)).toEqual([
      { type: 'heading', text: '修正' },
      { type: 'item', text: '修正 自動更新 問題' },
      { type: 'item', text: '支援 v1.2.2' },
    ]);
  });

  test('returns empty array for empty or null input', () => {
    expect(parseReleaseNotes(null)).toEqual([]);
    expect(parseReleaseNotes('')).toEqual([]);
  });
});

describe('UpdateAvailableDialog', () => {
  test('renders HTML release notes as clean text without raw tags', () => {
    render(
      <UpdateAvailableDialog
        open={true}
        onClose={jest.fn()}
        onDownload={jest.fn()}
        source="github"
        updateInfo={{
          version: '1.2.2',
          releaseDate: '2026-12-17T03:07:45.162Z',
          releaseNotes:
            '<h2>更新內容</h2><h3>系統匣常駐</h3><ul><li>支援 <strong>系統匣</strong> 圖示</li></ul>',
        }}
      />
    );

    expect(screen.getByText('ET Station v1.2.2')).toBeInTheDocument();
    expect(screen.getByText('系統匣常駐')).toBeInTheDocument();
    expect(screen.getByText('支援 系統匣 圖示')).toBeInTheDocument();
    expect(screen.queryByText(/<h2>|<h3>|<ul>|<li>|<strong>/)).not.toBeInTheDocument();
  });
});
