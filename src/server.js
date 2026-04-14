'use strict';
require('dotenv').config();

const express = require('express');
const cron = require('node-cron');
const { v4: uuidv4 } = require('uuid');
const dayjs = require('dayjs');
const db = require('./db');
const { sendWelcomeEmail, sendManagerNotification, sendTaskReminder } = require('./services/emailService');

const app = express();
app.use(express.json());

// ── Helpers ───────────────────────────────────────────────────────────────────

function createTasksFromTemplate(employeeId, templateId, startDate) {
  const steps = db.prepare('SELECT * FROM template_steps WHERE template_id=? ORDER BY sort_order').all(templateId);
  const employee = db.prepare('SELECT * FROM employees WHERE id=?').get(employeeId);
  const tasks = [];

  for (const step of steps) {
    const dueDate = dayjs(startDate).add(step.due_day_offset - 1, 'day').format('YYYY-MM-DD');
    const assigneeEmail = step.assignee_role === 'manager' ? employee.manager_email : employee.email;
    const id = uuidv4();
    db.prepare(`
      INSERT INTO tasks (id, employee_id, template_step_id, title, description, due_date, assignee_role, assignee_email, category, is_required)
      VALUES (?,?,?,?,?,?,?,?,?,?)
    `).run(id, employeeId, step.id, step.title, step.description, dueDate, step.assignee_role, assigneeEmail, step.category, step.is_required);
    tasks.push({ id, ...step, due_date: dueDate, assignee_email: assigneeEmail });
  }
  return tasks;
}

function getProgress(employeeId) {
  const all = db.prepare("SELECT * FROM tasks WHERE employee_id=?").all(employeeId);
  const done = all.filter(t => t.status === 'completed').length;
  const overdue = all.filter(t => t.status === 'pending' && t.due_date < dayjs().format('YYYY-MM-DD')).length;
  return { total: all.length, completed: done, pending: all.length - done, overdue, percent: all.length ? Math.round((done / all.length) * 100) : 0 };
}

// ── Routes ────────────────────────────────────────────────────────────────────

app.get('/', (req, res) => res.send(`
  <html><body style="font-family:Arial;max-width:700px;margin:60px auto;padding:20px">
  <h1>🚀 Onboard Flow</h1>
  <p>Employee onboarding workflow automation.</p>
  <ul>
    <li>GET /templates — list onboarding templates</li>
    <li>POST /employees — onboard a new hire</li>
    <li>GET /employees/:id/tasks — view tasks</li>
    <li>PATCH /tasks/:id/complete — complete a task</li>
    <li>GET /employees/:id/progress — progress summary</li>
  </ul>
  </body></html>
`));

// Templates
app.get('/templates', (req, res) => {
  const templates = db.prepare('SELECT * FROM templates').all();
  res.json(templates.map(t => ({
    ...t,
    steps: db.prepare('SELECT * FROM template_steps WHERE template_id=? ORDER BY sort_order').all(t.id)
  })));
});

app.post('/templates', (req, res) => {
  const { name, description, role, department, steps = [] } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const id = uuidv4();
  db.prepare('INSERT INTO templates (id, name, description, role, department) VALUES (?,?,?,?,?)').run(id, name, description, role, department);

  const insStep = db.prepare('INSERT INTO template_steps (id, template_id, title, description, due_day_offset, assignee_role, category, is_required, sort_order) VALUES (?,?,?,?,?,?,?,?,?)');
  steps.forEach((s, i) => insStep.run(uuidv4(), id, s.title, s.description, s.due_day_offset || 1, s.assignee_role || 'new_hire', s.category || 'general', s.is_required !== false ? 1 : 0, i));
  res.status(201).json({ id, name, steps_created: steps.length });
});

app.post('/templates/:id/steps', (req, res) => {
  const template = db.prepare('SELECT id FROM templates WHERE id=?').get(req.params.id);
  if (!template) return res.status(404).json({ error: 'Template not found' });
  const { title, description, due_day_offset = 1, assignee_role = 'new_hire', category = 'general', is_required = true } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  const maxOrder = db.prepare('SELECT MAX(sort_order) as m FROM template_steps WHERE template_id=?').get(req.params.id).m || 0;
  const id = uuidv4();
  db.prepare('INSERT INTO template_steps (id, template_id, title, description, due_day_offset, assignee_role, category, is_required, sort_order) VALUES (?,?,?,?,?,?,?,?,?)').run(id, req.params.id, title, description, due_day_offset, assignee_role, category, is_required ? 1 : 0, maxOrder + 1);
  res.status(201).json(db.prepare('SELECT * FROM template_steps WHERE id=?').get(id));
});

