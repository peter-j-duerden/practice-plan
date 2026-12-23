# Practice Plan

A weekly guitar practice plan with tick boxes: https://peter-j-duerden.github.io/practice-plan/

That address is the page in `redirect/`, which forwards to the app at https://salmon-flower-0f927300f.4.azurestaticapps.net

Plain HTML, CSS and JavaScript with no build step.

- **Plan:** Mon/Wed/Fri warm-up, Tone Toolkit (Blues Lead course in Phase 2), anchor song. Tue/Thu/Sat warm-up, Justin
  Guitar lesson, project song. Sunday for fun. Add your own items to any day, and run a day with the session timer.
- **Lessons:** a checklist for each Justin Guitar module. The plan shows the next one to do.
- **Songs:** the Time Flies book and your own, each with a status, notes and a link.
- **Listen:** a tuner, a chord check and a one-minute changes counter, using the microphone. The sound stays on the device
  (`app/hearing.js`, tested on simulated strums from `tests/strings.js`).
- **Metronome:** with tap tempo, and a log of the speeds reached.
- **Progress:** a weekly target, weeks in a row, practice time and a calendar.

The plan itself (blocks, times, song list) is in `app/plan.js`.

## Run, test and publish

```powershell
npm start    # http://localhost:4280, without accounts unless the API and its settings are present
npm test
```

Pushing to `main` runs the tests and publishes to Azure Static Web Apps, using the `AZURE_STATIC_WEB_APPS_API_TOKEN` secret.

## Accounts and data

- `app/` is the site. It saves to the browser first and works signed out or offline.
- `api/` is one function, `/api/plan`, which reads and saves the signed-in person's plan. Only the Microsoft accounts in
  the `ALLOWED_USERS` setting may use it. A save made over a newer one is refused, and `app/sync.js` merges and retries.
- `infra/main.bicep` creates the site (Free plan) and the Cosmos DB account (free tier, capped at the free throughput):

```powershell
az group create --name practice-plan --location uksouth --subscription <name>
az deployment group create --resource-group practice-plan --subscription <name> --template-file infra/main.bicep --parameters allowedUsers=<email>
```
