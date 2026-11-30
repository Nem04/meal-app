import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const storage = new Map();
let capturedRequest;
let nextResponse;

globalThis.uni = {
  getStorageSync: (key) => storage.get(key) || '',
  setStorageSync: (key, value) => storage.set(key, value),
  removeStorageSync: (key) => storage.delete(key),
  request: ({ url, method, data, header, success }) => {
    capturedRequest = { url, method, data, header };
    success({ statusCode: 200, data: { ok: true, data: nextResponse } });
  },
};

beforeEach(() => {
  storage.clear();
  storage.set('family-meal-token', 'token-test');
  capturedRequest = null;
  nextResponse = { items: [], failed: [] };
});

test('无空格中文数量和数字数量都能转成菜谱食材', async () => {
  storage.set('family-meal-token', 'token-ingredient');
  nextResponse = {
    items: [
      { name: '鸡蛋', raw_name: '鸡蛋', quantity: 3, unit: '个' },
      { name: '番茄', raw_name: '番茄', quantity: 2, unit: '个' },
    ],
    failed: [],
  };
  const { parseIngredientLines } = await import('../src/utils/ingredient-actions.js');

  const specs = await parseIngredientLines('鸡蛋三个\n番茄2个');

  assert.equal(capturedRequest.method, 'POST');
  assert.match(capturedRequest.url, /\/api\/inventory\/parse$/);
  assert.equal(capturedRequest.data.text, '鸡蛋三个\n番茄2个');
  assert.equal(capturedRequest.data.allowUnitless, true);
  assert.equal(capturedRequest.header.Authorization, 'Bearer token-ingredient');
  assert.deepEqual(specs, [
    { raw_name: '鸡蛋', quantity: 3, unit: '个' },
    { raw_name: '番茄', quantity: 2, unit: '个' },
  ]);
});

test('存在未识别食材时拒绝保存并提示具体内容', async () => {
  nextResponse = {
    items: [{ name: '鸡蛋', raw_name: '鸡蛋', quantity: 3, unit: '个' }],
    failed: ['盐若干'],
  };
  const { parseIngredientLines } = await import('../src/utils/ingredient-actions.js');

  await assert.rejects(
    () => parseIngredientLines('鸡蛋3个\n盐若干'),
    (error) => error.message.includes('盐若干'),
  );
});

test('解析服务返回原因时显示具体的格式修正提示', async () => {
  nextResponse = {
    items: [],
    failed: ['0.5勺'],
    issues: [{
      text: '0.5勺',
      code: 'MISSING_NAME',
      message: '只有数量单位，缺少食材名称，例如“咖喱0.5勺”',
    }],
  };
  const { parseIngredientLines } = await import('../src/utils/ingredient-actions.js');

  await assert.rejects(
    () => parseIngredientLines('0.5勺'),
    (error) => error.message.includes('0.5勺')
      && error.message.includes('缺少食材名称'),
  );
});

test('无单位食材按默认数量 1 返回空单位', async () => {
  nextResponse = {
    items: [
      { name: '蒜末', raw_name: '蒜末', quantity: 1, unit: '' },
      { name: '木耳', raw_name: '木耳', quantity: 1, unit: '' },
    ],
    failed: [],
    issues: [],
  };
  const { parseIngredientLines } = await import('../src/utils/ingredient-actions.js');

  const specs = await parseIngredientLines('蒜末\n木耳');

  assert.deepEqual(specs, [
    { raw_name: '蒜末', quantity: 1, unit: '' },
    { raw_name: '木耳', quantity: 1, unit: '' },
  ]);
});
