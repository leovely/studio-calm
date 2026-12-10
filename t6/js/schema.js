// A small JSON Schema checker for the subset the runtime needs: object, string,
// number, boolean, array, enum and required properties. Tools declare their
// inputs this way, and the runtime validates every call before it runs.

const TYPES = {
  object: (v) => v !== null && typeof v === 'object' && !Array.isArray(v),
  array: (v) => Array.isArray(v),
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  integer: (v) => Number.isInteger(v),
  boolean: (v) => typeof v === 'boolean',
};

export function validateArgs(schema, args) {
  const errors = [];
  const value = args ?? {};
  if (!schema || typeof schema !== 'object') return { ok: true, errors };
  const check = (sch, val, path) => {
    if (!sch) return;
    if (sch.enum && !sch.enum.includes(val)) {
      errors.push(`${path || 'value'} must be one of ${sch.enum.join(', ')}`);
    }
    const type = sch.type;
    if (type && TYPES[type] && !TYPES[type](val)) {
      errors.push(`${path || 'value'} must be a ${type}`);
      return;
    }
    if (type === 'object') {
      for (const key of sch.required || []) {
        if (val[key] === undefined || val[key] === null || val[key] === '') {
          errors.push(`${path ? `${path}.` : ''}${key} is required`);
        }
      }
      for (const [key, sub] of Object.entries(sch.properties || {})) {
        if (val[key] !== undefined && val[key] !== null) check(sub, val[key], path ? `${path}.${key}` : key);
      }
    }
    if (type === 'array' && sch.items) {
      val.forEach((item, i) => check(sch.items, item, `${path}[${i}]`));
    }
    if (typeof val === 'number') {
      if (sch.minimum !== undefined && val < sch.minimum) errors.push(`${path} must be ≥ ${sch.minimum}`);
      if (sch.maximum !== undefined && val > sch.maximum) errors.push(`${path} must be ≤ ${sch.maximum}`);
    }
  };
  check(schema, value, '');
  return { ok: errors.length === 0, errors };
}
