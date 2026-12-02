import { renderHook, act, waitFor, cleanup } from '@testing-library/react'
import { useLesson } from '@/hooks/useLesson'
import { getLessonProgress, setLessonProgress } from '@/lib/storage'

beforeEach(() => {
  cleanup()
})

jest.mock('@/lib/lessons', () => ({
  TUTORIALS: [
    {
      id: 'test-tutorial',
      title: 'Test Tutorial',
      description: '',
      goals: '',
      lessons: [
        {
          id: 'test-lesson',
          title: 'Test',
          description: 'Test lesson',
          steps: [
            {
              id: 'step-1',
              instruction: 'Step 1',
              starterCode: 'friend(alice, bob).',
              expectedResult: { columns: ['?x'], rows: [['bob']] },
              hints: [],
              successMessage: 'Great!',
            },
            {
              id: 'step-2',
              instruction: 'Step 2',
              starterCode: '(query [:find ?x :where [?e :name ?x]])',
              hints: [],
              successMessage: 'Done!',
            },
          ],
        },
      ],
    },
  ],
}))

jest.mock('@/lib/storage', () => ({
  getLessonProgress: jest.fn().mockResolvedValue(null),
  setLessonProgress: jest.fn().mockResolvedValue(undefined),
}))

describe('useLesson', () => {
  it('loads first step on mount', async () => {
    const { result } = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(result.current.lesson).not.toBeNull())
    expect(result.current.currentStep?.id).toBe('step-1')
    expect(result.current.starterCode).toBe('friend(alice, bob).')
  })

  it('advances on correct result', async () => {
    const { result } = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(result.current.lesson).not.toBeNull())

    let passed: boolean | undefined
    await act(async () => {
      passed = await result.current.submitResult({
        columns: ['?x'],
        rows: [['bob']],
        executionTimeMs: 1,
      })
    })
    expect(passed).toBe(true)
    await waitFor(() => expect(result.current.currentStep?.id).toBe('step-2'))
  })

  it('does not advance on wrong result', async () => {
    const { result } = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(result.current.lesson).not.toBeNull())

    let passed: boolean | undefined
    await act(async () => {
      passed = await result.current.submitResult({
        columns: ['?x'],
        rows: [['wrong']],
        executionTimeMs: 1,
      })
    })
    expect(passed).toBe(false)
    expect(result.current.currentStep?.id).toBe('step-1')
  })

  it('does not expose stale progress while switching lessons or leaving lesson mode', async () => {
    const { result, rerender } = renderHook(({ id }: { id: string | null }) => useLesson(id), {
      initialProps: { id: 'test-lesson' as string | null },
    })
    await waitFor(() => expect(result.current.currentStep?.id).toBe('step-1'))
    rerender({ id: null })
    expect(result.current.completedSteps).toEqual([])
    expect(result.current.currentStep).toBeNull()
    expect(result.current.lesson).toBeNull()
  })

  it('resumes the first unfinished step and does not reopen an already-complete lesson', async () => {
    const restored = jest.mocked(getLessonProgress)
    restored.mockResolvedValueOnce({ completedSteps: ['obsolete', 'step-1', 'step-1'] })
    const first = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(first.result.current.currentStep?.id).toBe('step-2'))
    expect(first.result.current.completedSteps).toEqual(['step-1'])
    first.unmount()

    restored.mockResolvedValueOnce({ completedSteps: ['step-2', 'step-1'] })
    const second = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(second.result.current.completedSteps).toHaveLength(2))
    expect(second.result.current.currentStep).toBeNull()
    expect(second.result.current.isComplete).toBe(true)
  })

  it('accepts concurrent submissions for a step at most once', async () => {
    const { result } = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(result.current.currentStep?.id).toBe('step-1'))
    jest.mocked(setLessonProgress).mockClear()
    await act(async () => {
      const submit = result.current.submitResult
      const answer = { columns: ['?x'], rows: [['bob']], executionTimeMs: 1 }
      expect(await Promise.all([submit(answer), submit(answer)])).toEqual([true, false])
    })
    expect(result.current.currentStep?.id).toBe('step-2')
    expect(setLessonProgress).toHaveBeenCalledTimes(1)
  })

  it('returns null lesson when lessonId is null', async () => {
    const { result } = renderHook(() => useLesson(null))
    await waitFor(() => expect(result.current.lesson).toBeNull())
    expect(result.current.currentStep).toBeNull()
    expect(result.current.starterCode).toBe('')
  })

  it('persists progress to IndexedDB', async () => {
    const { result } = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(result.current.lesson).not.toBeNull())

    await act(async () => {
      await result.current.submitResult({
        columns: ['?x'],
        rows: [['bob']],
        executionTimeMs: 1,
      })
    })
    await waitFor(() => expect(result.current.completedSteps).toContain('step-1'))
    expect(result.current.completedSteps).toContain('step-1')
  })

  it('does not accept a mutation for a query step or an empty execution for an open-ended step', async () => {
    const { result } = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(result.current.currentStep?.id).toBe('step-1'))
    await act(async () => {
      expect(await result.current.submitResult({ kind: 'mutation', columns: ['?x'], rows: [['bob']], executionTimeMs: 1 })).toBe(false)
      expect(await result.current.submitResult({ kind: 'query', columns: ['?friend'], rows: [['bob']], executionTimeMs: 1 })).toBe(true)
    })
    const onAccepted = jest.fn()
    await act(async () => {
      expect(await result.current.submitResult({ kind: 'empty', columns: [], rows: [], executionTimeMs: 1 }, onAccepted)).toBe(false)
    })
    expect(onAccepted).not.toHaveBeenCalled()
    expect(result.current.currentStep?.id).toBe('step-2')
  })

  it('requires an edited successful editor query and explicit confirmation for an open-ended step', async () => {
    const { result } = renderHook(() => useLesson('test-lesson'))
    await waitFor(() => expect(result.current.lesson).not.toBeNull())
    await act(async () => {
      await result.current.submitResult({ columns: ['?x'], rows: [['bob']], executionTimeMs: 1 })
    })
    expect(result.current.currentStep?.id).toBe('step-2')

    const example = result.current.starterCode
    const edited = '(query [:find ?x :where [?e :title ?x]])'
    const output = { kind: 'query' as const, columns: ['?x'], rows: [], executionTimeMs: 1 }
    const onAccepted = jest.fn()
    jest.mocked(setLessonProgress).mockClear()
    await act(async () => {
      expect(await result.current.submitResult(output, undefined, example)).toBe(false)
      expect(await result.current.submitResult(output, undefined, '; a new comment\n' + example)).toBe(false)
      expect(await result.current.confirmOpenStep(example, onAccepted)).toBe(false)
      expect(await result.current.submitResult(output)).toBe(false) // tutor-triggered run
      expect(await result.current.confirmOpenStep(edited, onAccepted)).toBe(false)
    })
    expect(result.current.openAttempt).toBeUndefined()
    expect(setLessonProgress).not.toHaveBeenCalled()

    await act(async () => {
      expect(await result.current.submitResult(output, undefined, edited)).toBe(false)
    })
    expect(result.current.completedSteps).toEqual(['step-1'])
    expect(result.current.openAttempt).toEqual({ stepId: 'step-2', code: edited })
    await act(async () => {
      expect(await result.current.confirmOpenStep(edited + ' ', onAccepted)).toBe(false)
      expect(await result.current.confirmOpenStep(edited, onAccepted)).toBe(true)
    })
    expect(onAccepted).toHaveBeenCalledTimes(1)
    expect(onAccepted).toHaveBeenCalledWith(edited)
    expect(setLessonProgress).toHaveBeenCalledWith('test-lesson', ['step-1', 'step-2'])
    expect(result.current.isComplete).toBe(true)
    expect(result.current.currentStep).toBeNull()
  })
})
