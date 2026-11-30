import { canonicalName, normalizeUnit } from './canonical.js';

const CHINESE_DIGITS = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4,
  五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};
const CHINESE_UNITS = {
  十: 10, 百: 100, 千: 1000,
};
const FRACTIONS = {
  '½': 0.5, '¼': 0.25, '¾': 0.75,
};

// 常见食材数量单位。匹配时按长度倒序，避免把“千克”识别成“克”。
const UNIT_WORDS = [...new Set([
  '斤', '两', '克', '千克', '公斤', '毫克', '吨',
  '个', '只', '根', '把', '颗', '粒', '片', '朵', '瓣', '枚', '条',
  '块', '杯', '碗', '碟', '盘', '份', '滴', '撮', '听', '筒', '束', '株',
  '棵', '副', '对', '双', '打', '张', '团', '坨',
  '瓶', '袋', '盒', '包', '罐', '桶', '箱', '卷',
  '毫升', '升', '勺', '小勺', '大勺', '大匙', '小匙', '匙',
  'g', 'kg', 'ml', 'l', 'L',
])].sort((a, b) => b.length - a.length);

const QUANTITY_AT_END = new RegExp(
  String.raw`(\d+(?:\.\d+)?|\d+\s*\/\s*\d+|[½¼¾]|[零〇一二两三四五六七八九十百千]+点[零〇一二两三四五六七八九]+|[零〇一二两三四五六七八九十百千]+|半)\s*$`,
);

export function parseInventoryText(text, { allowUnitless = false } = {}) {
  if (typeof text !== 'string') return { items: [], failed: [], issues: [] };
  const chunks = splitChunks(text);

  const items = [];
  const failed = [];
  const issues = [];

  for (const chunk of chunks) {
    const parsed = parseOneDetailed(chunk, { allowUnitless });
    if (parsed.item) {
      items.push(parsed.item);
    } else {
      failed.push(chunk);
      issues.push({ text: chunk, ...parsed.issue });
    }
  }
  return { items, failed, issues };
}

// 解析单条「名称+数量+单位」。返回 null 表示失败。
export function parseOne(chunk, options = {}) {
  return parseOneDetailed(chunk, options).item;
}

function parseOneDetailed(chunk, { allowUnitless = false } = {}) {
  const normalized = normalizeChunk(chunk);
  if (!normalized) {
    return { item: null, issue: { code: 'EMPTY', message: '内容为空' } };
  }

  const unitInfo = findEndingUnit(normalized);
  if (!unitInfo) {
    if (allowUnitless && isBareIngredientName(normalized)) {
      return unitlessItem(normalized);
    }
    return {
      item: null,
      issue: {
        code: 'UNKNOWN_UNIT',
        message: '缺少可识别的数量单位，例如“块、勺、克、个”',
      },
    };
  }

  const beforeUnit = normalized.slice(0, -unitInfo.raw.length).trim();
  const quantityMatch = beforeUnit.match(QUANTITY_AT_END);
  if (!quantityMatch) {
    if (allowUnitless && isBareIngredientName(normalized)) {
      return unitlessItem(normalized);
    }
    return {
      item: null,
      issue: {
        code: 'UNKNOWN_QUANTITY',
        message: `未识别数量，请写成“咖喱${unitInfo.raw === '块' ? '半块' : '0.5' + unitInfo.raw}”这类格式`,
      },
    };
  }

  const quantityToken = quantityMatch[1].replace(/\s+/g, '');
  const quantity = parseQuantity(quantityToken);
  const name = beforeUnit.slice(0, quantityMatch.index).trim();

  if (!name) {
    return {
      item: null,
      issue: {
        code: 'MISSING_NAME',
        message: '只有数量单位，缺少食材名称，例如“咖喱0.5勺”',
      },
    };
  }

  if (!Number.isFinite(quantity) || quantity <= 0) {
    return {
      item: null,
      issue: {
        code: 'INVALID_QUANTITY',
        message: '数量必须是大于0的数字或中文数量',
      },
    };
  }

  return {
    item: {
      name: canonicalName(name),
      raw_name: name,
      quantity,
      unit: unitInfo.unit,
    },
    issue: null,
  };
}

function unitlessItem(name) {
  return {
    item: {
      name: canonicalName(name),
      raw_name: name,
      quantity: 1,
      unit: '',
      assumed_unitless: true,
    },
    issue: null,
  };
}

function isBareIngredientName(text) {
  const chars = [...text];
  if (chars.length === 0 || chars.length > 10) return false;
  if (/[0-9０-９]/.test(text)) return false;
  if (/[，。；;、,.!?！？:：]/.test(text)) return false;
  if (/\s{2,}/.test(text)) return false;
  if (/适量|少许|若干|少量|一些|请|帮我|需要|今晚|什么|哪些|怎么|随便|乱写|不知道|的|了|吗|呢|吧|啊|呀|哦/.test(text)) {
    return false;
  }
  return /[\p{Script=Han}A-Za-z]/u.test(text);
}

function splitChunks(text) {
  const normalized = normalizeText(text)
    .replace(/^\s*(?:(?:\d+[)）、])|(?:\d+\.(?=\s))|[-*•])\s*/gm, '')
    // 小数点两侧都是数字时保留，其他英文句点按分隔符处理。
    .replace(/(?<!\d)\.(?!\d)/g, '\n');
  return normalized
    .split(/[,，、;；。\n\r]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function normalizeText(value) {
  return value
    .normalize('NFKC')
    .replace(/\u00a0/g, ' ')
    .replace(/[：:]/g, ' ');
}

function normalizeChunk(value) {
  return normalizeText(value)
    .replace(/^\s*(?:(?:\d+[)）、])|(?:\d+\.(?=\s))|[-*•])\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findEndingUnit(text) {
  const raw = UNIT_WORDS.find((unit) => text.endsWith(unit));
  if (!raw) return null;
  return { raw, unit: normalizeUnit(raw) };
}

function parseQuantity(token) {
  if (FRACTIONS[token] !== undefined) return FRACTIONS[token];
  if (/^\d+\s*\/\s*\d+$/.test(token)) {
    const [numerator, denominator] = token.split('/').map(Number);
    return denominator === 0 ? Number.NaN : numerator / denominator;
  }
  if (/^\d+(?:\.\d+)?$/.test(token)) return Number(token);
  if (token === '半') return 0.5;

  if (token.includes('点')) {
    const [integerPart, decimalPart] = token.split('点');
    const integer = integerPart ? parseChineseInteger(integerPart) : 0;
    const decimalDigits = [...decimalPart].map((digit) => CHINESE_DIGITS[digit]);
    if (decimalDigits.some((digit) => digit === undefined)) return Number.NaN;
    const decimal = Number(`0.${decimalDigits.join('')}`);
    return integer + decimal;
  }

  return parseChineseInteger(token);
}

function parseChineseInteger(token) {
  if (!token) return Number.NaN;
  let total = 0;
  let section = 0;
  let number = 0;

  for (const char of token) {
    if (CHINESE_DIGITS[char] !== undefined) {
      number = CHINESE_DIGITS[char];
      continue;
    }
    const unit = CHINESE_UNITS[char];
    if (unit === undefined) return Number.NaN;
    section += (number || 1) * unit;
    number = 0;
  }

  total += section + number;
  return total;
}
