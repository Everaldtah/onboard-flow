'use strict';
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

const APP_URL = process.env.APP_URL || 'http://localhost:3001';
const COMPANY = process.env.COMPANY_NAME || 'Your Company';

async function sendWelcomeEmail(employee, tasks) {
  const taskList = tasks
    .filter(t => t.assignee_role === 'new_hire')
    .slice(0, 5)
    .map(t => `  • ${t.title} (due: ${t.due_date})`)
    .join('\n');

  const subject = `Welcome to ${COMPANY}, ${employee.name}! 🎉 Your onboarding checklist is ready`;
  const body = `Hi ${employee.name},

Welcome to ${COMPANY}! We're thrilled to have you on board.

Your onboarding checklist has been set up. Here are your first tasks:

${taskList}

View your full checklist: ${APP_URL}/employees/${employee.id}/tasks

Your manager ${employee.manager_name} has also been notified of tasks they need to complete to help get you set up.

Looking forward to working with you!

HR Team, ${COMPANY}`;

  return sendEmail(employee.email, subject, body);
}

async function sendManagerNotification(employee, tasks) {
  const managerTasks = tasks.filter(t => t.assignee_role === 'manager');
  if (!managerTasks.length || !employee.manager_email) return;

  const taskList = managerTasks.map(t => `  • ${t.title} (due: ${t.due_date})`).join('\n');
  const subject = `Action needed: ${employee.name} onboarding tasks for you`;
  const body = `Hi ${employee.manager_name},

${employee.name} joins ${COMPANY} on ${employee.start_date}. You have ${managerTasks.length} onboarding task(s) to complete:

${taskList}

View all tasks: ${APP_URL}/employees/${employee.id}/tasks

Please complete these tasks on time to ensure a great first-day experience.

HR Team, ${COMPANY}`;

  return sendEmail(employee.manager_email, subject, body);
}

async function sendTaskReminder(employee, task) {
  const recipient = task.assignee_email || (task.assignee_role === 'manager' ? employee.manager_email : employee.email);
  if (!recipient) return;

  const recipientName = task.assignee_role === 'manager' ? employee.manager_name : employee.name;
  const subject = `Reminder: "${task.title}" is due for ${employee.name}'s onboarding`;
  const body = `Hi ${recipientName},

Just a reminder that the following onboarding task for ${employee.name} is due today:

  ${task.title}
  ${task.description ? `\n  ${task.description}` : ''}

Mark it complete: ${APP_URL}/employees/${employee.id}/tasks

Thanks,
HR Team, ${COMPANY}`;

  return sendEmail(recipient, subject, body);
}

async function sendEmail(to, subject, body) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log(`[EMAIL SKIPPED] To: ${to}\n  Subject: ${subject}`);
    return { skipped: true };
  }
  const htmlBody = `<html><body style="font-family:Arial;max-width:600px;margin:auto;padding:20px">
    ${body.split('\n').map(l => `<p style="margin:4px 0">${l}</p>`).join('')}
    <hr/><p style="color:#aaa;font-size:12px">Onboard Flow — Employee onboarding, automated</p>
  </body></html>`;

  const info = await transporter.sendMail({
    from: process.env.FROM_EMAIL || process.env.SMTP_USER,
    to, subject, text: body, html: htmlBody,
  });
  return { messageId: info.messageId };
}

module.exports = { sendWelcomeEmail, sendManagerNotification, sendTaskReminder };
