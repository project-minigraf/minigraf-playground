'use client'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { TUTORIALS } from '@/lib/lessons'
import { getLessonProgress, setLessonProgress } from '@/lib/storage'
import { computeDiff } from '@/lib/tutor'
import type { LessonStep, QueryResult } from '@/lib/types'

type Progress = { visit: object; completed: string[] }
const EMPTY: string[] = []

export function useLesson(lessonId: string | null) {
  const [progress, setProgress] = useState<Progress | null>(null)
  const latest = useRef<Progress | null>(null)
  const visit = useMemo(() => ({ lesson: TUTORIALS.flatMap(t => t.lessons).find(l => l.id === lessonId) ?? null }), [lessonId])
  const { lesson } = visit

  useLayoutEffect(() => {
    latest.current = null
    if (!lesson) return
    let cancelled = false
    const load = async () => {
      const stored = await getLessonProgress(lesson.id).catch(() => null)
      if (cancelled) return
      const completed = lesson.steps.filter(s => stored?.completedSteps.includes(s.id)).map(s => s.id)
      const next = { visit, completed }
      latest.current = next
      setProgress(next)
    }
    void load()
    return () => { cancelled = true; latest.current = null }
  }, [lesson, visit])

  const loaded = !!lesson && progress?.visit === visit
  const completedSteps = loaded ? progress.completed : EMPTY
  const totalSteps = lesson?.steps.length ?? 0
  const unfinished = loaded ? lesson.steps.findIndex(s => !completedSteps.includes(s.id)) : -1
  const isComplete = loaded && totalSteps > 0 && unfinished < 0
  const stepIndex = isComplete ? totalSteps : Math.max(0, unfinished)
  const currentStep: LessonStep | null = unfinished < 0 ? null : lesson!.steps[unfinished]

  const submitResult = useCallback(async (result: QueryResult, onAccepted?: () => void): Promise<boolean> => {
    const before = latest.current
    if (!lesson || !currentStep || !before || before.visit !== visit ||
        lesson.steps.find(s => !before.completed.includes(s.id))?.id !== currentStep.id) return false
    if (result.kind === 'empty') return false
    if (currentStep.expectedResult) {
      const expected = currentStep.expectedResult
      const expectedKind = expected.kind ?? 'query'
      const kindMatches = result.kind === expectedKind ||
        (expectedKind === 'rule' && result.registeredRule)
      if ((result.kind && !kindMatches) || result.columns.length !== expected.columns.length) return false
      const diff = computeDiff(result, expected)
      if (diff.missing.length || diff.unexpected.length) return false
    }

    const next = { visit, completed: [...before.completed, currentStep.id] }
    latest.current = next
    onAccepted?.()
    setProgress(next)
    await setLessonProgress(lesson.id, next.completed).catch(() => {
      console.warn('Could not save lesson progress in this browser.')
    })
    return true
  }, [currentStep, lesson, visit])

  return {
    lesson: loaded ? lesson : null,
    currentStep,
    starterCode: currentStep?.starterCode ?? '',
    completedSteps,
    stepIndex,
    totalSteps,
    isComplete,
    submitResult,
  }
}
