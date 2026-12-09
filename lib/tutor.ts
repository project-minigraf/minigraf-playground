import type { QueryResult, TutorDiff, LessonStep, ChatMessage } from './types'

export type TutorContext = {
  query: string
  queryResult: QueryResult | null
  queryError: string | null
  diff: TutorDiff | null
  lessonAccepted?: boolean
  lessonStep: LessonStep | null
  conversationHistory: ChatMessage[]
}

export function buildTutorContext(opts: {
  query: string
  result: QueryResult | null
  error: string | null
  lessonAccepted?: boolean
  lessonStep: LessonStep | null
  conversationHistory: ChatMessage[]
}): TutorContext {
  const diff =
    opts.result?.kind === 'query' && opts.lessonStep?.expectedResult
      ? computeDiff(opts.result, opts.lessonStep.expectedResult)
      : null

  return {
    query: opts.query,
    queryResult: opts.result,
    queryError: opts.error,
    diff,
    lessonStep: opts.lessonStep,
    lessonAccepted: opts.lessonAccepted,
    conversationHistory: opts.conversationHistory,
  }
}

export function computeDiff(
  actual: { columns: string[]; rows: string[][] },
  expected: { columns: string[]; rows: string[][] }
): TutorDiff {
  const toKey = (row: string[]) => row.join('\x00')
  const actualSet = new Set(actual.rows.map(toKey))
  const expectedSet = new Set(expected.rows.map(toKey))
  return {
    missing: expected.rows.filter((r) => !actualSet.has(toKey(r))),
    unexpected: actual.rows.filter((r) => !expectedSet.has(toKey(r))),
  }
}

export function buildNarratePayload(ctx: TutorContext): string {
  const parts: string[] = []
  if (ctx.lessonStep) parts.push(`Lesson step when this query ran: ${ctx.lessonStep.instruction}`)
  if (ctx.lessonAccepted !== undefined) {
    parts.push(ctx.lessonAccepted
      ? 'This attempt completed that step.'
      : 'This attempt did not advance lesson progress.')
  }
  parts.push(`User's query:\n\`\`\`datalog\n${ctx.query}\n\`\`\``)
  if (ctx.queryError) {
    parts.push(`Query error: ${ctx.queryError}`)
  } else if (ctx.diff) {
    const { missing, unexpected } = ctx.diff
    if (missing.length === 0 && unexpected.length === 0 && ctx.lessonAccepted !== false) {
      parts.push('The result rows match the expected output for this attempt.')
    } else {
      if (missing.length > 0) parts.push(`Missing tuples (expected but not in result): ${missing.map((r) => `[${r.join(', ')}]`).join(', ')}`)
      if (unexpected.length > 0) parts.push(`Unexpected tuples (in result but not expected): ${unexpected.map((r) => `[${r.join(', ')}]`).join(', ')}`)
    }
  } else if (ctx.queryResult?.kind === 'mutation') {
    parts.push('Mutation succeeded. No query result set was produced.')
  } else if (ctx.queryResult?.kind === 'rule') {
    parts.push('Rule registered successfully. No query result set was produced.')
  } else if (ctx.queryResult) {
    parts.push(`Query returned ${ctx.queryResult.rows.length} row(s). Provide contextual feedback.`)
  }
  return parts.join('\n\n')
}
