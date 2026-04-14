# 🚀 Onboard Flow

> Employee onboarding workflow automation — structured checklists, automatic task assignment, progress tracking.

## The Problem

50% of new hires consider leaving in the first 18 months due to poor onboarding. HR teams create onboarding documents in Google Docs, assign tasks over email, and manually follow up with managers who forget to provision access or schedule intro meetings. The result: frustrated new hires, delayed productivity, and needless churn.

**Onboard Flow** turns your onboarding playbook into a structured, automated workflow. Create reusable templates, onboard each new hire in minutes, auto-assign tasks to the right person (new hire vs. manager), send email reminders, and track completion — all from a simple API.

## Features

- **Reusable Onboarding Templates** — define playbooks once per role, reuse for every hire
- **Automatic Task Assignment** — tasks auto-assigned to new hire or manager based on step config
- **Due-Date Scheduling** — tasks dated from start date (e.g., "day 1", "day 7", "day 30")
- **Welcome Emails** — new hire and manager automatically notified on onboarding creation
- **Daily Reminder Cron** — reminder emails sent for tasks due today
- **Progress Tracking** — per-employee progress with category breakdown
- **Dashboard Stats** — active onboardings, overdue tasks, completions
- **Custom Task Addition** — add ad-hoc tasks to any employee's onboarding

## Tech Stack

- **Node.js 18+** / Express
- **SQLite** (better-sqlite3)
- **Nodemailer** (SMTP email)
- **node-cron** (daily reminders)
- **Day.js** (date math)

## Installation

```bash
git clone https://github.com/Everaldtah/onboard-flow
cd onboard-flow
npm install
cp .env.example .env
npm start
```

Server at `http://localhost:3001`

## Usage

### 1. View available templates
```bash
curl http://localhost:3001/templates
```

### 2. Onboard a new hire
```bash
curl -X POST http://localhost:3001/employees \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Alex Nguyen",
    "email": "alex@company.com",
    "role": "Software Engineer",
    "department": "Engineering",
    "manager_name": "Jordan Smith",
    "manager_email": "jordan@company.com",
    "start_date": "2026-04-21",
    "template_id": "TEMPLATE_UUID"
  }'
```

### 3. View tasks
```bash
curl http://localhost:3001/employees/EMPLOYEE_ID/tasks
curl http://localhost:3001/employees/EMPLOYEE_ID/tasks?assignee_role=manager
```

### 4. Complete a task
```bash
curl -X PATCH http://localhost:3001/tasks/TASK_ID/complete \
  -H "Content-Type: application/json" \
  -d '{"notes": "Done!"}'
```

### 5. Track progress
```bash
curl http://localhost:3001/employees/EMPLOYEE_ID/progress
```

### 6. Run demo
```bash
npm start &
node src/demo.js
```

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/templates` | List templates |
| POST | `/templates` | Create template |
| POST | `/templates/:id/steps` | Add step to template |
| POST | `/employees` | Onboard new hire |
| GET | `/employees` | List all employees |
| GET | `/employees/:id/tasks` | Get tasks |
| GET | `/employees/:id/progress` | Progress summary |
| PATCH | `/tasks/:id/complete` | Complete a task |
| POST | `/tasks` | Add ad-hoc task |
| GET | `/stats` | Dashboard stats |

## Default Template

Includes 12 steps across: HR paperwork, setup, security, culture, and technical milestones — automatically timed across 30 days.

## Monetization Model

| Tier | Price | Limits |
|------|-------|--------|
| Free | $0/mo | 3 active employees |
| Starter | $19/mo | 25 employees/month, 3 templates |
| Growth | $79/mo | Unlimited + Slack integration + custom branding |
| Enterprise | $199+/mo | SSO, HRIS integration (Workday, BambooHR), audit logs |

**Target market:** 330K+ companies hiring 10+ people annually. HR tech market = $38B by 2027. Average cost of bad onboarding = $4K/employee.
