import type { QueryResult } from '@/lib/types'

type RawExecutionResult = {
  error?: string
  variables?: string[]
  results?: string[][]
  transacted?: number
  retracted?: number
  ok?: boolean
}

export function splitForms(src: string): string[] {
  const forms: string[] = []
  let depth = 0
  let form = ''
  let quoted = false
  let escaped = false
  let comment = false

  for (const ch of src) {
    if (comment) {
      if (ch !== '\n' && ch !== '\r') continue
      comment = false
    }
    if (quoted) {
      form += ch
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') quoted = false
      continue
    }
    if (ch === ';') {
      comment = true
      continue
    }
    if (ch === '(') {
      depth++
    } else if (depth === 0) {
      if (/\s/.test(ch)) continue
      throw new Error('Syntax error: expected a parenthesized command')
    } else if (ch === ')') {
      depth--
    } else if (ch === '"') {
      quoted = true
    }

    form += ch
    if (depth === 0) {
      forms.push(form)
      form = ''
    }
  }

  if (depth !== 0 || quoted) {
    throw new Error('Syntax error: unmatched parentheses or incomplete expression')
  }
  return forms
}

export function hasEditedLessonProgram(code: string, starterCode: string): boolean {
  // Ignore comments and whitespace but preserve strings and token boundaries.
  const tokens = (input: string) => splitForms(input).join(' ')
    .match(/"(?:\\.|[^"\\])*"|[()[\]{}]|[^\s()[\]{}"]+/g) ?? []
  try {
    const edited = tokens(code)
    return edited.length > 0 && JSON.stringify(edited) !== JSON.stringify(tokens(starterCode))
  } catch {
    return false
  }
}

function parseRawExecutionResult(raw: string): RawExecutionResult {
  let parsed: RawExecutionResult

  try {
    parsed = JSON.parse(raw) as RawExecutionResult
  } catch {
    throw new Error(raw)
  }

  if (parsed.error) {
    throw new Error(parsed.error)
  }

  return parsed
}

export function normalizeExecutionResults(rawResults: string[], executionTimeMs: number): QueryResult {
  let lastQueryResult: Pick<QueryResult, 'columns' | 'rows'> | null = null
  let sawMutation = false
  let sawRule = false

  for (const raw of rawResults) {
    const parsed = parseRawExecutionResult(raw)

    if (Array.isArray(parsed.variables) || Array.isArray(parsed.results)) {
      lastQueryResult = {
        columns: parsed.variables ?? [],
        rows: parsed.results ?? [],
      }
      continue
    }

    if (typeof parsed.transacted === 'number' || typeof parsed.retracted === 'number') {
      sawMutation = true
      continue
    }

    if (parsed.ok) {
      sawRule = true
    }
  }

  if (lastQueryResult) {
    return {
      kind: 'query',
      columns: lastQueryResult.columns,
      rows: lastQueryResult.rows,
      executionTimeMs,
    }
  }

  if (sawMutation) {
    return {
      kind: 'mutation',
      ...(sawRule && { registeredRule: true as const }),
      columns: [],
      rows: [],
      executionTimeMs,
    }
  }

  if (sawRule) {
    return {
      kind: 'rule',
      columns: [],
      rows: [],
      executionTimeMs,
    }
  }

  return {
    kind: 'empty',
    columns: [],
    rows: [],
    executionTimeMs,
  }
}
