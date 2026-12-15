# Folio Financial Tracker

Folio opens directly to a dashboard for net balance, income, expenses, and recent transactions. You can add, edit, delete, and search transactions, review spending by category, and track savings goals.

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

Open **Savings goals** to create a goal with a target amount and an optional target date. Use **Add money** on a goal to record a contribution and update its progress. Contribution history records each amount and when it was added. Goals and contributions are stored in `backend/data/savings-goals.json`. If `TRACKER_DATA_FILE` is set, the goals file uses that path with `.savings-goals.json` appended.

## Categories

Folio starts with default categories that are available from first use:

- **Expense:** Food & Drinks, Transportation, Shopping, Bills & Utilities, Entertainment
- **Income:** Salary, Allowance, Freelance, Gifts, Others

When you record a transaction, the category list shows only the categories for the type you chose. Open **Categories** to see both lists. Default categories are marked **Default** and can't be renamed or deleted; the API answers `403` to any attempt.

To add your own category, open Categories, click Add category, pick Expense or Income and type a name. Spaces at the start and end are removed. The name must be 1 to 30 characters and can't be the same as another category of the same type (upper and lower case count as the same). The new category shows up in the list and in the add forms right away. The API endpoint is POST /api/categories with a name and a type. It returns 201 with the saved category, or 400 with a message if the name is not valid, and in that case nothing is saved.

`backend/src/categories.js` is the single source of truth for the default list. On first use the API creates `backend/data/categories.json` (or the `TRACKER_DATA_FILE` path with `.categories.json` appended) and restores any default that goes missing. Expenses and transactions use the same category names. Older transactions with a mapped category name, such as `Food & dining`, are migrated on read. Older categories without a mapping remain visible and require a current category when edited.

## Tests

Run `npm test` from the repository root to run the backend tests with the Node.js test runner.

The server binds to `127.0.0.1` for single-user local use.
