# Practice Plan

A weekly guitar practice plan with tick boxes: https://peter-j-duerden.github.io/practice-plan/

Plain HTML, CSS and JavaScript with no build step.

- **Phase 1:** Mon/Wed/Fri warm-up, Tone Toolkit, anchor song. Tue/Thu/Sat warm-up, project song. Sunday for fun.
- **Phase 2:** the same week with the Udemy Blues Lead course in place of the Tone Toolkit.
- Phase and songs carry forward to new weeks. Ticks and notes belong to their own week, so old weeks are a record.

The plan itself (blocks, times, song list) is in `app/plan.js`.

## Run, test and publish

```powershell
npm start    # http://localhost:4280
npm test
```

Pushing to `main` runs the tests and publishes the `app` folder to GitHub Pages.

The folder can also be hosted as an Azure Static Web App, which picks up its settings from
`app/staticwebapp.config.json`: `npx @azure/static-web-apps-cli deploy app --env production`.

## Where the data lives

Progress is in the browser's `localStorage`: nothing is sent to the server, and each device has its own copy.
**Save backup** and **Restore backup** move it between devices. Clearing the browser's site data deletes it, and Safari
can do that itself after a week without a visit unless the app is added to the home screen.

The site's address is public, but a visitor sees an empty plan, never your ticks or notes.
