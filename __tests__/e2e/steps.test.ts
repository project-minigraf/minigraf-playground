/**
 * @jest-environment node
 */
import { readFileSync } from 'fs'
import path from 'path'
import { initSync, BrowserDb } from '@minigraf/browser'
import { normalizeExecutionResults, splitForms } from '@/lib/minigraf-execution'
import { TUTORIALS } from '@/lib/lessons'

// Init WASM once for the whole suite
const wasmPath = path.resolve('node_modules/@minigraf/browser/minigraf_wasm_bg.wasm')
initSync({ module: readFileSync(wasmPath) })

async function runStep(starterCode: string) {
  const db = BrowserDb.openInMemory()
  try {
    const results: string[] = []
    for (const form of splitForms(starterCode)) {
      results.push(await db.execute(form))
    }
    return normalizeExecutionResults(results, 0)
  } finally {
    db.free()
  }
}

for (const tutorial of TUTORIALS) {
  describe(`${tutorial.title} — step validation`, () => {
    for (const lesson of tutorial.lessons) {
      describe(lesson.title, () => {
        for (const step of lesson.steps) {
          it(`${step.id}: starter runs and matches any expected result`, async () => {
            const result = await runStep(step.starterCode)
            expect(result.kind).not.toBe('empty')
            const expected = step.expectedResult
            if (expected) {
              expect(result.columns).toEqual(expected.columns)
              // Row order is unspecified. Keep duplicate rows in the comparison.
              const rows = result.rows.map(row => JSON.stringify(row.map(String))).sort()
              expect(rows).toEqual(expected.rows.map(row => JSON.stringify(row)).sort())
            }
          }, 15000)
        }
      })
    }
  })
}
