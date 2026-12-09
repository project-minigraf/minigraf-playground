import { FREE_TUTOR_MODEL, TUTOR_MODELS, tutorModel, tutorRequestBody, tutorResponseText } from '@/lib/tutor-models'

const messages = [
  { role: 'system', content: 'Teach Datalog.' },
  { role: 'user', content: 'What is a fact?' },
  { role: 'assistant', content: 'A statement about a graph.' },
]

test('uses the appropriate budget and reasoning mode for current OpenAI models', () => {
  for (const model of TUTOR_MODELS.openai) {
    const body = tutorRequestBody('openai', messages, model)
    expect(body).not.toHaveProperty('max_tokens')
    expect(body).toMatchObject({ model, messages, max_completion_tokens: 4096 })
  }
  expect(tutorRequestBody('openai', messages, 'gpt-6-luna')).toHaveProperty('reasoning_effort', 'none')
  expect(tutorRequestBody('openai', messages, 'gpt-6.2-sol')).toHaveProperty('reasoning_effort', 'low')
})

test('sends Gemini system instructions separately from chat turns', () => {
  expect(tutorRequestBody('gemini', messages, tutorModel('gemini'))).toEqual({
    systemInstruction: { parts: [{ text: 'Teach Datalog.' }] },
    contents: [
      { role: 'user', parts: [{ text: 'What is a fact?' }] },
      { role: 'model', parts: [{ text: 'A statement about a graph.' }] },
    ],
    generationConfig: { thinkingConfig: { thinkingLevel: 'LOW' } },
  })
})

test('reads all visible Gemini text parts without revealing thoughts', () => {
  expect(tutorResponseText('gemini', { candidates: [{ content: { parts: [
    { text: 'private', thought: true },
    { text: 'First' },
    { text: ' second' },
    { functionCall: {} },
  ] } }] })).toBe('First second')
  expect(tutorResponseText('gemini', {})).toBe('')
})

test('reads a Chat Completions response and requests low reasoning on Grok', () => {
  expect(tutorResponseText('xai', { choices: [{ message: { content: 'Answer', reasoning_content: 'private' } }] })).toBe('Answer')
  expect(tutorRequestBody('xai', messages, tutorModel('xai'))).toEqual({
    model: 'grok-4.7', messages, max_tokens: 4096, reasoning_effort: 'low',
  })
})

test('keeps a supported model or replaces unsupported selections without changing providers', () => {
  expect(tutorModel('anthropic', 'claude-opus-5-5')).toBe('claude-opus-5-5')
  expect(tutorModel('openai', 'gpt-4.1-mini')).toBe('gpt-6-luna')
  expect(tutorModel('gemini', 'gpt-6.2-astra')).toBe('gemini-4-hydrogen')
  expect(tutorModel('groq', 'qwen/qwen3.6-27b')).toBe(FREE_TUTOR_MODEL)
})
