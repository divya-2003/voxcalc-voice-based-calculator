# VoiceCalc — Voice-Activated Smart Calculator

VoiceCalc is a web-based calculator designed to let users enter mathematical expressions by speaking or typing. It combines voice input with a traditional keypad and keeps a calculation history for convenient recall.

**Live app:** [voxcalc.lovable.app](https://voxcalc.lovable.app)

## Features

- **Voice input:** Speak mathematical expressions when browser speech recognition is supported and microphone permission is granted.
- **Typed calculations:** Enter expressions using the on-screen keypad or keyboard.
- **Speech commands:** Use supported voice commands for actions such as evaluating an expression, clearing the input, backspacing, or stopping voice input.
- **Calculation history:** Review and recall previous calculations.
- **Account and sync integration:** The project includes authentication and Supabase-backed history-sync integration.
- **Additional sections:** The interface includes sections for word problems, finance, voice commands, tools, and help.
- **Responsive web interface:** Built with React and TypeScript.

> Voice recognition availability depends on the browser, device, and microphone permissions. Exact behavior may vary by environment.

## Tech stack

- React and TypeScript
- Vite with TanStack Start / Router
- Tailwind CSS and shadcn/Radix UI components
- Supabase client integration
- Vitest and ESLint for testing and code quality

## Run locally

### Requirements

- Node.js (a current LTS version is recommended)
- npm or Bun

### Setup

1. Clone this repository:

   ```bash
   git clone https://github.com/divya-2003/voxcalc.git
   cd voxcalc
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

   Or, if you use Bun:

   ```bash
   bun install
   ```

3. Create a local `.env` file using `.env.example` as a reference and fill in the appropriate Supabase project configuration. Do not commit `.env`.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Or use `bun run dev` with Bun.

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build the application |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run ESLint |
| `npm run test` | Run the test suite |

## Environment configuration

See [`.env.example`](./.env.example) for the required variable names. Use your own project values. Client-side Supabase publishable keys are intended for browser use, but access must still be secured with appropriate Supabase Row Level Security policies. Never put service-role keys, private API keys, passwords, or other privileged credentials in client-side variables or a public repository.

## Project structure

- `src/routes/` — application pages and routing
- `src/components/` — reusable UI components
- `src/hooks/` — React hooks, including speech recognition
- `src/lib/` — calculation, speech parsing, history, and sync utilities
- `public/` — app icons and web app metadata
- `supabase/` — Supabase-related project configuration

## Security and privacy

- Keep local environment files and credentials out of version control.
- Review Supabase Row Level Security policies before enabling public use.
- Do not store sensitive information in calculation history unless the application is designed to protect it appropriately.
- Check dependencies and run tests before deploying changes.

## Author

**Divya Sai**  
Portfolio project — voice interaction, frontend development, and application integration.

## Built with Lovable

This project was initially built with [Lovable](https://lovable.dev). The live project can be explored at [voxcalc.lovable.app](https://voxcalc.lovable.app).
