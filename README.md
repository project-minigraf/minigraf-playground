# Minigraf Playground

An interactive, browser-based tutorial for [Minigraf](https://github.com/project-minigraf/minigraf) —
a tiny embedded graph database with Datalog querying and bi-temporal time travel.

**[Open the Playground →](https://minigraf-playground.vercel.app)**

## What's inside

Five tutorials cover basic queries, recursion, negation, and queries about past data:

- **Basic Datalog** — facts, rules, and simple graph queries
- **Marketplace** — multi-hop paths and recursive reachability
- **Org Chart** — hierarchies, recursive ancestry, and negation
- **Sports League** — bi-temporal contracts, transfer chains, and aggregates
- **City Transit** — timetable queries, reachability under constraints, and negation

In **Sandbox**, write facts and rules in a graph saved in your browser. You can ask the tutor for help.

The AI tutor can answer questions about each tutorial and explain your results. Use your own API key or the free Groq option.

**Visualize ↗** next to Share opens the facts in your editor in the
[Minigraf time travel visualizer](https://project-minigraf.github.io/minigraf-visualizer/).
It replays your `transact`, `retract` and `rule` forms and shows how the graph changes
over transaction time and valid time. The Sports League tutorial is a good one to try.
The link puts the code after `#`, in the URL fragment. Browsers do not send fragments in HTTP requests.

## Privacy

Your API key never leaves your browser. All graph state and conversation history
are stored locally in IndexedDB. Nothing is sent to this app's servers.
