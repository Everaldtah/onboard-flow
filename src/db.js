'use strict';
const Database = require('better-sqlite3');
const path = require('path');
require('dotenv').config();

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '../onboard-flow.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  -- Onboarding templates (reusable playbooks)
  CREATE TABLE IF NOT EXISTS templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    role TEXT,
    department TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  -- Template steps
  CREATE TABLE IF NOT EXISTS template_steps (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    due_day_offset INTEGER NOT NULL DEFAULT 1,
    assignee_role TEXT NOT NULL DEFAULT 'new_hire',
    category TEXT DEFAULT 'general',
    is_required INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY (template_id) REFERENCES templates(id)
  );

  -- Employees being onboarded
  CREATE TABLE IF NOT EXISTS employees (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT,
    department TEXT,
    manager_name TEXT,
    manager_email TEXT,
    start_date TEXT NOT NULL,
    template_id TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (template_id) REFERENCES templates(id)
  );

  -- Task instances for each employee
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    template_step_id TEXT,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT NOT NULL,
    assignee_role TEXT NOT NULL,
    assignee_email TEXT,
    category TEXT DEFAULT 'general',
    is_required INTEGER DEFAULT 1,
    status TEXT DEFAULT 'pending',
    completed_at TEXT,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (employee_id) REFERENCES employees(id)
  );

  -- Notification log
  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    task_id TEXT,
    type TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    subject TEXT,
    sent_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (employee_id) REFERENCES employees(id)
  );
`);

// Seed default engineering onboarding template
const tCount = db.prepare("SELECT COUNT(*) as c FROM templates").get();
if (tCount.c === 0) {
  const { v4: uuidv4 } = require('uuid');
  const tmplId = uuidv4();
  db.prepare('INSERT INTO templates (id, name, description, role, department) VALUES (?,?,?,?,?)').run(
    tmplId, 'Software Engineer Onboarding', 'Standard onboarding for new software engineers', 'Engineer', 'Engineering'
  );

  const steps = [
    { title: 'Complete new hire paperwork', desc: 'Sign offer letter, NDA, and tax forms in HR system', day: 1, role: 'new_hire', cat: 'hr' },
    { title: 'Set up laptop and development environment', desc: 'Follow the dev setup guide in Notion', day: 1, role: 'new_hire', cat: 'setup' },
    { title: 'Welcome meeting with manager', desc: 'Intro call to discuss team goals and first 30 days', day: 1, role: 'manager', cat: 'culture' },
    { title: 'Add to all Slack channels', desc: 'Add new hire to: #engineering, #general, #announcements', day: 1, role: 'manager', cat: 'setup' },
    { title: 'Complete security training', desc: 'Finish mandatory security and compliance modules', day: 3, role: 'new_hire', cat: 'compliance' },
    { title: 'First 1:1 with team lead', desc: 'Discuss current sprint and how to contribute', day: 3, role: 'new_hire', cat: 'culture' },
    { title: 'Access provisioning complete', desc: 'Verify access to GitHub, AWS, Jira, and Figma', day: 3, role: 'manager', cat: 'setup' },
    { title: 'Complete first code review', desc: 'Review a PR and leave at least 2 comments', day: 7, role: 'new_hire', cat: 'technical' },
    { title: 'Ship first small task or bug fix', desc: 'Complete a starter ticket and get it merged', day: 10, role: 'new_hire', cat: 'technical' },
    { title: '30-day check-in with manager', desc: 'Review progress, blockers, and 60-day goals', day: 30, role: 'manager', cat: 'culture' },
    { title: 'Complete product knowledge quiz', desc: 'Demonstrate understanding of core product features', day: 14, role: 'new_hire', cat: 'product' },
    { title: 'Meet with 5 team members', desc: 'Schedule 30-min coffee chats with 5 colleagues', day: 14, role: 'new_hire', cat: 'culture' },
  ];

  const insStep = db.prepare('INSERT INTO template_steps (id, template_id, title, description, due_day_offset, assignee_role, category, sort_order) VALUES (?,?,?,?,?,?,?,?)');
  steps.forEach((s, i) => insStep.run(uuidv4(), tmplId, s.title, s.desc, s.day, s.role, s.cat, i));
  console.log('Seeded default onboarding template.');
}

module.exports = db;
