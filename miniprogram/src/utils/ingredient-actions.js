import { request } from './index.js';

export async function parseIngredientLines(text) {
  const result = await request('/inventory/parse', 'POST', {
    text,
    allowUnitless: true,
  });
  const failed = result.failed || [];
  if (failed.length) {
    const issues = result.issues || [];
    const details = issues.length
      ? issues.map((issue) => `${issue.text}：${issue.message}`)
      : failed;
    throw new Error(`这些食材无法识别：${details.join('；')}`);
  }
  return (result.items || []).map((item) => ({
    raw_name: item.raw_name || item.name,
    quantity: item.quantity,
    unit: item.unit,
  }));
}
