# Backend

## Google authentication setup

Create an OAuth 2.0 **Web application** client in Google Cloud Console. Add these
authorized JavaScript origins:

- `http://localhost:5173`
- `https://evangadiforum.zelalem.tech`

Set `GOOGLE_CLIENT_ID` in the backend environment to the Web client ID. The
frontend must use the same value through `VITE_GOOGLE_CLIENT_ID`. Do not put a
Google client secret or private credential in the frontend.

Before starting the application on an existing database, apply the incremental
migration manually with MySQL:

```sql
SOURCE backend/db/migrations/002_add_google_authentication.sql;
```

The application does not execute production migrations automatically. Back up
the database and review the migration before applying it.

To safely check that local frontend and backend Google Client IDs match without
printing either value, run this from `backend/`:

```sh
npm run check:google-auth-config
```
