import { normalizeExecutionResults, splitForms } from '@/lib/minigraf-execution'

describe('normalizeExecutionResults', () => {
  it('treats transact output as a mutation with no result rows', () => {
    expect(
      normalizeExecutionResults(['{"transacted":1}'], 5)
    ).toEqual({
      kind: 'mutation',
      columns: [],
      rows: [],
      executionTimeMs: 5,
    })
  })

  it('retains rule-registration evidence when setup runs a mutation and a rule', () => {
    expect(normalizeExecutionResults(['{"transacted":1}', '{"ok":true}'], 5))
      .toMatchObject({ kind: 'mutation', registeredRule: true })
  })

  it('returns the last query result when a run mixes mutations and queries', () => {
    expect(
      normalizeExecutionResults(
        [
          '{"transacted":1}',
          '{"variables":["?friend"],"results":[["bob"],["carol"]]}',
        ],
        9
      )
    ).toEqual({
      kind: 'query',
      columns: ['?friend'],
      rows: [['bob'], ['carol']],
      executionTimeMs: 9,
    })
  })

  it('throws Minigraf execution errors instead of returning malformed results', () => {
    expect(() =>
      normalizeExecutionResults(['{"error":"parse error"}'], 2)
    ).toThrow('parse error')
  })
})


describe('splitForms', () => {
  it('ignores delimiters in lesson comments and quoted values when splitting commands', () => {
    const write = '(transact [[:p :label "left(;"] ; ignored )\n [:p :score 2]])'
    const read = '(query [:find ?v :where [:p :label ?v]])'
    expect(splitForms(`; listings (per-seller pricing)\n${write}\n${read}`)).toEqual([write.replace('; ignored )', ''), read])
  })

  it('never executes a commented example and keeps comments out of engine input', () => {
    expect(splitForms('; (query [:find ?x\n; :where [?e :name ?x]])\n'))
      .toEqual([])
    expect(splitForms('(query [:find ?x ; ignore unmatched )\n :where [?e :name ?x]])'))
      .toEqual(['(query [:find ?x \n :where [?e :name ?x]])'])
  })

  it('preserves quoted parentheses and escaped quotes', () => {
    const a = String.raw`(transact [[:a :name "A (semi; \"quoted\")"]])`
    expect(splitForms(a + '\n(query [:find ?x :where [?e :name ?x]])'))
      .toEqual([a, '(query [:find ?x :where [?e :name ?x]])'])
  })

  it('rejects an incomplete trailing form before any earlier command is returned', () => {
    expect(() => splitForms('(transact [[:a :b :c]]) (query [:find ?x'))
      .toThrow('incomplete expression')
  })
})
