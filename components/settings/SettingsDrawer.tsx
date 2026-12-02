'use client'
import { useState, useEffect, useCallback } from 'react'
import { getSessionPrefs, setSessionPrefs, getApiKey, setApiKey, clearApiKey } from '@/lib/storage'
import type { Provider } from '@/lib/types'

const PROVIDERS: { id: Provider; name: string }[] = [
  { id: 'anthropic', name: 'Anthropic Claude' },
  { id: 'gemini', name: 'Google Gemini' },
  { id: 'openai', name: 'OpenAI' },
  { id: 'xai', name: 'xAI Grok' },
  { id: 'groq', name: 'Groq (free)' },
]

const MODELS: Record<Provider, string[]> = {
  anthropic: ['claude-haiku-4-5', 'claude-sonnet-4-6'],
  gemini: ['gemini-2.5-flash', 'gemini-2.5-pro'],
  openai: ['gpt-4.1-nano', 'gpt-4.1-mini', 'gpt-4.1'],
  xai: ['grok-3-mini', 'grok-3'],
  groq: ['qwen/qwen3.6-27b'],
}

interface SettingsDrawerProps {
  onClose: () => void
}

export function SettingsDrawer({ onClose }: SettingsDrawerProps) {
  const [provider, setProvider] = useState<Provider>('groq')
  const [model, setModel] = useState('')
  const [apiKey, setApiKeyState] = useState('')
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'failed' | 'unreachable'>('idle')
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (loaded) return
    getSessionPrefs().then((prefs) => {
      const p = prefs?.provider || 'groq'
      setProvider(p)
      setModel(prefs?.model || MODELS[p][0])
      return getApiKey(p)
    }).then((key) => {
      setApiKeyState(key || '')
      setLoaded(true)
    })
  }, [])

  const handleProviderChange = useCallback((p: Provider) => {
    setProvider(p)
    setModel(MODELS[p][0])
    setTestStatus('idle')
    getApiKey(p).then((key) => {
      setApiKeyState(key || '')
    })
  }, [])

  const handleTestConnection = useCallback(async () => {
    if (!apiKey) return
    setTestStatus('testing')
    try {
      let res: Response
      switch (provider) {
        case 'anthropic':
          // Anthropic's API does not support browser CORS; verify key via server-side proxy
          res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ test: true, provider: 'anthropic', userKey: apiKey }),
          })
          break
        case 'openai':
          res = await fetch('https://api.openai.com/v1/models', {
            headers: { 'Authorization': `Bearer ${apiKey}` },
          })
          break
        case 'gemini':
          // Key in query string avoids custom auth header → no CORS preflight
          res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`)
          break
        case 'xai':
          res = await fetch('https://api.x.ai/v1/models', {
            headers: { 'Authorization': `Bearer ${apiKey}` },
          })
          break
        default:
          res = new Response(null, { status: 400 })
      }
      // 401/403 = provider explicitly rejected the key; anything else = key reached the API
      setTestStatus(res.status === 401 || res.status === 403 ? 'failed' : 'success')
    } catch {
      // fetch throws TypeError on network error; CORS blocks are indistinguishable from network errors in JS
      setTestStatus('unreachable')
    }
  }, [apiKey, provider])

  const handleClear = useCallback(async () => {
    await clearApiKey(provider)
    setApiKeyState('')
    setTestStatus('idle')
    // Reset to groq when clearing key - no key = no paid provider
    setProvider('groq')
    setModel(MODELS['groq'][0])
    await setSessionPrefs({ provider: 'groq', model: MODELS['groq'][0], mode: undefined })
  }, [provider])

  const handleSave = useCallback(async () => {
    if (apiKey) {
      await setApiKey(provider, apiKey)
    }
    await setSessionPrefs({ provider, model, mode: undefined })
    onClose()
  }, [provider, model, apiKey, onClose])

  return (
    <div className="fixed inset-y-0 right-0 w-80 bg-gray-900 border-l border-gray-800 p-4 overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-white">Settings</h2>
        <button onClick={onClose} className="text-gray-500 hover:text-white">✕</button>
      </div>

      <div className="mb-4 p-3 bg-blue-900/30 border border-blue-800 rounded text-blue-200 text-sm">
        {provider === 'anthropic'
          ? 'The Playground saves your Anthropic key in this browser and sends it through the Playground server to Anthropic for tutor requests and connection tests.'
          : provider === 'groq'
            ? 'The free Groq option does not need a personal key. If you save one, tutor requests currently send it to the Playground server.'
            : `The Playground saves your key in this browser. Requests that use it go directly to ${PROVIDERS.find(p => p.id === provider)?.name}.`
        }
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm text-gray-400 mb-1">Provider</label>
          <select
            value={provider}
            onChange={(e) => handleProviderChange(e.target.value as Provider)}
            className="w-full bg-gray-800 text-white border border-gray-700 rounded px-3 py-2"
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">Model</label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full bg-gray-800 text-white border border-gray-700 rounded px-3 py-2"
          >
            {MODELS[provider].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">API Key</label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKeyState(e.target.value)}
            placeholder="sk-..."
            className="w-full bg-gray-800 text-white border border-gray-700 rounded px-3 py-2"
          />
        </div>

        <div className="flex gap-2">
          <button
            onClick={handleTestConnection}
            disabled={!apiKey || testStatus === 'testing'}
            className="flex-1 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white rounded px-3 py-2 text-sm"
          >
            {testStatus === 'testing' ? 'Testing...' : 'Test Connection'}
          </button>
          <button
            onClick={handleClear}
            disabled={!apiKey}
            className="bg-red-900/50 hover:bg-red-900 disabled:opacity-50 text-red-300 rounded px-3 py-2 text-sm"
          >
            Clear
          </button>
        </div>

        {testStatus === 'success' && <div className="text-green-400 text-sm">✓ Connected</div>}
        {testStatus === 'failed' && <div className="text-red-400 text-sm">✗ Key rejected by provider</div>}
        {testStatus === 'unreachable' && <div className="text-amber-300 text-sm">⚠ Could not reach provider — check your network connection</div>}

        <button
          onClick={handleSave}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded px-3 py-2 font-medium"
        >
          Save & Close
        </button>
      </div>
    </div>
  )
}