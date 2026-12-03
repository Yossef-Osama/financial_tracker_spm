# Folio Financial Tracker

Folio opens directly to a dashboard for net balance, income, expenses, and recent transactions. You can add, edit, delete, and search transactions and review your spending by category.

## Run locally

Use Node.js 22.12 or newer and npm. From the repository root, run:

```sh
npm ci
npm run dev
```

Open [the dashboard](http://127.0.0.1:5173). Vite proxies `/api` requests to Express at `http://127.0.0.1:3001`. Set `PORT` before starting development to change the Express port.

To serve the built dashboard and API from one process, run `npm run build` followed by `npm start`. Open `http://127.0.0.1:3001` or the port you configured.

## Project layout

- `frontend/` contains the React and Vite dashboard.
- `backend/` contains the Express API and its local JSON data store.

The tracker uses USD and stores amounts in integer cents. On first use, the API creates `backend/data/transactions.json` with example transactions. Use **Clear sample data** in the app to remove those examples. Your entries persist across restarts, and Git ignores the data folder. Set `TRACKER_DATA_FILE` to use a different data file.

The server binds to `127.0.0.1` for single-user local use.
