'use strict';
const http = require('http');

const BASE = `http://localhost:${process.env.PORT || 3001}`;

function req(method, path, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const url = new URL(BASE + path);
    const options = { hostname: url.hostname, port: url.port, path: url.pathname + url.search, method, headers: { 'Content-Type': 'application/json', ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}) } };
    const r = http.request(options, res => { let d = ''; res.on('data', c => d += c); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(d) })); });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

async function main() {
  console.log('=== Onboard Flow Demo ===\n');

  // 1. List templates
  const { body: templates } = await req('GET', '/templates');
  const template = templates[0];
  console.log(`1. Default template: "${template.name}" (${template.steps.length} steps)\n`);

  // 2. Onboard a new hire
  console.log('2. Onboarding new hire...');
  const startDate = new Date(Date.now() + 86400000).toISOString().split('T')[0]; // tomorrow
  const { body: employee } = await req('POST', '/employees', {
    name: 'Alex Nguyen',
    email: 'alex@newcompany.com',
    role: 'Software Engineer',
    department: 'Engineering',
    manager_name: 'Jordan Smith',
    manager_email: 'jordan@company.com',
    start_date: startDate,
    template_id: template.id,
  });
  console.log(`   Onboarded: ${employee.name} (ID: ${employee.id})`);
  console.log(`   Tasks created: ${employee.tasks_created}\n`);

  // 3. View tasks
  const { body: tasks } = await req('GET', `/employees/${employee.id}/tasks`);
  console.log('3. Tasks:');
  tasks.slice(0, 5).forEach(t => console.log(`   [${t.status.toUpperCase()}] ${t.title} — due: ${t.due_date} (${t.assignee_role})`));
  if (tasks.length > 5) console.log(`   ... and ${tasks.length - 5} more`);

  // 4. Complete a task
  console.log('\n4. Completing first task...');
  const { body: completed } = await req('PATCH', `/tasks/${tasks[0].id}/complete`, { notes: 'Done on day 1!' });
  console.log(`   ${completed.completed ? 'Completed!' : 'Error'}`);

  // 5. Progress
  const { body: progress } = await req('GET', `/employees/${employee.id}/progress`);
  console.log(`\n5. Progress: ${progress.completed}/${progress.total} (${progress.percent}%)`);
  console.log(`   Overdue: ${progress.overdue}`);

  // 6. Stats
  const { body: stats } = await req('GET', '/stats');
  console.log('\n6. Dashboard stats:', JSON.stringify(stats, null, 2));

  console.log(`\n✅ Demo complete!`);
  console.log(`   View all tasks: curl "${BASE}/employees/${employee.id}/tasks"`);
}

main().catch(e => { console.error('Error:', e.message); console.error('Make sure server is running: npm start'); });