// Employees
app.post('/employees', async (req, res) => {
  const { name, email, role, department, manager_name, manager_email, start_date, template_id } = req.body;
  if (!name || !email || !start_date) return res.status(400).json({ error: 'name, email, start_date required' });

  const id = uuidv4();
  db.prepare(`
    INSERT INTO employees (id, name, email, role, department, manager_name, manager_email, start_date, template_id)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).run(id, name, email, role, department, manager_name, manager_email, start_date, template_id || null);

  let tasks = [];
  if (template_id) {
    const tmpl = db.prepare('SELECT id FROM templates WHERE id=?').get(template_id);
    if (tmpl) {
      tasks = createTasksFromTemplate(id, template_id, start_date);
    }
  }

  const employee = db.prepare('SELECT * FROM employees WHERE id=?').get(id);

  // Send welcome emails async
  if (tasks.length) {
    sendWelcomeEmail(employee, tasks).catch(e => console.error('[Email]', e.message));
    sendManagerNotification(employee, tasks).catch(e => console.error('[Email]', e.message));
  }

  res.status(201).json({ ...employee, tasks_created: tasks.length });
});

app.get('/employees', (req, res) => {
  const employees = db.prepare('SELECT * FROM employees ORDER BY start_date ASC').all();
  res.json(employees.map(e => ({ ...e, progress: getProgress(e.id) })));
});

app.get('/employees/:id', (req, res) => {
  const e = db.prepare('SELECT * FROM employees WHERE id=?').get(req.params.id);
  if (!e) return res.status(404).json({ error: 'Not found' });
  res.json({ ...e, progress: getProgress(e.id) });
});

app.get('/employees/:id/tasks', (req, res) => {
  const { status, assignee_role, category } = req.query;
  let q = 'SELECT * FROM tasks WHERE employee_id=?';
  const params = [req.params.id];
  if (status) { q += ' AND status=?'; params.push(status); }
  if (assignee_role) { q += ' AND assignee_role=?'; params.push(assignee_role); }
  if (category) { q += ' AND category=?'; params.push(category); }
  q += ' ORDER BY due_date ASC';
  res.json(db.prepare(q).all(...params));
});

app.get('/employees/:id/progress', (req, res) => {
  const e = db.prepare('SELECT id, name FROM employees WHERE id=?').get(req.params.id);
  if (!e) return res.status(404).json({ error: 'Not found' });
  const progress = getProgress(e.id);
  const tasks = db.prepare('SELECT * FROM tasks WHERE employee_id=? ORDER BY due_date').all(e.id);
  const byCategory = {};
  for (const t of tasks) {
    if (!byCategory[t.category]) byCategory[t.category] = { total: 0, completed: 0 };
    byCategory[t.category].total++;
    if (t.status === 'completed') byCategory[t.category].completed++;
  }
  res.json({ employee: e, ...progress, by_category: byCategory });
});

// Tasks
app.patch('/tasks/:id/complete', (req, res) => {
  const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  db.prepare("UPDATE tasks SET status='completed', completed_at=datetime('now'), notes=COALESCE(?,notes) WHERE id=?").run(req.body.notes || null, req.params.id);
  res.json({ completed: true, task_id: req.params.id });
});

app.patch('/tasks/:id/reopen', (req, res) => {
  db.prepare("UPDATE tasks SET status='pending', completed_at=NULL WHERE id=?").run(req.params.id);
  res.json({ reopened: true });
});

app.post('/tasks', (req, res) => {
  const { employee_id, title, description, due_date, assignee_role = 'new_hire', assignee_email, category = 'general' } = req.body;
  if (!employee_id || !title || !due_date) return res.status(400).json({ error: 'employee_id, title, due_date required' });
  const e = db.prepare('SELECT id FROM employees WHERE id=?').get(employee_id);
  if (!e) return res.status(404).json({ error: 'Employee not found' });
  const id = uuidv4();
  db.prepare('INSERT INTO tasks (id, employee_id, title, description, due_date, assignee_role, assignee_email, category) VALUES (?,?,?,?,?,?,?,?)').run(id, employee_id, title, description, due_date, assignee_role, assignee_email, category);
  res.status(201).json(db.prepare('SELECT * FROM tasks WHERE id=?').get(id));
});

// Dashboard stats
app.get('/stats', (req, res) => {
  const totalEmployees = db.prepare("SELECT COUNT(*) as c FROM employees").get().c;
  const activeOnboardings = db.prepare("SELECT COUNT(DISTINCT employee_id) as c FROM tasks WHERE status='pending'").get().c;
  const overdueTasks = db.prepare("SELECT COUNT(*) as c FROM tasks WHERE status='pending' AND due_date < date('now')").get().c;
  const completedToday = db.prepare("SELECT COUNT(*) as c FROM tasks WHERE status='completed' AND date(completed_at)=date('now')").get().c;
  res.json({ total_employees: totalEmployees, active_onboardings: activeOnboardings, overdue_tasks: overdueTasks, completed_today: completedToday });
});

app.get('/health', (req, res) => res.json({ status: 'ok', version: '1.0.0' }));

// ── Reminder Scheduler ────────────────────────────────────────────────────────

const CRON = process.env.REMINDER_CRON || '0 9 * * *';
cron.schedule(CRON, async () => {
  const today = dayjs().format('YYYY-MM-DD');
  console.log(`[Cron] Checking due tasks for ${today}...`);

  const dueTasks = db.prepare(`
    SELECT t.*, e.name as employee_name, e.email as employee_email,
           e.manager_email, e.manager_name
    FROM tasks t JOIN employees e ON t.employee_id = e.id
    WHERE t.status='pending' AND t.due_date = ?
  `).all(today);

  for (const task of dueTasks) {
    const employee = { id: task.employee_id, name: task.employee_name, email: task.employee_email, manager_name: task.manager_name, manager_email: task.manager_email };
    await sendTaskReminder(employee, task).catch(e => console.error(e.message));
  }
  console.log(`[Cron] Sent ${dueTasks.length} task reminder(s).`);
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Onboard Flow running on http://localhost:${PORT}`);
});
