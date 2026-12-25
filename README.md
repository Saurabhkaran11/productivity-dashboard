# MyLife: Your Daily Dashboard

[![CI](https://github.com/Saurabhkaran11/productivity-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/Saurabhkaran11/productivity-dashboard/actions/workflows/ci.yml)

**One place for your money, tasks, work hours and daily plan.**

**Contents:** [Description](#description) · [Features](#features) · [Tech stack](#tech-stack) · [Design guide](#design-guide) · [Use cases](#use-cases) · [How to use it](#how-to-use-it) · [Demo account](#demo-account) · [Connect Google](#connect-google-optional) · [Email reports](#email-reports-optional) · [Account emails](#account-emails) · [Browser traffic](#browser-traffic-optional) · [Put it online](#put-it-online) · [Settings](#settings-reference) · [Security](#security) · [API](#api) · [Fix common problems](#fix-common-problems)

> **Tip:** commands are hidden to keep this page short. Click a line that starts with ▶ to open it.

## Description

MyLife is a web app that helps you keep track of your day. You write down what you spend, what you need to do, how long you worked and what is on your schedule. MyLife turns that into simple charts and reports.

- It is made for everyone, including children and older adults.
- It runs on your own computer, or online so other people can use it too.
- Each person has their own account and sees only their own data.

## Features

### Track your day

| Feature | What it does |
|---|---|
| **Dashboard** | Shows today's spending, work hours, tasks and agenda on one page |
| **Spending** | Saves your expenses by category and shows them by day, week, month or year |
| **To-Do List** | Saves tasks with a priority and a due date |
| **Work Tracker** | Records the hours you spend on each task and project |
| **Schedule** | Plans your day in time blocks and marks events that repeat |
| **Quick capture** | Adds an item from one short sentence, such as `$24 lunch` |
| **Browser traffic** | Shows administrators which browsers and devices people use to open the app |

### Share and save your data

| Feature | What it does |
|---|---|
| **Export** | Downloads your data as a PDF or Excel file |
| **Email reports** | Sends you a daily or weekly summary |
| **Google Sheets and Drive** | Copies your data to Sheets and saves backups in Drive |
| **Google Tasks** | Copies your to-dos to Google Tasks (one way: changes made in Google do not come back) |
| **My Google** | Shows your Gmail, Drive files, Sheets and Calendar in one place |

### Easy for everyone

| Feature | What it does |
|---|---|
| **Text size** | Makes all text bigger or smaller |
| **High contrast** | Makes text easier to see |
| **Dyslexia-friendly font** | Changes to a font that some people find easier to read |
| **Big buttons** | Makes buttons easier to press |
| **Reduce movement** | Turns off transitions |
| **Read aloud** | Reads the page to you |
| **Voice navigation** | Opens a page when you say its name, such as "Spending" |

## Tech stack

### Frontend (what you see)

- **React 18:** builds the pages
- **Vite 8:** runs and builds the frontend
- **Plain CSS:** all styles are in one file, `frontend/src/App.css`. There is no Tailwind, Sass or component library
- **CSS variables:** hold every theme color, so a theme is one short block of values
- **CSS Grid and Flexbox:** arrange the pages on wide and narrow screens
- **Hanken Grotesk:** the typeface, bundled with the app through Fontsource
- **Recharts:** the bar, line, area and donut charts. The ranked bars and the day timeline are plain HTML and CSS
- **lucide-react:** icons
- **axios:** talks to the backend

### Backend (what works behind the scenes)

| Technology | Used for |
|---|---|
| Python 3.12 | The main language |
| FastAPI | The API |
| Uvicorn | Running the server |
| pandas and openpyxl | Excel files |
| ReportLab | PDF files |
| requests | Talking to Google |

### Database (where data is saved)

| Technology | Used for |
|---|---|
| SQLite | The default. One file, no setup needed |
| PostgreSQL | A better choice when many people use the app |

### Sign-in and safety

| Technology | Used for |
|---|---|
| PBKDF2 | Storing passwords safely, never as plain text |
| HMAC-signed tokens | Keeping you signed in for 7 days |
| Google OAuth | "Continue with Google" sign-in |

### Hosting and testing

| Technology | Used for |
|---|---|
| Docker | Packing the whole app into one container |
| Terraform | Creating the AWS setup (tested with a simulated AWS, not yet used on a real account) |
| GitHub Actions | Checking every change automatically |

## Design guide

### Design style

- **Simple and calm:** inside the app there are no gradients, glow or 3D effects. The numbers come first
- **No blue or purple:** this is a design rule for pages, charts, themes and emails. The Google logo keeps its own colors
- **Easy to scan:** each page shows key figures, then charts, then the full list
- **One main color:** a soft, light orange on a light background, never a strong or dark orange. Red means overdue, high priority, an error or a delete
- **Day timeline:** the Dashboard and Schedule draw your day to scale, with a "Now" marker
- **Always light:** there are no dark themes or dark areas. Only text, thin lines and small icons may be dark, so they stay readable. Silver, Sunset, Forest, Honey and Candy are in Settings
- **First page tells a story:** before sign-in, scrolling moves one ordinary day along while the dashboard stays on screen. The whole page is one color, a soft orange, and its depth comes from light and solid 3D shapes. The code is in `Landing.jsx`, and the sign-in window is in `SignInDialog.jsx`
- **Demo and free trial:** the menu, first screen and footer link to a demo that works without an account. "Start free trial" opens sign-up. There is no billing or time limit yet, so do not add a trial length until the app enforces one
- **Simple words:** a button says what it does, such as "Save expense"

### Good to know before you change the design

- **Use the color variables.** Write `var(--accent)`, not `#ffb07d`. A fixed color will not follow the theme
- **Check every theme.** There are 6 themes, all light, plus high contrast (black on white). Normal text needs a contrast of at least 4.5 to 1
- **Use `rem` for text and spacing.** The text size setting does not change text set in `px`
- **Reuse the shared parts.** Page headers, panels, figures and ranked bars are in `components/ui.jsx`. The delete question is in `components/ConfirmDialog.jsx`
- **Keep Recharts out of `ui.jsx`.** The first page loads that file, so charts there would slow down sign-in. Use `DailyChart.jsx` for totals over time (bar, line or area), `DonutChart.jsx` for shares and `SeriesBars.jsx` for groups
- **The first page is always soft orange.** Its shades are set on `.story` in `App.css` and do not follow the chosen theme. High contrast replaces them
- **The first page has a still version.** People who turn movement off, and very short screens, see the same content without pinned scenes. Check both after a change
- **Keep the first page honest.** Its totals come from the `DAY` list in `Landing.jsx`, the dashboard on it is built from the app's own components, and its "Try the demo" box uses the same code as quick capture in the app
- **Keep the chart color order.** `--cat-1` to `--cat-8` are ordered so that neighbors look different to color-blind people
- **Give icon buttons a name.** Add an `aria-label` so screen readers can read them
- **Check small screens.** The menu becomes a drawer at 900px wide and below
- **Long date ranges:** the chart changes from days to months when the range is longer than about 3 months
- **Saved choices:** the theme and text size are saved in the browser, so they do not follow you to another device
- **One outside file:** the dyslexia-friendly font comes from a CDN (jsDelivr) and needs internet access
- **Browsers:** this design was tested in Chrome and Firefox on a Mac. Only an earlier version was tested in Safari. Test Safari and a real phone before a public launch

## Use cases

| Who | How MyLife helps |
|---|---|
| **Student** | Plan study time, track homework and watch pocket money |
| **Freelancer** | Record hours for each client and download a report |
| **Office worker** | See meetings, tasks and focus time on one page |
| **Family member** | See where the money goes each month |
| **Someone who finds small text or busy screens hard** | Use bigger text, high contrast, read aloud and voice navigation |
| **Developer** | Learn from a full app with React, FastAPI, Docker and Terraform |

## How to use it

### Step 1: Install what you need

| Tool | Version | Check that you have it |
|---|---|---|
| [Git](https://git-scm.com/) | Any recent version | `git --version` |
| [Python](https://www.python.org/) | 3.12 | `python3.12 --version` |
| [Node.js](https://nodejs.org/) | 22.12 or newer | `node --version` |

These steps are for macOS and Linux. On Windows, use WSL or [Docker](#any-server-with-docker).

### Step 2: Download the app

<details>
<summary>Show commands</summary>

```bash
git clone https://github.com/Saurabhkaran11/productivity-dashboard.git
cd productivity-dashboard
```

</details>

### Step 3: Set it up (only once)

<details>
<summary>Show commands</summary>

```bash
# Backend
cd backend
python3.12 -m venv venv
venv/bin/pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
cd ..
```

</details>

### Step 4: Start it

<details>
<summary>Show commands</summary>

```bash
./start.sh --prod
```

Open **http://localhost:8000** in your browser. To stop the app, press `Ctrl+C`.

</details>

<details>
<summary>Changing the code? Use developer mode</summary>

```bash
./start.sh
```

Open **http://localhost:3000**. The page updates when you save a file. The backend runs on port 8000.

After changing the frontend, rebuild it before you use `--prod` again:

```bash
cd frontend && npm run build
```

</details>

### Step 5: Create your account

Click **Create Account**, then enter your name, email and a password of at least 8 characters. Your data stays in a file on your computer.

### Step 6: Add your first items

Type in the bar at the top of the page and press **Enter**. MyLife works out where each item belongs.

| Type this | What it saves |
|---|---|
| `$24 lunch` | An expense |
| `task Review report tomorrow #high` | A high-priority task due tomorrow |
| `1.5h design review` | 1.5 hours of work |
| `meeting Team sync at 2pm` | An event at 2 PM |

You can also open any page and fill in its full form.

## Demo account

Want to look around first? The demo account is already full of sample data.

<details>
<summary>Show commands to create it</summary>

Do steps 1 to 3 above first. Then run this from the project folder:

```bash
(cd backend && venv/bin/python seed_demo.py)
./start.sh --prod
```

Run the first command again at any time to reset the demo with fresh dates. Other accounts are not changed.

</details>

| Email | Password |
|---|---|
| `demo@example.com` | `demo-mylife` |

| Page | What you will see |
|---|---|
| Dashboard | Today's spending, focus time, tasks, agenda and charts |
| Spending | 18 expenses in 8 categories over about 7 months |
| To-Do List | 8 tasks, some done and some open, with all three priorities |
| Work Tracker | 9 entries in 2 projects over two weeks |
| Schedule | 5 events today and 3 more in the next two days |
| Export | PDF and Excel files made from this data |

My Google and email reports are not part of the demo, because they need your own accounts.

> **Use the demo only on your own computer.** Everyone can read this password. The script stops if `DATABASE_URL` is set, but it cannot recognize an online site that uses SQLite.

## Connect Google (optional)

This turns on Google sign-in, Sheets, Drive, Gmail, Calendar and Tasks. It takes about 10 minutes, once.

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. Go to **APIs & Services → OAuth consent screen**. Choose **External** and add your email as a **Test user**.
3. Go to **APIs & Services → Library**. Turn on the Gmail, Drive, Sheets, Calendar and Tasks APIs.
4. Go to **Credentials → Create Credentials → OAuth client ID**. Choose **Web application**.
5. Add this redirect address: `http://localhost:8000/auth/google/callback`. If the app is online, use your own address instead.
6. Save the client ID and secret in `backend/.env`, then restart the app.
7. In MyLife, open **Settings** and connect the Google products you want.

<details>
<summary>Show the settings for step 6</summary>

Create the file:

```bash
cp backend/.env.example backend/.env
```

Then change these lines in `backend/.env`:

```bash
APP_SECRET=a-long-random-text
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
GOOGLE_REDIRECT_URI=http://localhost:8000/auth/google/callback
FRONTEND_URL=http://localhost:8000
```

Use `http://localhost:3000` for `FRONTEND_URL` in developer mode.

</details>

## Email reports (optional)

MyLife can send reports through Gmail (after you connect Google) or through your own email provider. For your own provider, open **Settings** and enter:

| Provider | Server | Port |
|---|---|---|
| Gmail | `smtp.gmail.com` | 587 (use an App Password) |
| Outlook | `smtp.office365.com` | 587 |
| Yahoo | `smtp.mail.yahoo.com` | 587 |

## Account emails

MyLife can confirm new email addresses and let people reset a forgotten password. **Set this up before real people sign up.** It needs one mail account that belongs to the site:

1. Get SMTP details from your email provider.
2. Add them to `backend/.env`, or to your hosting service:

   ```
   MAIL_HOST=smtp.example.com
   MAIL_PORT=587
   MAIL_USER=...
   MAIL_PASSWORD=...
   MAIL_FROM=MyLife <hello@example.com>
   FRONTEND_URL=https://your-site.example.com
   ```
3. Restart the app.

What changes when it is on:

- **New accounts** must enter an 8-digit code from their email before they can sign in.
- **Existing accounts** are signed out once, and get a code the next time they sign in. Accounts already linked to Google with the same email skip this.
- **Forgot password?** sends a link that works once, for 1 hour. A new password signs out every other device.

Without `MAIL_HOST`, sign-up works without a code and passwords cannot be reset. That is fine on your own computer, but not on a public site.

## Browser traffic (optional)

This page shows how many people open MyLife in Chrome, Safari, Firefox and other browsers. Only administrators can see it.

1. Create your MyLife account first. Without [account emails](#account-emails), sign-up does not check that an email is yours, so someone else could take an administrator email that has no account.
2. Add your email to `backend/.env`: `ADMIN_EMAILS=you@example.com`
3. Restart the app, then sign out and sign in again. **Browser traffic** appears in the menu.

Good to know:

- **A visit** is one time the app is opened. **A page view** is one page shown.
- **Private:** only daily totals are saved. MyLife does not save who visited or their IP address.
- **Not exact:** some browsers hide their name. Brave counts as Chrome, and an iPad often counts as a Mac.
- Counting starts when you install this version. Older visits are not included.

## Put it online

The whole app runs as one Docker container. Pick one option:

| Option | Good for | Difficulty |
|---|---|---|
| [Any server with Docker](#any-server-with-docker) | Your own server, Railway or Fly.io | Easy |
| [Render](#render) | Hosting from GitHub without managing a server | Easy |
| [AWS](#aws) | Many users, with a PostgreSQL database | Advanced |

> **Important:** SQLite keeps all data in the `/data` folder. Attach permanent storage there, or you will lose everything when the app is updated.

### Any server with Docker

<details>
<summary>Show commands</summary>

```bash
docker build -t mylife-dashboard .

docker run -d --name mylife \
  -p 8000:8000 \
  -e APP_SECRET='a-long-random-text' \
  -e CORS_ORIGINS='https://your-domain.com' \
  -e FRONTEND_URL='https://your-domain.com' \
  -v mylife_data:/data \
  mylife-dashboard
```

To try it on your own computer, run `docker compose up -d` and open http://localhost:8000. Change `APP_SECRET` in `docker-compose.yml` before you put it online.

</details>

### Render

1. Copy this project to your GitHub account.
2. In Render, create a **Web Service** from it. Render finds the `Dockerfile` by itself.
3. Add a **Persistent Disk** at `/data`. This needs a paid service: free Render services cannot use disks, so SQLite data is lost when they restart. To stay on a free service, set `DATABASE_URL` to a PostgreSQL database instead.
4. Add `APP_SECRET`, `CORS_ORIGINS` and `FRONTEND_URL` (see [Settings](#settings-reference)).
5. Deploy, then share the link.

<details>
<summary>Send weekly reports on time with a Render Cron Job</summary>

MyLife sends weekly reports only while it is running. A Cron Job wakes it up on time.

1. Add a long random `CRON_SECRET` to the Web Service.
2. Create a **Cron Job** with the same `CRON_SECRET`, and set `APP_URL` to your app's address.
3. Set the schedule to `*/5 * * * *` (every five minutes).
4. Under **Advanced**, use this as the **Custom Docker Command**:

```bash
python -c "import os, requests; response = requests.post(os.environ['APP_URL'].rstrip('/') + '/cron/automations', headers={'X-Cron-Secret': os.environ['CRON_SECRET']}, timeout=60); response.raise_for_status()"
```

5. In MyLife, open **Settings → Weekly Google automation**. Choose the day, time and actions, then save.
6. Click **Run weekly automation now** to test it. The test does not replace that week's report.

Each person's time zone in Settings decides when their report is sent.

</details>

### AWS

> **Status:** this setup passes automatic tests, but it has not been used on a real AWS account yet. Read the output of `terraform plan` before you continue. The load balancer, NAT gateway, database and app cost money while they run.

Terraform creates a private network, a load balancer with HTTPS, the app on ECS Fargate, a private PostgreSQL database, the DNS record and logs. You need an AWS account, the AWS CLI, Terraform 1.6 or newer, Docker and a Route 53 hosted zone.

<details>
<summary>1. Upload the app image</summary>

```bash
export AWS_REGION=us-east-1
export ECR=$(aws sts get-caller-identity --query Account --output text).dkr.ecr.$AWS_REGION.amazonaws.com
aws ecr create-repository --repository-name mylife-dashboard
aws ecr get-login-password | docker login --username AWS --password-stdin $ECR
docker build --platform linux/amd64 -t $ECR/mylife-dashboard:v1 .
docker push $ECR/mylife-dashboard:v1
```

Keep `--platform linux/amd64`, even on a Mac with an Apple chip.

</details>

<details>
<summary>2. Save the app's secrets</summary>

```bash
aws secretsmanager create-secret --name mylife-app --secret-string "{\"APP_SECRET\":\"$(openssl rand -hex 32)\",\"CORS_ORIGINS\":\"https://mylife.example.com\",\"FRONTEND_URL\":\"https://mylife.example.com\"}"
```

Do not add `DATABASE_URL`. Terraform creates it for you.

</details>

<details>
<summary>3. Create everything</summary>

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars   # then edit it
terraform init
terraform plan
terraform apply
```

- For Google sign-in, add the Google keys to the secret and list them in `app_secret_keys`.
- The Terraform state file contains the database password. Never share or commit it.

</details>

<details>
<summary>4. Delete everything</summary>

Set `db_deletion_protection = false` in `terraform.tfvars`, then run:

```bash
terraform apply
terraform destroy
```

</details>

## Settings reference

On your computer, put these in `backend/.env`. Online, add them in your hosting service.

<details>
<summary>Show all settings</summary>

| Name | What it does | If you leave it out |
|---|---|---|
| `APP_SECRET` | Protects sign-ins. **A live site does not start without your own value** | An unsafe test value |
| `ENCRYPTION_KEY` | Encrypts saved Google tokens and email passwords. Create it with `openssl rand -hex 32` | `APP_SECRET` is used |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM` | Sends confirmation codes and password links | Emails are not confirmed and passwords cannot be reset |
| `ADMIN_EMAILS` | Accounts that can open Browser traffic, separated by commas | Nobody can open it |
| `CORS_ORIGINS` | Web addresses that may use the API, separated by commas | Local addresses |
| `FRONTEND_URL` | Address of your site, used after Google sign-in and in password links | `http://localhost:3000` |
| `DATABASE_URL` | PostgreSQL address | SQLite is used |
| `MYLIFE_DB` | Where the SQLite file is saved | `backend/data.db` |
| `ALLOWED_DOMAIN` | Lets only one email domain sign up, such as `your-company.com` | Anyone can sign up |
| `GOOGLE_CLIENT_ID` | Google sign-in | Google is off |
| `GOOGLE_CLIENT_SECRET` | Google sign-in | Google is off |
| `GOOGLE_REDIRECT_URI` | Where Google sends people back | `http://localhost:8000/auth/google/callback` |
| `CRON_SECRET` | Protects the weekly report address | That address is off |
| `FRONTEND_DIST` | Where the built frontend is | `frontend/dist` |

</details>

## Security

| Protection | What it means |
|---|---|
| **Private data** | You see only your own data |
| **Safe passwords** | Passwords are never saved as plain text |
| **Confirmed emails** | New accounts prove the address is theirs, when [account emails](#account-emails) are on |
| **Password reset** | A link that works once, for 1 hour, and signs out every other device |
| **Encrypted secrets** | Google tokens and email passwords are encrypted in the database, and never sent back to the browser |
| **Sign-ins expire** | You sign in again after 7 days |
| **Limited attempts** | Too many sign-in tries are blocked for a short time |
| **Limited sign-ups** | `ALLOWED_DOMAIN` can limit accounts to one organization |
| **Google permissions** | You choose which Google products to connect |

**Keep your keys safe.** If you lose `ENCRYPTION_KEY`, people must reconnect Google and enter their email password again; nothing else is lost. To replace it, put the new key first and keep the old one: `ENCRYPTION_KEY=new,old`. Restart the app, then remove the old key. Database backups made before this version still hold the old unencrypted values, so delete them when you no longer need them.

## API

Start the app and open **http://localhost:8000/docs** to see and try every endpoint.

<details>
<summary>Show the main endpoints</summary>

| Area | Endpoints |
|---|---|
| Accounts | `/auth/register`, `/auth/login`, `/auth/verify`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/me`, `/auth/google/url` |
| Your data | `/spending`, `/todos`, `/worklog`, `/schedule` |
| Browser traffic | `/traffic` (counts a page view), `/admin/traffic` (administrators only) |
| Summary | `/analytics/summary` |
| Downloads | `/export/excel`, `/export/pdf` |
| Google | `/google/products`, `/sync/sheets`, `/sync/drive`, `/sync/tasks` |
| Email | `/notify/report`, `/notify/test`, `/settings/email` |
| Weekly automation | `/settings/automation`, `/automation/run` |

`GET /spending` returns today's entries by default. Use `period`, or `start_date` and `end_date`, for other dates.

</details>

<details>
<summary>Run the tests</summary>

```bash
(cd backend && venv/bin/python -m unittest discover -s tests)
(cd terraform && terraform init -backend=false && terraform test)
```

The Terraform tests need version 1.7 or newer, but no AWS account.

</details>

## Fix common problems

| Problem | What to do |
|---|---|
| "Backend venv not found" or "Frontend deps not found" | Do [step 3](#step-3-set-it-up-only-once) again |
| "Something went wrong" when you sign in | On your computer, the app must use port 8000. Close any other program using it |
| Your frontend changes do not show | Rebuild it with `npm run build` in the `frontend` folder |
| The date is one day ahead in the evening | MyLife uses UTC dates, so the day can change before your midnight |

## License

[MIT](LICENSE)
