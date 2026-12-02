'use client'
import { FREE_TUTOR_MODEL } from '@/lib/tutor-models'
import { useState, useEffect, useCallback } from 'react'
import { TUTORIALS } from '@/lib/lessons'
import { getLessonProgress, getSessionPrefs, setSessionPrefs } from '@/lib/storage'
import type { Tutorial } from '@/lib/types'

export function useTutorial(initialTutorialId: string | null, initialLessonId?: string, ready = true) {
  const [chosen, setChosen] = useState<{ tutorialId: string; lessonId: string | null } | null>(null)
  const [restored, setRestored] = useState<{ tutorialId: string; lessonId: string | null } | null>(null)
  const [completedStepsPerLesson, setCompletedStepsPerLesson] = useState<Record<string, string[]>>({})
  const activeTutorial: Tutorial | null =
    TUTORIALS.find(t => t.id === (chosen?.tutorialId ?? initialTutorialId)) ?? TUTORIALS[0] ?? null

  useEffect(() => {
    if (!ready || !activeTutorial) return
    let cancelled = false
    const load = async () => {
      const allLessons = TUTORIALS.flatMap(t => t.lessons)
      const entries = await Promise.all(allLessons.map(async lesson => {
        const saved = await getLessonProgress(lesson.id).catch(() => null)
        return [lesson.id, lesson.steps.filter(step => saved?.completedSteps.includes(step.id)).map(step => step.id)] as const
      }))
      if (cancelled) return
      const record = Object.fromEntries(entries)
      setCompletedStepsPerLesson(record)
      const firstIncomplete = activeTutorial.lessons.find(lesson =>
        lesson.steps.some(step => !(record[lesson.id] ?? []).includes(step.id))
      )
      const savedLesson = activeTutorial.id === initialTutorialId
        ? activeTutorial.lessons.find(lesson => lesson.id === initialLessonId)
        : undefined
      setRestored({
        tutorialId: activeTutorial.id,
        lessonId: (savedLesson ?? firstIncomplete ?? activeTutorial.lessons[0])?.id ?? null,
      })
    }
    void load()
    return () => { cancelled = true }
  }, [activeTutorial, initialLessonId, initialTutorialId, ready])

  const activeLessonId =
    (chosen?.tutorialId === activeTutorial?.id ? chosen?.lessonId : null) ??
    (restored?.tutorialId === activeTutorial?.id ? restored?.lessonId : null) ?? null

  const setActiveLessonId = useCallback((lessonId: string) => {
    if (activeTutorial?.lessons.some(lesson => lesson.id === lessonId)) {
      setChosen({ tutorialId: activeTutorial.id, lessonId })
    }
  }, [activeTutorial])

  const isUnlocked = useCallback(
    (tutorialId: string): boolean => {
      return TUTORIALS.some((t) => t.id === tutorialId)
    },
    []
  )

  const switchTutorial = useCallback(async (tutorialId: string) => {
    if (!isUnlocked(tutorialId)) return
    setChosen({ tutorialId, lessonId: null })
    const prefs = await getSessionPrefs()
    await setSessionPrefs({
      provider: prefs?.provider ?? 'groq',
      model: prefs?.model ?? FREE_TUTOR_MODEL,
      mode: 'lessons',
      activeTutorialId: tutorialId,
    })
  }, [isUnlocked])

  return {
    activeTutorial,
    activeLessonId,
    setActiveLessonId,
    switchTutorial,
    isUnlocked,
    completedStepsPerLesson,
    setCompletedStepsPerLesson,
  }
}
