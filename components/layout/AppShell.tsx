'use client'
import { FREE_TUTOR_MODEL } from '@/lib/tutor-models'
import { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { NavBar } from './NavBar'
import { ResizeHandle } from './ResizeHandle'
import dynamic from 'next/dynamic'
const QueryEditor = dynamic(
  () => import('@/components/editor/QueryEditor').then((m) => ({ default: m.QueryEditor })),
  { ssr: false }
)
import { ResultsPanel } from '@/components/results/ResultsPanel'
import { TutorialSidebar } from '@/components/lessons/TutorialSidebar'
import { SettingsDrawer } from '@/components/settings/SettingsDrawer'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { getSessionPrefs, setSessionPrefs, clearAllChatHistory } from '@/lib/storage'
import { buildSystemPrompt } from '@/lib/system-prompt'
import { useMinigraf } from '@/hooks/useMinigraf'
import { useLesson } from '@/hooks/useLesson'
import { useTutorial } from '@/hooks/useTutorial'
import { buildNarratePayload, buildTutorContext } from '@/lib/tutor'
import type { QueryResult, SessionPrefs } from '@/lib/types'
import { decodeQuery } from '@/lib/share'
import { trackEvent } from '@/lib/analytics'

type Mode = 'sandbox' | 'lessons'
type MobileTab = 'editor' | 'results' | 'chat'

// Captured at module-load time (once per page load).
// Reading window.location.hash here — before any React lifecycle — ensures
// Strict Mode's mount/unmount/remount cycle does not lose the original hash value.
const INITIAL_SHARE_HASH = typeof window !== 'undefined' ? window.location.hash : ''


const DEFAULT_CODE = `(transact [[:alice :friend :bob]
           [:bob :friend :charlie]])

(query [:find ?x
        :where [:alice :friend ?x]])`

export function AppShell() {
  const [mode, setMode] = useState<Mode>('sandbox')
  const [activeTutorialId, setActiveTutorialIdState] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [leftWidthPct, setLeftWidthPct] = useState(66)
  const [editorValue, setEditorValue] = useState(DEFAULT_CODE)
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null)
  const [queryError, setQueryError] = useState<string | null>(null)
  const [lastQuery, setLastQuery] = useState<string>('')
  const [tutorContext, setTutorContext] = useState<{ scope: object; payload: string } | null>(null)
  const [sessionPrefs, setSessionPrefsState] = useState<SessionPrefs | null>(null)
  const [prefsLoaded, setPrefsLoaded] = useState(false)
  const [pendingOpenStepContext, setPendingOpenStepContext] = useState<{ lessonId: string; stepId: string; instruction: string; code: string } | null>(null)
  const [mobileTab, setMobileTab] = useState<MobileTab>('editor')
  const [isDesktop, setIsDesktop] = useState(true)

  const hashAppliedRef = useRef(false)
  const attemptRef = useRef(0)

  useEffect(() => {
    const check = () => setIsDesktop(window.innerWidth >= 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // Read #q= hash on mount and pre-populate editor in sandbox mode
  useEffect(() => {
    if (INITIAL_SHARE_HASH.startsWith('#q=')) {
      const decoded = decodeQuery(INITIAL_SHARE_HASH.slice(3))
      if (decoded) {
        setEditorValue(decoded)
        setMode('sandbox')
        history.replaceState(null, '', window.location.pathname + window.location.search)
        hashAppliedRef.current = true
      }
    }
  }, [])

  // NOTE: This effect must be declared after the hash effect above.
  // The hash effect sets hashAppliedRef.current synchronously; this effect's
  // async .then() reads it. Reordering these two effects breaks the guard.
  useEffect(() => {
    getSessionPrefs().then((prefs) => {
      if (!hashAppliedRef.current) {
        if (prefs?.mode) {
          setMode(prefs.mode)
        }
        setActiveTutorialIdState(prefs?.activeTutorialId ?? 'basic-datalog')
      }
      setSessionPrefsState(prefs)
      setPrefsLoaded(true)
    })
  }, [])

  // Clear chat history when provider changes to avoid stale errors
  const prevProviderRef = useRef<string | null>(null)
  useEffect(() => {
    const currentProvider = sessionPrefs?.provider
    if (currentProvider && prevProviderRef.current !== null && prevProviderRef.current !== currentProvider) {
      clearAllChatHistory()
    }
    prevProviderRef.current = currentProvider ?? null
  }, [sessionPrefs?.provider])

  const handleResize = useCallback((deltaX: number) => {
    setLeftWidthPct((prev) => {
      const containerWidth = window.innerWidth
      const deltaPct = (deltaX / containerWidth) * 100
      const newPct = prev + deltaPct
      return Math.min(80, Math.max(40, newPct))
    })
  }, [])

  const tutorialManager = useTutorial(activeTutorialId, sessionPrefs?.activeLessonId, prefsLoaded)
  const { activeLessonId, completedStepsPerLesson } = tutorialManager
  const engine = useMinigraf(
    mode === 'lessons' ? (tutorialManager.activeTutorial?.id ?? 'sandbox') : 'sandbox'
  )
  const { status, error: wasmError, query } = engine
  const queryScope = useMemo(() => ({ mode, tutorialId: tutorialManager.activeTutorial?.id, activeLessonId }),
    [mode, tutorialManager.activeTutorial?.id, activeLessonId])
  const scopeRef = useRef(queryScope)
  useLayoutEffect(() => { scopeRef.current = queryScope }, [queryScope])
  const lessonRunner = useLesson(mode === 'lessons' ? activeLessonId : null)

  const handleModeChange = useCallback(async (m: Mode) => {
    setMode(m)
    setPendingOpenStepContext(null)
    setTutorContext(null)
    const prefs: SessionPrefs = {
      provider: sessionPrefs?.provider ?? 'groq',
      model: sessionPrefs?.model ?? FREE_TUTOR_MODEL,
      mode: m,
      activeLessonId: tutorialManager.activeLessonId ?? undefined,
      activeTutorialId: tutorialManager.activeTutorial?.id ?? undefined,
    }
    await setSessionPrefs(prefs)
  }, [tutorialManager, sessionPrefs])

  const handleActiveLessonChange = useCallback(async (id: string) => {
    trackEvent('lesson_started')
    tutorialManager.setActiveLessonId(id)
    setPendingOpenStepContext(null)
    setTutorContext(null)
    const prefs: SessionPrefs = {
      provider: sessionPrefs?.provider ?? 'groq',
      model: sessionPrefs?.model ?? FREE_TUTOR_MODEL,
      mode,
      activeLessonId: id,
      activeTutorialId: tutorialManager.activeTutorial?.id ?? undefined,
    }
    await setSessionPrefs(prefs)
  }, [tutorialManager, sessionPrefs, mode])

  const lessonReady = lessonRunner.lesson?.id === activeLessonId && lessonRunner.totalSteps > 0

  useEffect(() => {
    if (lessonRunner.starterCode) {
      setEditorValue(lessonRunner.starterCode)
    }
  }, [lessonRunner.starterCode])

  const lessonIntroTrigger =
    mode === 'lessons'
      ? `${activeLessonId ?? 'none'}:${lessonRunner.currentStep?.id ?? 'no-step'}`
      : 'sandbox'

  useEffect(() => {
    if (activeLessonId && lessonReady) {
      tutorialManager.setCompletedStepsPerLesson((prev) => ({
        ...prev,
        [activeLessonId]: lessonRunner.completedSteps,
      }))
    }
  }, [activeLessonId, lessonReady, lessonRunner.completedSteps]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleResult = useCallback(async (result: QueryResult, queryCode?: string, fromEditor = true) => {
    if (scopeRef.current !== queryScope) return
    const attempt = ++attemptRef.current
    setQueryResult(result)
    setQueryError(null)
    trackEvent('query_run')
    const nextQuery = queryCode ?? lastQuery
    if (queryCode) setLastQuery(queryCode)

    const step = lessonRunner.currentStep
    let accepted: boolean | undefined
    if (mode === 'lessons' && lessonReady && activeLessonId && step) {
      accepted = await lessonRunner.submitResult(result, () => {
        if (lessonRunner.completedSteps.length + 1 === lessonRunner.totalSteps) {
          trackEvent('lesson_completed')
        }
      }, fromEditor ? queryCode ?? editorValue : undefined)
    }

    if (scopeRef.current !== queryScope || attemptRef.current !== attempt) return
    if (nextQuery) {
      setTutorContext({
        scope: queryScope,
        payload: buildNarratePayload(buildTutorContext({
          query: nextQuery,
          result,
          error: null,
          lessonStep: mode === 'lessons' ? step : null,
          lessonAccepted: accepted,
          conversationHistory: [],
        })),
      })
    }
  }, [lastQuery, mode, activeLessonId, lessonReady, lessonRunner, editorValue, queryScope])

  const handleError = useCallback((error: string, queryCode?: string, fromEditor = true) => {
    if (scopeRef.current !== queryScope) return
    attemptRef.current++
    if (fromEditor && mode === 'lessons') lessonRunner.clearOpenAttempt()
    const nextQuery = queryCode ?? lastQuery
    if (queryCode) setLastQuery(queryCode)
    setQueryError(error)
    setQueryResult(null)
    if (nextQuery) {
      setTutorContext({
        scope: queryScope,
        payload: buildNarratePayload(buildTutorContext({
          query: nextQuery,
          result: null,
          error,
          lessonStep: mode === 'lessons' ? lessonRunner.currentStep : null,
          lessonAccepted: mode === 'lessons' && lessonRunner.currentStep ? false : undefined,
          conversationHistory: [],
        })),
      })
    }
  }, [lastQuery, mode, lessonRunner, queryScope])

  const handleRunQueryFromChat = useCallback((code: string) => {
    if (status !== 'ready') return
    setLastQuery(code)
    query(code).then((result) => handleResult(result, code, false)).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      handleError(message, code, false)
    })
  }, [status, query, handleResult, handleError])

  const openStep = mode === 'lessons' && lessonReady && lessonRunner.currentStep &&
    !lessonRunner.currentStep.expectedResult ? lessonRunner.currentStep : null
  const canConfirmOpenStep = !!openStep && lessonRunner.openAttempt?.code === editorValue

  const handleConfirmOpenStep = async () => {
    if (!openStep || !activeLessonId || !canConfirmOpenStep) return
    await lessonRunner.confirmOpenStep(editorValue, (code) => {
      setPendingOpenStepContext({
        lessonId: activeLessonId,
        stepId: openStep.id,
        instruction: openStep.instruction,
        code,
      })
      if (lessonRunner.completedSteps.length + 1 === lessonRunner.totalSteps) {
        trackEvent('lesson_completed')
      }
    })
  }

  return (
    <div className="h-screen flex flex-col bg-white dark:bg-gray-900">
      <NavBar
        mode={mode}
        onModeChange={handleModeChange}
        onSettingsOpen={() => setSettingsOpen(true)}
      />

      {/* Mobile: lesson step indicator */}
      {mode === 'lessons' && lessonRunner.currentStep && (
        <div className="md:hidden px-3 py-1.5 border-b border-gray-800 text-xs text-gray-500 truncate shrink-0">
          Step {lessonRunner.stepIndex + 1}/{lessonRunner.totalSteps}: {lessonRunner.currentStep.instruction.split('\n')[0].replace(/^#+\s*/, '')}
        </div>
      )}

      {/* Mobile: tab bar */}
      <div className="flex md:hidden border-b border-gray-800 shrink-0">
        {(['editor', 'results', 'chat'] as MobileTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setMobileTab(t)}
            className={`flex-1 py-2 text-xs capitalize ${mobileTab === t ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-500'}`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Lesson sidebar - lessons mode only, hidden on mobile */}
        {mode === 'lessons' && (
          <div className="hidden md:contents">
            <TutorialSidebar
              activeTutorial={tutorialManager.activeTutorial}
              activeLessonId={activeLessonId}
              completedStepsPerLesson={completedStepsPerLesson}
              currentStepIndex={lessonRunner.stepIndex}
              totalSteps={lessonRunner.totalSteps}
              isUnlocked={tutorialManager.isUnlocked}
              onSelectLesson={handleActiveLessonChange}
              onSwitchTutorial={tutorialManager.switchTutorial}
            />
          </div>
        )}

        {/* Left panel (editor + results) */}
        <div
          className={`flex flex-col overflow-hidden ${mobileTab === 'chat' ? 'hidden md:flex' : 'flex'}`}
          style={isDesktop ? { width: `${leftWidthPct}%` } : undefined}
        >
          {/* WASM status banners */}
          {status === 'loading' && (
            <div className="px-3 py-2 bg-gray-900 border-b border-gray-800 text-xs text-gray-500 animate-pulse">
              Loading Minigraf WASM…
            </div>
          )}
          {status === 'error' && (
            <div className="px-3 py-2 bg-red-950/40 border-b border-red-800 text-xs text-red-400 flex items-center justify-between">
              <span>Failed to load Minigraf WASM.</span>
              <button onClick={() => window.location.reload()} className="underline hover:text-red-200">Reload</button>
            </div>
          )}
          {/* Editor — hidden on mobile results tab */}
          <div className={`${mobileTab === 'results' ? 'hidden md:flex' : 'flex'} flex-1 overflow-hidden`}>
            <QueryEditor
              engine={engine}
              value={editorValue}
              onChange={setEditorValue}
              onResult={handleResult}
              onError={handleError}
              visualizerTitle={
                mode === 'lessons' && tutorialManager.activeTutorial
                  ? `Playground: ${tutorialManager.activeTutorial.title}`
                  : 'Playground sandbox'
              }
            />
          </div>
          {openStep && (
            <div className="border-t border-gray-800 px-3 py-2 text-xs text-gray-400">
              <p>This exercise is open-ended. Run an edited query, check your work, then mark the step complete.</p>
              <button type="button" disabled={!canConfirmOpenStep} onClick={handleConfirmOpenStep}
                className="mt-2 rounded bg-blue-700 px-3 py-1 text-white disabled:opacity-50">
                Mark step complete
              </button>
            </div>
          )}
          {/* Results — hidden on mobile editor tab; full height on mobile results tab */}
          <div className={`${mobileTab === 'editor' ? 'hidden md:block' : 'block'} ${mobileTab === 'results' ? 'flex-1 md:flex-none' : ''} md:h-1/2 border-t border-gray-200 dark:border-gray-800 overflow-hidden`}>
            <ResultsPanel result={queryResult} error={queryError} query={lastQuery} />
          </div>
        </div>

        {/* Resize handle — hidden on mobile */}
        <div className="hidden md:flex">
          <ResizeHandle onResize={handleResize} />
        </div>

        {/* Right panel - Chat */}
        <div className={`${mobileTab !== 'chat' ? 'hidden md:flex' : 'flex'} flex-1 overflow-hidden`}>
          <ChatPanel
            chatKey={mode === 'lessons' ? (activeLessonId ?? 'sandbox') : 'sandbox'}
            provider={sessionPrefs?.provider ?? 'groq'}
            model={sessionPrefs?.model ?? FREE_TUTOR_MODEL}
            systemPrompt={buildSystemPrompt({
              lesson: mode === 'lessons' && lessonReady && lessonRunner.lesson ? {
                title: lessonRunner.lesson.title,
                totalSteps: lessonRunner.totalSteps,
                completedCount: lessonRunner.completedSteps.length,
                currentStep: lessonRunner.currentStep?.instruction ?? null,
              } : null,
            })}
            tutorPayload={tutorContext?.scope === queryScope ? tutorContext.payload : null}
            chatReady={prefsLoaded && (mode !== 'lessons' || lessonReady)}
            introContext={mode === 'lessons' && lessonReady && lessonRunner.lesson ? {
              lessonTitle: lessonRunner.lesson.title,
              lessonGoals: tutorialManager.activeTutorial?.goals,
              currentStep: lessonRunner.currentStep?.instruction,
              completedCount: lessonRunner.completedSteps.length,
              lessonComplete: lessonRunner.isComplete,
              completedOpenStep: pendingOpenStepContext?.lessonId === activeLessonId &&
                lessonRunner.completedSteps.includes(pendingOpenStepContext.stepId) &&
                lessonRunner.lesson.steps[lessonRunner.stepIndex - 1]?.id === pendingOpenStepContext.stepId
                ? pendingOpenStepContext : undefined,
            } : undefined}
            introEnabled={prefsLoaded && (mode !== 'lessons' ? true : lessonReady)}
            introTrigger={lessonIntroTrigger}
            onOpenSettings={() => setSettingsOpen(true)}
            onRunQuery={status === 'ready' ? handleRunQueryFromChat : undefined}
          />
        </div>
      </div>

      {/* Settings drawer */}
      {settingsOpen && (
        <SettingsDrawer onClose={async () => {
          setSettingsOpen(false)
          const prefs = await getSessionPrefs()
          setSessionPrefsState(prefs)
        }} />
      )}
    </div>
  )
}
