# Security Policy

## Supported version

Security fixes should target the current version on the default `main` branch.

## Reporting a vulnerability

Please do not publish exploitable details, credentials, API keys, personal data, or steps that could compromise users in a public issue.

Instead, contact the repository owner privately through GitHub's available contact options and include:
- A concise description of the issue and its potential impact
- Steps to reproduce the issue in a safe test environment
- Any relevant logs or screenshots with secrets and personal information removed

Please allow reasonable time for investigation and remediation before public disclosure.

## Security expectations

- Never commit real API keys, access tokens, passwords, or local `.env` files.
- Keep Gemini API credentials on the server; do not expose them in browser-delivered code.
- Apply user-scoped access controls to synced history, preferences, and finance records.
- Validate uploaded files and inputs on the server, enforce reasonable size limits, and avoid logging sensitive content.
- Preserve the safe expression parser; do not evaluate user expressions with JavaScript `eval` or `new Function`.
- Rotate any credential that may have been committed or exposed. Removing it from the latest commit does not remove it from Git history.
