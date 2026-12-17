import {
  Column,
  Param,
  SQL,
  getTableColumns,
  getTableName,
  is,
  type Table,
} from 'drizzle-orm';

type Row = Record<string, unknown>;
type JoinedRow = Map<string, Row | null>;

interface ColumnMeta {
  jsKey: string;
  sqlName: string;
  isSerial: boolean;
  hasDefault: boolean;
  defaultVal: unknown;
  isDate: boolean;
  isUnique: boolean;
}

interface TableMeta {
  tableName: string;
  columns: ColumnMeta[];
  bySqlName: Map<string, ColumnMeta>;
  byJsKey: Map<string, ColumnMeta>;
}

const tableMetaCache = new WeakMap<object, TableMeta>();

function getMeta(table: Table): TableMeta {
  const cached = tableMetaCache.get(table);
  if (cached) return cached;

  const tableName = getTableName(table);
  const rawCols = getTableColumns(table);
  const columns: ColumnMeta[] = [];
  const bySqlName = new Map<string, ColumnMeta>();
  const byJsKey = new Map<string, ColumnMeta>();

  for (const [jsKey, rawCol] of Object.entries(rawCols)) {
    const col = rawCol as unknown as {
      name: string;
      columnType?: string;
      hasDefault?: boolean;
      default?: unknown;
      defaultFn?: unknown;
      dataType?: string;
      isUnique?: boolean;
      primary?: boolean;
    };
    const meta: ColumnMeta = {
      jsKey,
      sqlName: col.name,
      isSerial: col.columnType === 'PgSerial',
      hasDefault: Boolean(col.hasDefault || col.default !== undefined || col.defaultFn),
      defaultVal: col.default,
      isDate: col.dataType === 'date',
      isUnique: Boolean(col.isUnique || col.primary),
    };
    columns.push(meta);
    bySqlName.set(meta.sqlName, meta);
    byJsKey.set(meta.jsKey, meta);
  }

  const result: TableMeta = { tableName, columns, bySqlName, byJsKey };
  tableMetaCache.set(table, result);
  return result;
}

function cloneValue<T>(val: T): T {
  if (val instanceof Date) return new Date(val.getTime()) as unknown as T;
  if (Array.isArray(val)) return val.map((item) => cloneValue(item)) as unknown as T;
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = cloneValue(v);
    }
    return out as T;
  }
  return val;
}

function cloneRow(row: Row): Row {
  return cloneValue(row);
}

function getColumnRef(chunk: unknown): { tableName: string; jsKey: string; sqlName: string } | null {
  if (!is(chunk, Column)) return null;
  const col = chunk as unknown as { name: string; table: Table };
  const meta = getMeta(col.table);
  const colMeta = meta.bySqlName.get(col.name);
  return {
    tableName: meta.tableName,
    jsKey: colMeta?.jsKey ?? col.name,
    sqlName: col.name,
  };
}

function readColValue(joined: JoinedRow, chunk: unknown): unknown {
  const ref = getColumnRef(chunk);
  if (!ref) return undefined;
  const tableRow = joined.get(ref.tableName);
  if (!tableRow) return null;
  return tableRow[ref.jsKey] ?? null;
}

function extractRawText(sqlObj: SQL): string {
  let out = '';
  for (const chunk of sqlObj.queryChunks) {
    if (chunk instanceof SQL) {
      out += extractRawText(chunk);
    } else if (is(chunk, Column)) {
      const ref = getColumnRef(chunk);
      out += ref ? `${ref.tableName}.${ref.sqlName}` : '?';
    } else if (chunk instanceof Param) {
      out += JSON.stringify(chunk.value);
    } else if (chunk && typeof chunk === 'object' && 'value' in chunk && Array.isArray((chunk as { value: unknown }).value)) {
      out += (chunk as { value: string[] }).value.join('');
    } else if (typeof chunk === 'string') {
      out += JSON.stringify(chunk);
    } else if (Array.isArray(chunk)) {
      out += JSON.stringify(chunk);
    }
  }
  return out;
}

function toComparable(val: unknown): number | string | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'number') return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'string') {
    if (/^\d{4}-\d{2}-\d{2}(T|\s|$)/.test(val)) {
      const parsed = Date.parse(val);
      if (Number.isFinite(parsed)) return parsed;
    }
    return val;
  }
  return String(val);
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  const va = toComparable(a);
  const vb = toComparable(b);
  if (va === null) return -1;
  if (vb === null) return 1;
  if (typeof va === 'number' && typeof vb === 'number') {
    return va - vb;
  }
  return String(va).localeCompare(String(vb));
}

function likeToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regexStr = '^' + escaped.replace(/%/g, '.*').replace(/_/g, '.') + '$';
  return new RegExp(regexStr, 'i');
}

function unwrapVal(chunk: unknown, joined: JoinedRow): unknown {
  if (is(chunk, Column)) return readColValue(joined, chunk);
  if (chunk instanceof Param) return chunk.value;
  if (chunk instanceof SQL) return evalScalarSql(chunk, joined);
  if (Array.isArray(chunk)) return chunk.map((item) => unwrapVal(item, joined));
  return chunk;
}

function evalScalarSql(sqlObj: SQL, joined: JoinedRow): unknown {
  const chunks = sqlObj.queryChunks;
  // Detect binary arithmetic: col + delta, col - delta, col1 * col2
  if (chunks.length >= 3) {
    const colRefs = chunks.filter((c) => is(c, Column));
    const text = chunks
      .map((c) =>
        c && typeof c === 'object' && 'value' in c && Array.isArray((c as { value: unknown }).value)
          ? (c as { value: string[] }).value.join('')
          : '',
      )
      .join('')
      .trim();

    if (text.includes('date_trunc')) {
      const dateCol = colRefs[0];
      const val = dateCol ? readColValue(joined, dateCol) : null;
      if (val instanceof Date) {
        return new Date(Date.UTC(val.getUTCFullYear(), val.getUTCMonth(), val.getUTCDate()))
          .toISOString()
          .slice(0, 10);
      }
      if (typeof val === 'string') return val.slice(0, 10);
      return '';
    }

    if (colRefs.length === 1 && (text === '+' || text === '-')) {
      const base = Number(readColValue(joined, colRefs[0]) ?? 0);
      const paramChunk = chunks.find((c) => c instanceof Param || typeof c === 'number');
      const delta = Number(paramChunk instanceof Param ? paramChunk.value : paramChunk ?? 0);
      return text === '+' ? base + delta : base - delta;
    }

    if (colRefs.length === 2 && text === '*') {
      const a = Number(readColValue(joined, colRefs[0]) ?? 0);
      const b = Number(readColValue(joined, colRefs[1]) ?? 0);
      return a * b;
    }
  }

  return evalCondition(sqlObj, joined);
}

