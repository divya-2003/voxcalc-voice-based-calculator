# VoxCalc — Voice-Activated Smart Calculator

VoxCalc is a responsive, voice-first calculator built with React and TypeScript. It combines a traditional calculator with speech input, a safe expression parser, calculation history, optional account-based sync, and additional tools for math, word problems, and finance.

**Try the live app:** https://voxcalc.lovable.app

## Highlights

- **Voice-first calculations:** Speak expressions using browser speech recognition where supported. The microphone is user-activated; browser/device permissions and compatibility affect availability.
- **Keyboard and keypad input:** Enter calculations by voice, keyboard, or on-screen keys.
- **Safe math evaluation:** Uses a dedicated expression parser rather than JavaScript `eval` or `new Function`.
- **Calculation history:** Review and reuse previous calculations.
- **Optional cross-device sync:** Signed-in users can sync history and calculator preferences; local history remains available when signed out.
- **Math tools:** Includes utilities for symbolic math, matrices, and unit conversion.
- **Word-problem assistance:** Deterministic parsing handles supported arithmetic and shopping-style problems first; AI assistance is available for cases that need it.
- **Finance tools:** Includes finance-related workflows and extraction features.
- **Responsive interface:** Designed for desktop and mobile layouts.

## Live app and technology

The app is built with React, TypeScript, Vite, TanStack Start/Router, Tailwind CSS, and Radix/shadcn-style UI components. It uses a safe in-project calculator parser, browser speech capabilities, and integrations for authentication/cloud sync and server-side Gemini AI features.

## Run locally

### Prerequisites

- Node.js LTS
- npm (or Bun)

### Setup

```bash
git clone https://github.com/divya-2003/voxcalc-voice-based-calculator.git
cd voxcalc-voice-based-calculator
npm install
```

Create a local `.env` file based on `.env.example` and configure the secrets required by the features you want to run. At minimum, server-side AI features that use Gemini require `GEMINI_API_KEY`. Configure any authentication/cloud services according to the project's integration settings. **Never commit your real `.env` file.**

Start the development server:

```bash
npm run dev
```

The development script uses port 3000 by default.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build the production app |
| `npm run preview` | Preview the built app |
| `npm run lint` | Run ESLint |
| `npm run test` | Run the test suite |
| `npm run test:watch` | Run tests in watch mode |

## Project layout

- `src/routes/` — route-level pages and calculator views
- `src/components/` — reusable interface components
- `src/hooks/` — reusable hooks, including speech recognition and cloud sync
- `src/lib/calc/` — expression parsing, speech parsing, history, symbolic math, matrix, unit, and conversion utilities
- `src/lib/ai/` — server-side AI and word-problem workflows
- `src/integrations/` — authentication and cloud-service integrations
- `public/` — static assets and app metadata
- `supabase/` — project configuration where applicable

## Security and privacy

- Keep API keys, tokens, passwords, and local environment files out of Git.
- Gemini calls should use the server-side `GEMINI_API_KEY`; do not expose this secret through client-side `VITE_*` variables.
- Review authentication rules, row-level/user-scoped access controls, and cloud-sync policies before deployment.
- Treat calculation history and finance records as potentially sensitive. Collect and retain only what the app needs.
- The calculator parser is intentionally separate from JavaScript execution; preserve this design and do not replace it with `eval` or `new Function`.
- Run the test suite and lint checks before publishing changes.
- See [SECURITY.md](./SECURITY.md) for responsible disclosure guidance.

## Current limitations

Speech recognition support varies by browser and device. AI-powered features require valid server-side configuration and may be subject to provider quotas or availability. Authentication, cloud sync, and AI features may need deployment-specific configuration when running the project outside its hosted environment.

## Author

**Makineni Divya Sai**  
Portfolio project focused on voice interaction, frontend engineering, safe calculation logic, and application integration.

## Credits

This project is developed with [Lovable](https://lovable.dev).
