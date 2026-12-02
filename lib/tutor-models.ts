import type { Provider } from './types'

// The first entry is the default. Choose a fast, lower-cost option there.
export const TUTOR_MODELS = {
  anthropic: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2'],
  gemini: ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-4-neon', 'gemini-4-carbon'],
  openai: ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol', 'gpt-6.2-astra'],
  xai: ['grok-4.7'],
  groq: ['qwen/qwen3.8-27b'],
} satisfies Record<Provider, readonly [string, ...string[]]>

export const FREE_TUTOR_MODEL = TUTOR_MODELS.groq[0]

export function tutorModel(provider: Provider, saved?: string): string {
  const models: readonly string[] = TUTOR_MODELS[provider]
  return saved && models.includes(saved) ? saved : models[0]
}

type TutorMessage = { role: string; content: string }

export function tutorRequestBody(provider: string, messages: TutorMessage[], model: string) {
  switch (provider) {
    case 'openai':
      return {
        model, messages, max_completion_tokens: 4096,
        reasoning_effort: model === 'gpt-6-luna' || model === 'gpt-6.1-terra' ? 'none' : 'low',
      }
    case 'xai':
      return { model, messages, max_tokens: 4096, reasoning_effort: 'low' }
    case 'gemini': {
      const system = messages.filter(m => m.role === 'system')
      return {
        ...(system.length && { systemInstruction: { parts: system.map(m => ({ text: m.content })) } }),
        contents: messages.filter(m => m.role !== 'system')
          .map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { thinkingConfig: { thinkingLevel: 'LOW' } },
      }
    }
    default:
      return { model, messages }
  }
}

export function tutorResponseText(provider: string, data: unknown): string {
  if (provider === 'gemini') {
    const result = data as { candidates?: { content?: { parts?: { text?: unknown; thought?: boolean }[] } }[] }
    return result.candidates?.[0]?.content?.parts
      ?.filter(part => !part.thought && typeof part.text === 'string')
      .map(part => part.text)
      .join('') ?? ''
  }
  const result = data as { choices?: { message?: { content?: unknown } }[] }
  const content = result.choices?.[0]?.message?.content
  return typeof content === 'string' ? content : ''
}