function evalCondition(cond: unknown, joined: JoinedRow): boolean {
  if (!cond) return true;
  if (!(cond instanceof SQL)) return Boolean(cond);

  const chunks = cond.queryChunks;

  // Check if this SQL node combines sub-SQL conditions with 'and' or 'or'
  const hasLogicalJoiner = chunks.some(
    (c) =>
      c &&
      typeof c === 'object' &&
      'value' in c &&
      Array.isArray((c as { value: unknown }).value) &&
      ['and', 'or'].includes((c as { value: string[] }).value.join('').trim().toLowerCase()),
  );
  if (hasLogicalJoiner) {
    const hasOr = chunks.some(
      (c) =>
        c &&
        typeof c === 'object' &&
        'value' in c &&
        Array.isArray((c as { value: unknown }).value) &&
        (c as { value: string[] }).value.join('').trim().toLowerCase() === 'or',
    );
    const subSqls = chunks.filter((c) => c instanceof SQL);
    if (subSqls.length > 0) {
      return hasOr
        ? subSqls.some((s) => evalCondition(s, joined))
        : subSqls.every((s) => evalCondition(s, joined));
    }
  }

  // Single nested SQL wrapper e.g. `((a and b))`
  const onlyNestedSql = chunks.filter((c) => c instanceof SQL);
  if (
    onlyNestedSql.length === 1 &&
    chunks.every(
      (c) =>
        c instanceof SQL ||
        (c &&
          typeof c === 'object' &&
          'value' in c &&
          Array.isArray((c as { value: unknown }).value) &&
          ['(', ')', ''].includes((c as { value: string[] }).value.join('').trim())),
    )
  ) {
    return evalCondition(onlyNestedSql[0], joined);
  }

  // Check for `col + delta >= 0`
  const rawJoinedText = chunks
    .map((c) =>
      c && typeof c === 'object' && 'value' in c && Array.isArray((c as { value: unknown }).value)
        ? (c as { value: string[] }).value.join('')
        : '',
    )
    .join('')
    .trim();

  if (rawJoinedText.includes('+') && rawJoinedText.includes('>= 0')) {
    const colChunk = chunks.find((c) => is(c, Column));
    const paramChunk = chunks.find((c) => c instanceof Param || typeof c === 'number');
    const base = Number(readColValue(joined, colChunk) ?? 0);
    const delta = Number(paramChunk instanceof Param ? paramChunk.value : paramChunk ?? 0);
    return base + delta >= 0;
  }

  // Standard binary / unary operators from Drizzle
  const nonEmptyChunks = chunks.filter(
    (c) =>
      !(
        c &&
        typeof c === 'object' &&
        'value' in c &&
        Array.isArray((c as { value: unknown }).value) &&
        (c as { value: string[] }).value.join('') === ''
      ),
  );

  if (nonEmptyChunks.length === 2) {
    const opStr =
      nonEmptyChunks[1] &&
      typeof nonEmptyChunks[1] === 'object' &&
      'value' in nonEmptyChunks[1] &&
      Array.isArray((nonEmptyChunks[1] as { value: unknown }).value)
        ? (nonEmptyChunks[1] as { value: string[] }).value.join('').trim().toLowerCase()
        : '';
    const leftVal = unwrapVal(nonEmptyChunks[0], joined);
    if (opStr === 'is null') return leftVal === null || leftVal === undefined;
    if (opStr === 'is not null') return leftVal !== null && leftVal !== undefined;
  }

  if (nonEmptyChunks.length === 3) {
    const leftVal = unwrapVal(nonEmptyChunks[0], joined);
    const opStr =
      nonEmptyChunks[1] &&
      typeof nonEmptyChunks[1] === 'object' &&
      'value' in nonEmptyChunks[1] &&
      Array.isArray((nonEmptyChunks[1] as { value: unknown }).value)
        ? (nonEmptyChunks[1] as { value: string[] }).value.join('').trim().toLowerCase()
        : '';
    const rightVal = unwrapVal(nonEmptyChunks[2], joined);

    switch (opStr) {
      case '=':
        if (leftVal instanceof Date && rightVal instanceof Date) {
          return leftVal.getTime() === rightVal.getTime();
        }
        return leftVal === rightVal;
      case '<>':
      case '!=':
        return leftVal !== rightVal;
      case '<':
        return leftVal !== null && rightVal !== null && compareValues(leftVal, rightVal) < 0;
      case '<=':
        return leftVal !== null && rightVal !== null && compareValues(leftVal, rightVal) <= 0;
      case '>':
        return leftVal !== null && rightVal !== null && compareValues(leftVal, rightVal) > 0;
      case '>=':
        return leftVal !== null && rightVal !== null && compareValues(leftVal, rightVal) >= 0;
      case 'ilike':
      case 'like': {
        if (leftVal === null || leftVal === undefined) return false;
        const regex = likeToRegex(String(rightVal ?? ''));
        return regex.test(String(leftVal));
      }
      case 'in': {
        const list = Array.isArray(rightVal) ? rightVal : [];
        return list.includes(leftVal);
      }
      case 'not in': {
        const list = Array.isArray(rightVal) ? rightVal : [];
        return !list.includes(leftVal);
      }
    }
  }

  // Fallback for `isTrue` / truthy boolean check
  return true;
}

