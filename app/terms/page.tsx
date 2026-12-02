export const metadata = { title: 'Terms & Conditions — Minigraf Playground' }

export default function TermsPage() {
  return (
    <main className="max-w-2xl mx-auto py-16 px-6 text-gray-300 space-y-8">
      <h1 className="text-2xl font-bold text-white">Terms &amp; Conditions</h1>
      <p className="text-sm text-gray-500">Last updated: December 2026</p>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">What is saved in your browser</h2>
        <p>The Playground saves the following in your browser&apos;s IndexedDB:</p>
        <ul className="list-disc list-inside space-y-1 text-sm">
          <li>Your API keys for Anthropic, OpenAI, Google, xAI, and Groq</li>
          <li>Your graph state (Datalog facts and rules you have asserted)</li>
          <li>Your lesson progress</li>
          <li>Your chat history with the AI tutor</li>
          <li>Your provider and model preferences</li>
        </ul>
        <p className="text-sm">Clearing browser storage or using a different browser resets all of the above.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">What the tutor sends</h2>
        <p className="text-sm">Tutor requests can include your current message, earlier messages, queries, and lesson context. The browser sends requests that use an OpenAI, Google, or xAI key directly to that provider. Requests that use an Anthropic key go through the Playground server, which sends the key and request to Anthropic.</p>
        <p className="text-sm">The free Groq option sends requests to Groq through the Playground server and does not need your own key. The server uses a cookie that lasts up to seven days to track the free quota. If you save a Groq key, the tutor currently sends it to the Playground server in a request header.</p>
        <p className="text-sm">Each provider processes this data under their own privacy policy:</p>
        <ul className="list-disc list-inside space-y-1 text-sm">
          <li><a href="https://www.anthropic.com/legal/privacy" className="text-blue-400 underline" target="_blank" rel="noopener noreferrer">Anthropic Privacy Policy</a></li>
          <li><a href="https://openai.com/policies/privacy-policy" className="text-blue-400 underline" target="_blank" rel="noopener noreferrer">OpenAI Privacy Policy</a></li>
          <li><a href="https://policies.google.com/privacy" className="text-blue-400 underline" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a></li>
          <li><a href="https://x.ai/legal/privacy-policy" className="text-blue-400 underline" target="_blank" rel="noopener noreferrer">xAI Privacy Policy</a></li>
          <li><a href="https://groq.com/privacy-policy/" className="text-blue-400 underline" target="_blank" rel="noopener noreferrer">Groq Privacy Policy</a></li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">Disclaimer</h2>
        <p className="text-sm">Minigraf Playground is provided as-is, without warranty of any kind. It is an educational tool and is not intended for production use. Use at your own risk.</p>
      </section>
    </main>
  )
}
