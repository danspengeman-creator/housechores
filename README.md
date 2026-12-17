# Spengeman House Chores

Shared weekly chore board for Dan and Michelle. Live at https://danspengeman-creator.github.io/housechores/

- `index.html` is the whole app (chores are the `CHORES` list near the top of the script)
- `Code.gs` is the Google Apps Script backend; data lives in a Google Sheet (tabs `Log` and `Meta`)
- Weeks run Monday to Sunday and reset automatically at 11 PM Sunday (phone local time). There is no manual reset. Which week a check off belongs to comes from its timestamp.

## Sync setup (one time)

1. Create a new Google Sheet named "House Chores".
2. Extensions > Apps Script. Replace everything in Code.gs with this repo's `Code.gs`. Save.
3. Deploy > New deployment > type Web app. Execute as: Me. Who has access: Anyone. Deploy and allow permissions.
4. Copy the Web app URL (ends in `/exec`) into `SCRIPT_URL` in `index.html`.

Any later change to `Code.gs` needs a brand new deployment (not a new version), and the new URL goes into `SCRIPT_URL`.