function evalAggregate(expr: unknown, groupRows: JoinedRow[]): unknown {
  if (is(expr, Column)) {
    return groupRows[0] ? readColValue(groupRows[0], expr) : null;
  }
  if (!(expr instanceof SQL)) {
    return expr;
  }

  const raw = extractRawText(expr).toLowerCase();

  // Handle `filter (where ...)` inside aggregate
  let targetRows = groupRows;
  if (raw.includes('filter (where') || raw.includes('filter(where')) {
    const colRefs: Array<{ chunk: unknown; ref: NonNullable<ReturnType<typeof getColumnRef>> }> = [];
    const collectCols = (s: SQL) => {
      for (const c of s.queryChunks) {
        if (s !== expr && c instanceof SQL) collectCols(c);
        else if (c instanceof SQL) collectCols(c);
        else if (is(c, Column)) {
          const ref = getColumnRef(c);
          if (ref) colRefs.push({ chunk: c, ref });
        }
      }
    };
    collectCols(expr);

    // Filter rows by inspecting the specific filter conditions used in dashboardService
    targetRows = groupRows.filter((jr) => {
      if (raw.includes('is_active = true') && !jr.get('products')?.['isActive']) {
        return false;
      }
      if (raw.includes('stock_quantity <=') && raw.includes('low_stock_threshold')) {
        const p = jr.get('products');
        if (!p || Number(p['stockQuantity'] ?? 0) > Number(p['lowStockThreshold'] ?? 0)) {
          return false;
        }
      }
      if (raw.includes('stock_quantity = 0')) {
        const p = jr.get('products');
        if (!p || Number(p['stockQuantity'] ?? 0) !== 0) {
          return false;
        }
      }
      return true;
    });
  }

  if (raw.includes('to_char(') && raw.includes('date_trunc')) {
    const firstRow = targetRows[0];
    if (!firstRow) return '';
    const findDateCol = (s: SQL): unknown => {
      for (const c of s.queryChunks) {
        if (is(c, Column)) return c;
        if (c instanceof SQL) {
          const found = findDateCol(c);
          if (found) return found;
        }
      }
      return null;
    };
    const dateCol = findDateCol(expr);
    const val = dateCol ? readColValue(firstRow, dateCol) : null;
    if (val instanceof Date) {
      return new Date(Date.UTC(val.getUTCFullYear(), val.getUTCMonth(), val.getUTCDate()))
        .toISOString()
        .slice(0, 10);
    }
    return typeof val === 'string' ? val.slice(0, 10) : '';
  }

  if (raw.includes('count(')) {
    // Find column inside count(...) if any
    const findInnerCol = (s: SQL): unknown => {
      for (const c of s.queryChunks) {
        if (is(c, Column)) return c;
        if (c instanceof SQL) {
          const found = findInnerCol(c);
          if (found) return found;
        }
      }
      return null;
    };
    const col = findInnerCol(expr);
    if (!col || raw.includes('count(*)')) {
      return targetRows.length;
    }
    return targetRows.filter((jr) => {
      const v = readColValue(jr, col);
      return v !== null && v !== undefined;
    }).length;
  }

  if (raw.includes('sum(')) {
    // Check if summing `colA * colB`
    const cols: unknown[] = [];
    const collectCols = (s: SQL) => {
      for (const c of s.queryChunks) {
        if (is(c, Column)) cols.push(c);
        else if (c instanceof SQL) collectCols(c);
      }
    };
    collectCols(expr);

    if (cols.length >= 2 && raw.includes('*')) {
      return targetRows.reduce((acc, jr) => {
        const a = Number(readColValue(jr, cols[0]) ?? 0);
        const b = Number(readColValue(jr, cols[1]) ?? 0);
        return acc + a * b;
      }, 0);
    }

    if (cols.length >= 1) {
      return targetRows.reduce((acc, jr) => acc + Number(readColValue(jr, cols[0]) ?? 0), 0);
    }
    return 0;
  }

  return targetRows[0] ? evalScalarSql(expr, targetRows[0]) : null;
}

function isAggregateExpression(expr: unknown): boolean {
  if (!(expr instanceof SQL)) return false;
  const raw = extractRawText(expr).toLowerCase();
  return raw.includes('count(') || raw.includes('sum(') || raw.includes('avg(');
}

function projectJoinedRow(
  projection: Record<string, unknown> | undefined,
  baseTable: Table,
  groupRows: JoinedRow[],
): Row {
  if (!projection) {
    const baseName = getTableName(baseTable);
    const row = groupRows[0]?.get(baseName);
    return row ? cloneRow(row) : {};
  }

  const out: Row = {};
  for (const [alias, expr] of Object.entries(projection)) {
    if (is(expr, Column)) {
      out[alias] = cloneValue(groupRows[0] ? readColValue(groupRows[0], expr) : null);
    } else if (expr instanceof SQL) {
      out[alias] = cloneValue(evalAggregate(expr, groupRows));
    } else if (expr instanceof SQL.Aliased) {
      out[alias] = cloneValue(evalAggregate(expr.sql, groupRows));
    } else if (expr && typeof expr === 'object' && 'queryChunks' in expr) {
      out[alias] = cloneValue(evalAggregate(expr as SQL, groupRows));
    } else {
      out[alias] = cloneValue(expr);
    }
  }
  return out;
}

