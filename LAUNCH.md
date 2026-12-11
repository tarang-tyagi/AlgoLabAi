# Launch checklist

Items are split by what code can do and what only a person can do. Nothing here is marked complete unless it is verifiably done.

## Implemented in code

- [x] Favicon file `public/favicon.svg`, referenced in `index.html`. Replace if a different mark is wanted.
- [x] Page titles, meta description, theme colour, and basic social metadata in `index.html`.
- [x] `/privacy` and `/terms` routes exist with draft text and a visible draft banner.
- [x] No "made with" badge, template branding, or default Vite icon.
- [x] Demo data is labelled illustrative wherever it appears.
- [x] Unsupported capabilities (profile editing, account deletion, dark mode) are not offered as working features.

## Requires external action or human review (all open)

- [ ] Connect a custom domain and verify DNS and HTTPS. Not done, not claimed.
- [ ] Add a social preview image if wanted, then add `og:image` and set an absolute `og:url`.
- [ ] Legal review and completion of the privacy policy. Fill every "Needs verification" line.
- [ ] Legal review and completion of the terms and conditions.
- [ ] Decide the operator identity and a genuine contact method, then add them to the legal pages and footer.
- [ ] Implement and verify the backend contract in README, then set `VITE_DATA_MODE=api` and `VITE_API_BASE_URL` for production.
- [ ] Confirm the engine's execution timing convention and supported timeframes match `src/utils/constants.ts`.
- [ ] Verify real authentication, session expiry handling, and CORS or same-origin cookie setup.
- [ ] Run `npm install`, `npm run typecheck`, `npm test`, and `npm run build` and fix any failures.
- [ ] Manual accessibility and responsive pass at 375, 768, and 1440 px, including keyboard-only use.
- [ ] Confirm no demo data is reachable in the production build configuration.
- [ ] Final deployment checks on the live domain.
