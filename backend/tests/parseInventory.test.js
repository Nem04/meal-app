import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseInventoryText } from '../src/domain/parseInventory.js';

test('整段文本一次解析 3 条', () => {
  const { items, failed } = parseInventoryText('芹菜一斤，酱油一瓶、鸡蛋十个');
  assert.deepEqual(failed, []);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((i) => [i.name, i.quantity, i.unit]), [
    ['芹菜', 1, '斤'], ['酱油', 1, '瓶'], ['鸡蛋', 10, '个'],
  ]);
});

test('数字形式：鸡蛋10个', () => {
  const [i] = parseInventoryText('鸡蛋10个').items;
  assert.deepEqual([i.name, i.quantity, i.unit], ['鸡蛋', 10, '个']);
});

test('无空格中文和数字数量：鸡蛋三个、鸡蛋3个', () => {
  const { items, failed } = parseInventoryText('鸡蛋三个\n鸡蛋3个');
  assert.deepEqual(failed, []);
  assert.deepEqual(
    items.map((item) => [item.raw_name, item.quantity, item.unit]),
    [['鸡蛋', 3, '个'], ['鸡蛋', 3, '个']],
  );
});

test('半瓶归一化', () => {
  const [i] = parseInventoryText('酱油半瓶').items;
  assert.deepEqual([i.name, i.quantity, i.unit], ['酱油', 0.5, '瓶']);
});

test('小数不会因英文句点被拆分', () => {
  const { items, failed } = parseInventoryText('咖喱0.5勺，黄油1.25块');
  assert.deepEqual(failed, []);
  assert.deepEqual(
    items.map((item) => [item.raw_name, item.quantity, item.unit]),
    [['咖喱', 0.5, '勺'], ['黄油', 1.25, '块']],
  );
});

test('常见块状和勺取单位可以解析', () => {
  const { items, failed } = parseInventoryText('咖喱半块、盐1/2勺、牛奶０．５杯');
  assert.deepEqual(failed, []);
  assert.deepEqual(
    items.map((item) => [item.raw_name, item.quantity, item.unit]),
    [['咖喱', 0.5, '块'], ['盐', 0.5, '勺'], ['牛奶', 0.5, '杯']],
  );
});

test('复合中文数量可以解析', () => {
  const { items, failed } = parseInventoryText('鸡蛋十二个、咖喱一点五勺');
  assert.deepEqual(failed, []);
  assert.deepEqual(
    items.map((item) => [item.raw_name, item.quantity, item.unit]),
    [['鸡蛋', 12, '个'], ['咖喱', 1.5, '勺']],
  );
});

test('只有数量单位时返回缺少名称的具体原因', () => {
  const result = parseInventoryText('0.5勺');
  assert.deepEqual(result.items, []);
  assert.deepEqual(result.failed, ['0.5勺']);
  assert.deepEqual(
    result.issues.map((issue) => [issue.code, issue.text]),
    [['MISSING_NAME', '0.5勺']],
  );
});

test('允许无单位食材并默认数量为 1', () => {
  const { items, failed } = parseInventoryText(
    '蒜末、木耳、葱花、生姜、姜片、肉片',
    { allowUnitless: true },
  );
  assert.deepEqual(failed, []);
  assert.deepEqual(
    items.map((item) => [item.raw_name, item.quantity, item.unit]),
    [
      ['蒜末', 1, ''],
      ['木耳', 1, ''],
      ['葱花', 1, ''],
      ['生姜', 1, ''],
      ['姜片', 1, ''],
      ['肉片', 1, ''],
    ],
  );
});

test('无单位模式仍拒绝长句和无法判断的内容', () => {
  const { failed } = parseInventoryText(
    '请帮我看看今晚还需要买些什么菜因为我不确定',
    { allowUnitless: true },
  );
  assert.equal(failed.length, 1);
});

test('无法解析进入 failed', () => {
  const { failed } = parseInventoryText('随便乱写的碎碎念');
  assert.deepEqual(failed, ['随便乱写的碎碎念']);
});