function applyOrderBy(rows: Array<{ projected: Row; groupRows: JoinedRow[] }>, orderByArgs: unknown[]) {
  if (orderByArgs.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const arg of orderByArgs) {
      let dir = 1;
      let target: unknown = arg;
      if (arg instanceof SQL) {
        const chunks = arg.queryChunks;
        const last = chunks[chunks.length - 1];
        const lastStr =
          last && typeof last === 'object' && 'value' in last && Array.isArray((last as { value: unknown }).value)
            ? (last as { value: string[] }).value.join('').trim().toLowerCase()
            : '';
        if (lastStr === 'desc') {
          dir = -1;
          target = chunks.find((c) => is(c, Column) || c instanceof SQL) ?? arg;
        } else if (lastStr === 'asc') {
          dir = 1;
          target = chunks.find((c) => is(c, Column) || c instanceof SQL) ?? arg;
        }
      }

      const valA = is(target, Column)
        ? a.groupRows[0]
          ? readColValue(a.groupRows[0], target)
          : null
        : evalAggregate(target, a.groupRows);
      const valB = is(target, Column)
        ? b.groupRows[0]
          ? readColValue(b.groupRows[0], target)
          : null
        : evalAggregate(target, b.groupRows);

      const cmp = compareValues(valA, valB);
      if (cmp !== 0) return cmp * dir;
    }
    return 0;
  });
}

function getConflictKeysForTable(tableName: string, target?: unknown): string[] {
  if (target) {
    if (Array.isArray(target)) {
      return target.map((c) => getColumnRef(c)?.jsKey).filter((k): k is string => Boolean(k));
    }
    const single = getColumnRef(target);
    if (single) return [single.jsKey];
  }
  switch (tableName) {
    case 'store_settings':
      return ['storeKey'];
    case 'business_configurations':
      return ['storeId'];
    case 'available_modules':
      return ['moduleKey'];
    case 'store_enabled_modules':
      return ['storeId', 'moduleKey'];
    case 'client_module_configs':
      return ['installationId', 'moduleKey'];
    case 'client_brandings':
      return ['installationId'];
    case 'warranty_policies':
    case 'tech_catalog_specs':
    case 'spare_part_specs':
    case 'furniture_specs':
    case 'jewellery_specs':
    case 'menu_items_config':
      return ['productId'];
    case 'users':
    case 'developer_accounts':
      return ['email'];
    default:
      return ['id'];
  }
}

