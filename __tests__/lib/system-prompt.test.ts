import { buildSystemPrompt } from '@/lib/system-prompt'

describe('buildSystemPrompt', () => {
  it('includes stable Datalog syntax reference', () => {
    const p = buildSystemPrompt({ lesson: null })
    expect(p).toContain('transact')
    expect(p).toContain(':find')
  })
  it('includes step goal when provided', () => {
    const p = buildSystemPrompt({ lesson: { title: 'Rules', totalSteps: 1, completedCount: 0, currentStep: 'Write a rule for mortal' } })
    expect(p).toContain('mortal')
  })
  it('distinguishes an in-progress lesson from completed and sandbox states', () => {
    expect(buildSystemPrompt({ lesson: { title: 'Rules', totalSteps: 2, completedCount: 1, currentStep: 'Write a rule' } }))
      .toContain('Status: In progress.')
    const complete = buildSystemPrompt({ lesson: { title: 'Rules', totalSteps: 2, completedCount: 2, currentStep: null } })
    expect(complete).toContain('Status: Complete. No steps remain.')
    expect(complete).not.toContain('Current step:')
    expect(buildSystemPrompt({ lesson: null })).not.toContain('## Lesson state')
  })
  it('includes hints-not-solutions policy', () => {
    const p = buildSystemPrompt({ lesson: null })
    expect(p.toLowerCase()).toContain('hint')
  })
  it('includes code formatting instruction', () => {
    const p = buildSystemPrompt({ lesson: null })
    expect(p).toContain('```datalog')
  })
  it('says per-fact pseudo-attributes without :any-valid-time are an error', () => {
    const p = buildSystemPrompt({ lesson: null })
    expect(p).toContain('INT-026')
  })
  it.each(['PRS-081', 'PRS-087', 'QRY-010', 'QRY-011', 'QRY-007'])(
    'documents the v3 diagnostic %s',
    code => {
      const prompt = buildSystemPrompt({ lessonStepGoal: null, progress: [] })
      expect(prompt).toContain(code)
    }
  )
})
