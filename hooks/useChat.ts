'use client'
import { useState, useRef } from 'react'
import type { ChatMessage, Provider } from '@/lib/types'

function getAuthHeader(provider: Provider, apiKey: string): Record<string, string> {
  switch (provider) {
    case 'anthropic': return { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
    case 'openai':
    case 'xai':
    case 'groq': return { 'Authorization': `Bearer ${apiKey}` }
    case 'gemini': return {}  // Gemini key goes in URL query param to avoid CORS preflight
    default: return {}
  }
}

function getProviderUrl(provider: Provider, model: string, apiKey?: string): string {
  switch (provider) {
    case 'anthropic': return 'https://api.anthropic.com/v1/messages'
    case 'openai': return 'https://api.openai.com/v1/chat/completions'
    case 'gemini': return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey ?? '')}`
    case 'xai': return 'https://api.x.ai/v1/chat/completions'
    case 'groq': return 'https://api.groq.com/openai/v1/chat/completions'
    default: return '/api/chat'
  }
}

function getProviderBody(provider: Provider, messages: { role: string; content: string }[], model: string): Record<string, unknown> {
  const base = { model, messages, max_tokens: 64 }
  switch (provider) {
    case 'anthropic':
    case 'openai':
    case 'xai':
    case 'groq': return base
    case 'gemini': return { contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) }
    default: return base
  }
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  async function sendMessage(
    content: string,
    provider: Provider,
    model: string,
    apiKey: string | null,
    systemPrompt?: string
  ) {
    const userMsg: ChatMessage = { role: 'user', content, timestamp: Date.now() }
    setMessages((prev) => [...prev, userMsg])
    setLoading(true)

    abortRef.current = new AbortController()

    try {
      if (apiKey && provider !== 'anthropic') {
        // With your own key, the browser calls the provider directly unless it is Anthropic.
        // Anthropic does not support browser CORS; it is proxied below instead
        const allMessages = systemPrompt
          ? [{ role: 'system', content: systemPrompt }, ...messages.map(m => ({ role: m.role, content: m.content })), { role: 'user', content }]
          : [...messages.map(m => ({ role: m.role, content: m.content })), { role: 'user', content }]

        const url = getProviderUrl(provider, model, apiKey)
        const headers = { ...getAuthHeader(provider, apiKey), 'Content-Type': 'application/json' }
        const body = getProviderBody(provider, allMessages, model)

        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: abortRef.current.signal,
        })

        if (!res.ok) {
          throw new Error(`API error: ${res.status}`)
        }

        const data = await res.json() as Record<string, unknown>
        let text = ''

        if (provider === 'gemini') {
          const candidates = data.candidates as unknown[] | undefined
          const firstCandidate = candidates?.[0] as Record<string, unknown> | undefined
          const candidateContent = firstCandidate?.content as Record<string, unknown> | undefined
          const parts = candidateContent?.parts as unknown[] | undefined
          text = parts?.[0] as string ?? ''
        } else {
          const choices = data.choices as unknown[] | undefined
          const firstChoice = choices?.[0] as Record<string, unknown> | undefined
          const message = firstChoice?.message as Record<string, unknown> | undefined
          text = message?.content as string ?? ''
        }

        const assistantMsg: ChatMessage = { role: 'assistant', content: text, timestamp: Date.now() }
        setMessages((prev) => [...prev, assistantMsg])
      } else {
        // The proxy handles requests that use an Anthropic key or the free Groq option.
        const allMessages = systemPrompt
          ? [{ role: 'system' as const, content: systemPrompt }, ...messages.map(m => ({ role: m.role, content: m.content })), { role: 'user' as const, content }]
          : [...messages.map(m => ({ role: m.role, content: m.content })), { role: 'user' as const, content }]

        const proxyBody = apiKey
          ? { messages: allMessages, provider, model, userKey: apiKey }
          : { messages: allMessages }

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(proxyBody),
          signal: abortRef.current.signal,
        })

        if (!res.ok) {
          const err = await res.json()
          throw new Error(err.message || 'Request failed')
        }

        const reader = res.body?.getReader()
        if (!reader) throw new Error('No response body')

        let assistantContent = ''
        const decoder = new TextDecoder()

        const assistantMsg: ChatMessage = { role: 'assistant', content: '', timestamp: Date.now() }
        setMessages((prev) => [...prev, assistantMsg])

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const chunk = decoder.decode(value)
          assistantContent += chunk
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1] = { ...assistantMsg, content: assistantContent }
            return updated
          })
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      const errorMsg = err instanceof Error ? err.message : 'Unknown error'
      const assistantMsg: ChatMessage = { role: 'assistant', content: `Error: ${errorMsg}`, timestamp: Date.now() }
      setMessages((prev) => [...prev, assistantMsg])
    } finally {
      setLoading(false)
    }
  }

  function clearMessages() {
    setMessages([])
  }

  function abort() {
    abortRef.current?.abort()
    setLoading(false)
  }

  return { messages, sendMessage, clearMessages, loading, abort }
}
