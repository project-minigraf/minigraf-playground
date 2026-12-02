'use client'
import { useEffect, useMemo, useState } from 'react'
import type { QueryResult } from '@/lib/types'
import { loadMinigraf } from '@/lib/wasm-loader'
import { normalizeExecutionResults, splitForms } from '@/lib/minigraf-execution'

type Status = 'loading' | 'ready' | 'error'

export const MAX_CACHED_INSTANCES = 2

const instanceCache = new Map<string, { promise: Promise<unknown>; lastUsed: number }>()

/** Exported for testing only — clears the module-level LRU cache. Undefined in production. */
export const _clearInstanceCache =
  process.env.NODE_ENV === 'test' ? () => instanceCache.clear() : undefined

function evictLRUIfNeeded() {
  if (instanceCache.size < MAX_CACHED_INSTANCES) return
  let lruKey = ''
  let lruTime = Infinity
  for (const [key, entry] of instanceCache) {
    if (entry.lastUsed < lruTime) {
      lruTime = entry.lastUsed
      lruKey = key
    }
  }
  if (lruKey) {
    instanceCache.get(lruKey)!.promise.then((inst) =>
      (inst as { close?: () => void }).close?.()
    )
    instanceCache.delete(lruKey)
  }
}

function getOrCreateInstance(tutorialId: string): Promise<unknown> {
  if (instanceCache.has(tutorialId)) {
    instanceCache.get(tutorialId)!.lastUsed = Date.now()
    return instanceCache.get(tutorialId)!.promise
  }
  evictLRUIfNeeded()
  const promise = loadMinigraf(`minigraf-${tutorialId}`)
  instanceCache.set(tutorialId, { promise, lastUsed: Date.now() })
  return promise
}

export function useMinigraf(tutorialId: string) {
  const visit = useMemo(() => ({ tutorialId }), [tutorialId])
  const [loaded, setLoaded] = useState<{ visit: typeof visit; instance?: unknown; error?: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    getOrCreateInstance(tutorialId)
      .then((instance) => {
        if (!cancelled) setLoaded({ visit, instance })
      })
      .catch((err) => {
        if (!cancelled) setLoaded({ visit, error: String(err) })
      })
    return () => { cancelled = true }
  }, [tutorialId, visit])

  const current = loaded?.visit === visit ? loaded : null
  const status: Status = !current ? 'loading' : current.error ? 'error' : 'ready'
  const error = current?.error ?? null

  async function query(datalog: string): Promise<QueryResult> {
    if (!current?.instance) throw new Error('Minigraf not ready')
    const inst = current.instance as { execute: (q: string) => Promise<string> }
    const forms = splitForms(datalog)
    const trimmed = datalog.trim()
    if (!trimmed) {
      throw new Error('No statements to execute')
    }

    const startTime = performance.now()
    const rawResults: string[] = []

    for (const form of forms) {
      rawResults.push(await inst.execute(form))
    }

    if (forms.length === 0 && trimmed.length > 0) {
      throw new Error('Syntax error: unmatched parentheses or incomplete expression')
    }

    return normalizeExecutionResults(
      rawResults,
      Math.round(performance.now() - startTime)
    )
  }

  return { status, error, query }
}
