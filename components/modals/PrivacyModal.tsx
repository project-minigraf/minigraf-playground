'use client'
import { useEffect, useState } from 'react'

const STORAGE_KEY = 'privacy-accepted'

export function PrivacyModal() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!localStorage.getItem(STORAGE_KEY)) setOpen(true)
  }, [])

  function accept() {
    localStorage.setItem(STORAGE_KEY, '1')
    setOpen(false)
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="max-w-md w-full bg-gray-900 rounded-xl p-6 space-y-4 text-sm text-gray-300">
        <h2 className="text-lg font-semibold text-white">Before you start</h2>
        <p>
          The Playground saves API keys and chat history in this browser. Tutor
          requests can include earlier messages, queries, and lesson context.
        </p>
        <p>
          Requests with an OpenAI, Google, or xAI key go directly to that provider.
          Anthropic keys and requests go through the Playground server. The free
          Groq option also uses the server and needs no personal key. If you save a
          Groq key, tutor requests currently send it to the Playground server.
        </p>
        <p>
          Each provider processes your data under their own privacy policy.
        </p>
        <p>
          By continuing you acknowledge this. Read our{' '}
          <a href="/terms" className="text-blue-400 underline" target="_blank">
            Terms &amp; Conditions
          </a>{' '}
          for full details.
        </p>
        <button
          onClick={accept}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg py-2 font-medium transition-colors"
        >
          I understand — let me in
        </button>
      </div>
    </div>
  )
}