export function createMockDrizzleDb() {
  let tables = new Map<string, Row[]>();
  let sequences = new Map<string, number>();

  function getRows(tableName: string): Row[] {
    let list = tables.get(tableName);
    if (!list) {
      list = [];
      tables.set(tableName, list);
    }
    return list;
  }

  function nextId(tableName: string): number {
    const next = (sequences.get(tableName) ?? 0) + 1;
    sequences.set(tableName, next);
    return next;
  }

  function materializeInsertRow(table: Table, input: Row): Row {
    const meta = getMeta(table);
    const out: Row = {};
    const now = new Date();

    for (const col of meta.columns) {
      if (col.isSerial) {
        if (input[col.jsKey] !== undefined && input[col.jsKey] !== null) {
          const val = Number(input[col.jsKey]);
          out[col.jsKey] = val;
          sequences.set(meta.tableName, Math.max(sequences.get(meta.tableName) ?? 0, val));
        } else {
          out[col.jsKey] = nextId(meta.tableName);
        }
        continue;
      }

      if (input[col.jsKey] !== undefined) {
        out[col.jsKey] = cloneValue(input[col.jsKey]);
      } else if (col.defaultVal !== undefined) {
        out[col.jsKey] = cloneValue(col.defaultVal);
      } else if (col.hasDefault && col.isDate) {
        out[col.jsKey] = new Date(now.getTime());
      } else if (col.hasDefault) {
        out[col.jsKey] = null;
      } else {
        out[col.jsKey] = null;
      }
    }

    return out;
  }

  function buildClient() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const client: any = {
      select(projection?: Record<string, unknown>) {
        let baseTable: Table | null = null;
        const joins: Array<{ type: 'left' | 'inner'; table: Table; on: unknown }> = [];
        let whereExpr: unknown = undefined;
        let groupByArgs: unknown[] = [];
        let orderByArgs: unknown[] = [];
        let limitVal: number | undefined = undefined;
        let offsetVal: number = 0;

        const execute = async (): Promise<Row[]> => {
          if (!baseTable) return [];
          const baseName = getTableName(baseTable);
          let candidates: JoinedRow[] = getRows(baseName).map((row) => {
            const jr: JoinedRow = new Map();
            jr.set(baseName, row);
            return jr;
          });

          for (const j of joins) {
            const joinName = getTableName(j.table);
            const joinRows = getRows(joinName);
            const nextCandidates: JoinedRow[] = [];
            for (const cand of candidates) {
              let matchedAny = false;
              for (const jr of joinRows) {
                const combined: JoinedRow = new Map(cand);
                combined.set(joinName, jr);
                if (evalCondition(j.on, combined)) {
                  nextCandidates.push(combined);
                  matchedAny = true;
                }
              }
              if (!matchedAny && j.type === 'left') {
                const combined: JoinedRow = new Map(cand);
                combined.set(joinName, null);
                nextCandidates.push(combined);
              }
            }
            candidates = nextCandidates;
          }

          if (whereExpr) {
            candidates = candidates.filter((jr) => evalCondition(whereExpr, jr));
          }

          const hasAgg =
            groupByArgs.length > 0 ||
            (projection
              ? Object.values(projection).some((v) => isAggregateExpression(v))
              : false);

          let grouped: Array<{ projected: Row; groupRows: JoinedRow[] }>;
          if (hasAgg) {
            if (groupByArgs.length === 0) {
              grouped = [
                {
                  projected: projectJoinedRow(projection, baseTable, candidates),
                  groupRows: candidates,
                },
              ];
            } else {
              const buckets = new Map<string, JoinedRow[]>();
              for (const cand of candidates) {
                const keyParts = groupByArgs.map((g) => {
                  if (is(g, Column)) return readColValue(cand, g);
                  if (g instanceof SQL) return evalScalarSql(g, cand);
                  return g;
                });
                const key = JSON.stringify(keyParts);
                let bucket = buckets.get(key);
                if (!bucket) {
                  bucket = [];
                  buckets.set(key, bucket);
                }
                bucket.push(cand);
              }
              grouped = Array.from(buckets.values()).map((bucket) => ({
                projected: projectJoinedRow(projection, baseTable!, bucket),
                groupRows: bucket,
              }));
            }
          } else {
            grouped = candidates.map((cand) => ({
              projected: projectJoinedRow(projection, baseTable!, [cand]),
              groupRows: [cand],
            }));
          }

          grouped = applyOrderBy(grouped, orderByArgs);
          let rows = grouped.map((g) => g.projected);
          if (offsetVal > 0) rows = rows.slice(offsetVal);
          if (limitVal !== undefined) rows = rows.slice(0, limitVal);
          return rows;
        };

        const builder = {
          from(table: Table) {
            baseTable = table;
            return builder;
          },
          leftJoin(table: Table, on: unknown) {
            joins.push({ type: 'left', table, on });
            return builder;
          },
          innerJoin(table: Table, on: unknown) {
            joins.push({ type: 'inner', table, on });
            return builder;
          },
          where(cond: unknown) {
            whereExpr = cond;
            return builder;
          },
          groupBy(...args: unknown[]) {
            groupByArgs = args;
            return builder;
          },
          orderBy(...args: unknown[]) {
            orderByArgs = args;
            return builder;
          },
          limit(n: number) {
            limitVal = n;
            return builder;
          },
          offset(n: number) {
            offsetVal = n;
            return builder;
          },
          then<TResult1 = Row[], TResult2 = never>(
            onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
            onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
          ) {
            return execute().then(onfulfilled, onrejected);
          },
        };
        return builder;
      },

      insert(table: Table) {
        const tableName = getTableName(table);
        let valuesList: Row[] = [];
        let conflictMode: 'none' | 'nothing' | 'update' = 'none';
        let conflictTarget: unknown = undefined;
        let conflictSet: Row = {};
        let returningProj: Record<string, unknown> | undefined | null = null;

        const execute = async (): Promise<Row[]> => {
          const tableRows = getRows(tableName);
          const affected: Row[] = [];

          for (const rawInput of valuesList) {
            const materialized = materializeInsertRow(table, rawInput);
            if (conflictMode !== 'none') {
              const conflictKeys = getConflictKeysForTable(tableName, conflictTarget);
              const existing = tableRows.find((r) =>
                conflictKeys.every((k) => r[k] === materialized[k]),
              );
              if (existing) {
                if (conflictMode === 'update') {
                  for (const [k, v] of Object.entries(conflictSet)) {
                    existing[k] = cloneValue(v);
                  }
                  affected.push(cloneRow(existing));
                }
                continue;
              }
            }
            tableRows.push(materialized);
            affected.push(cloneRow(materialized));
          }

          if (returningProj === null) return [];
          if (returningProj === undefined) return affected;
          return affected.map((r) => {
            const jr: JoinedRow = new Map([[tableName, r]]);
            return projectJoinedRow(returningProj!, table, [jr]);
          });
        };

        const builder = {
          values(input: Row | Row[]) {
            valuesList = Array.isArray(input) ? input : [input];
            return builder;
          },
          onConflictDoNothing(opts?: { target?: unknown }) {
            conflictMode = 'nothing';
            conflictTarget = opts?.target;
            return builder;
          },
          onConflictDoUpdate(opts: { target: unknown; set: Row }) {
            conflictMode = 'update';
            conflictTarget = opts.target;
            conflictSet = opts.set;
            return builder;
          },
          returning(proj?: Record<string, unknown>) {
            returningProj = proj;
            return builder;
          },
          then<TResult1 = Row[], TResult2 = never>(
            onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
            onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
          ) {
            return execute().then(onfulfilled, onrejected);
          },
        };
        return builder;
      },

      update(table: Table) {
        const tableName = getTableName(table);
        let patch: Row = {};
        let whereExpr: unknown = undefined;
        let returningProj: Record<string, unknown> | undefined | null = null;

        const execute = async (): Promise<Row[]> => {
          const tableRows = getRows(tableName);
          const affected: Row[] = [];

          for (const row of tableRows) {
            const jr: JoinedRow = new Map([[tableName, row]]);
            if (!whereExpr || evalCondition(whereExpr, jr)) {
              for (const [k, v] of Object.entries(patch)) {
                if (v instanceof SQL) {
                  row[k] = cloneValue(evalScalarSql(v, jr));
                } else {
                  row[k] = cloneValue(v);
                }
              }
              affected.push(cloneRow(row));
            }
          }

          if (returningProj === null) return [];
          if (returningProj === undefined) return affected;
          return affected.map((r) => {
            const jr: JoinedRow = new Map([[tableName, r]]);
            return projectJoinedRow(returningProj!, table, [jr]);
          });
        };

        const builder = {
          set(input: Row) {
            patch = input;
            return builder;
          },
          where(cond: unknown) {
            whereExpr = cond;
            return builder;
          },
          returning(proj?: Record<string, unknown>) {
            returningProj = proj;
            return builder;
          },
          then<TResult1 = Row[], TResult2 = never>(
            onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
            onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
          ) {
            return execute().then(onfulfilled, onrejected);
          },
        };
        return builder;
      },

      delete(table: Table) {
        const tableName = getTableName(table);
        let whereExpr: unknown = undefined;
        let returningProj: Record<string, unknown> | undefined | null = null;

        const execute = async (): Promise<Row[]> => {
          const tableRows = getRows(tableName);
          const remaining: Row[] = [];
          const removed: Row[] = [];

          for (const row of tableRows) {
            const jr: JoinedRow = new Map([[tableName, row]]);
            if (!whereExpr || evalCondition(whereExpr, jr)) {
              removed.push(cloneRow(row));
            } else {
              remaining.push(row);
            }
          }
          tables.set(tableName, remaining);

          if (returningProj === null) return [];
          if (returningProj === undefined) return removed;
          return removed.map((r) => {
            const jr: JoinedRow = new Map([[tableName, r]]);
            return projectJoinedRow(returningProj!, table, [jr]);
          });
        };

        const builder = {
          where(cond: unknown) {
            whereExpr = cond;
            return builder;
          },
          returning(proj?: Record<string, unknown>) {
            returningProj = proj;
            return builder;
          },
          then<TResult1 = Row[], TResult2 = never>(
            onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
            onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
          ) {
            return execute().then(onfulfilled, onrejected);
          },
        };
        return builder;
      },

      async transaction<T>(fn: (tx: ReturnType<typeof buildClient>) => Promise<T>): Promise<T> {
        const snapshotTables = new Map<string, Row[]>();
        for (const [k, v] of tables.entries()) {
          snapshotTables.set(
            k,
            v.map((r) => cloneRow(r)),
          );
        }
        const snapshotSeq = new Map(sequences);

        try {
          return await fn(client);
        } catch (err) {
          tables = snapshotTables;
          sequences = snapshotSeq;
          throw err;
        }
      },
    };

    return client;
  }

  return buildClient();
}
