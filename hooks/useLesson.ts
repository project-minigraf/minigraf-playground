'use client'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { TUTORIALS } from '@/lib/lessons'
import { getLessonProgress, setLessonProgress } from '@/lib/storage'
import { hasEditedLessonProgram } from '@/lib/minigraf-execution'
import { computeDiff } from '@/lib/tutor'
import type { LessonStep, QueryResult } from '@/lib/types'

type Progress = { visit: object; completed: string[]; openAttempt?: { stepId: string; code: string } }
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

  const commitCompletion = useCallback(async (before: Progress, stepId: string, lessonId: string, onAccepted?: () => void) => {
    const next = { visit, completed: [...before.completed, stepId] }
    latest.current = next
    onAccepted?.()
    setProgress(next)
    await setLessonProgress(lessonId, next.completed).catch(() => {
      console.warn('Could not save lesson progress in this browser.')
    })
    return true
  }, [visit])

  const submitResult = useCallback(async (
    result: QueryResult,
    onAccepted?: () => void,
    editorCode?: string,
  ): Promise<boolean> => {
    const before = latest.current
    if (!lesson || !currentStep || !before || before.visit !== visit ||
        lesson.steps.find(s => !before.completed.includes(s.id))?.id !== currentStep.id) return false
    const expected = currentStep.expectedResult
    if (!expected) {
      if (editorCode !== undefined) {
        const openAttempt = result.kind === 'query' && hasEditedLessonProgram(editorCode, currentStep.starterCode)
          ? { stepId: currentStep.id, code: editorCode } : undefined
        const next = { ...before, openAttempt }
        latest.current = next
        setProgress(next)
      }
      return false
    }
    if (result.kind === 'empty') return false

    const expectedKind = expected.kind ?? 'query'
    const kindMatches = result.kind === expectedKind ||
      (expectedKind === 'rule' && result.registeredRule)
    if ((result.kind && !kindMatches) || result.columns.length !== expected.columns.length) return false
    const diff = computeDiff(result, expected)
    if (diff.missing.length || diff.unexpected.length) return false
    return commitCompletion(before, currentStep.id, lesson.id, onAccepted)
  }, [commitCompletion, currentStep, lesson, visit])

  const confirmOpenStep = useCallback(async (editorCode: string, onAccepted?: (code: string) => void) => {
    const before = latest.current
    if (!lesson || !currentStep || currentStep.expectedResult || !before || before.visit !== visit ||
        before.openAttempt?.stepId !== currentStep.id || before.openAttempt.code !== editorCode) return false
    return commitCompletion(before, currentStep.id, lesson.id, () => onAccepted?.(editorCode))
  }, [commitCompletion, currentStep, lesson, visit])

  const clearOpenAttempt = useCallback(() => {
    const before = latest.current
    if (!before?.openAttempt || before.visit !== visit || before.openAttempt.stepId !== currentStep?.id) return
    const next = { ...before, openAttempt: undefined }
    latest.current = next
    setProgress(next)
  }, [currentStep, visit])

  return {
    lesson: loaded ? lesson : null,
    currentStep,
    starterCode: currentStep?.starterCode ?? '',
    completedSteps,
    stepIndex,
    totalSteps,
    isComplete,
    openAttempt: loaded ? progress.openAttempt : undefined,
    submitResult,
    confirmOpenStep,
    clearOpenAttempt,
  }
}
