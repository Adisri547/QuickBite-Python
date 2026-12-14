# QuickBite Python

A local food-ordering demo with a **Python / FastAPI** backend, **MongoDB** for data, and the original **React** storefront and admin dashboard.

The Python source is in the `backend/` folder. The React source is in `frontend/`.

## Start on Windows

Double-click **Start QuickBite.cmd**. Keep the terminal window open while using the app. It opens the site after the API and MongoDB are ready. You can also visit [QuickBite](http://127.0.0.1:8000) directly or open the [Python API documentation](http://127.0.0.1:8000/docs).

A fresh clone needs Python 3.10 or newer and Node.js 20.19+ or 22.12+ with npm. The launcher sets up the Python environment and builds the React app on first run.

MongoDB must already be running. QuickBite connects to the existing Windows service at `127.0.0.1:27017`. On the first run it seeds a separate `quickbite_python` database with 48 dishes, 12 categories, and 8 kitchens. Your MERN accounts and orders stay in their existing database.

## Demo sign-in

| Role | Email | Password |
| --- | --- | --- |
| Customer | customer@quickbite.test | QuickBite2026! |
| Administrator | admin@quickbite.test | QuickBite2026! |

Create a new customer from the sign-up page if you want to try the complete account flow. These accounts and payments are for local testing.

## Developer commands

Run these commands from this folder in PowerShell.

```powershell
.\.venv\Scripts\python.exe run.py
```

Pass `--port 8001` if port 8000 is occupied. To work on the React source with hot reload, keep Python running on port 8000 and run:

```powershell
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

To refresh the frontend served by Python after making changes:

```powershell
npm.cmd --prefix frontend run build
```

## Configuration

- `QUICKBITE_MONGODB_URI` overrides the default MongoDB connection. Set `QUICKBITE_MONGODB_DATABASE` to choose a separate database name.
- `QUICKBITE_DEMO_ACCOUNTS=false` skips both demo accounts when initializing a fresh database. Start the supplied demo with its default settings to use the demo administrator.
- Checkout supports cash on delivery and simulated payments. Customer order pages and the dashboard refresh periodically.
- Password reset email needs `SMTP_HOST` and `SMTP_FROM`. You can also set `SMTP_PORT` (default 587), `SMTP_USER`, `SMTP_PASS`, and `QUICKBITE_PUBLIC_URL` for the reset link. Support messages appear in the admin inbox. Set `SUPPORT_INBOX` to forward them by email when SMTP is configured.
