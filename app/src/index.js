const express = require('express');
const client = require('prom-client');

const app = express();
app.use(express.json());

const port = process.env.PORT || 3000;
const appName = process.env.APP_NAME || 'mini-k8s-app';
const appMessage = process.env.APP_MESSAGE || 'Hello from Kubernetes';
const secretToken = process.env.SECRET_TOKEN || 'not-set';

client.collectDefaultMetrics({ prefix: 'app_' });

const httpRequestsTotal = new client.Counter({
  name: 'app_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status']
});

const todoItemsGauge = new client.Gauge({
  name: 'app_todo_items_total',
  help: 'Current number of todo items'
});

const todoCompletedGauge = new client.Gauge({
  name: 'app_todo_items_completed',
  help: 'Current number of completed todo items'
});

const todos = [
  {
    id: 1,
    title: 'Deploy app using Kubernetes manifests',
    completed: false,
    createdAt: new Date().toISOString()
  },
  {
    id: 2,
    title: 'Add Prometheus and Grafana monitoring',
    completed: true,
    createdAt: new Date().toISOString()
  }
];
let nextId = 3;

function refreshTodoMetrics() {
  todoItemsGauge.set(todos.length);
  todoCompletedGauge.set(todos.filter((todo) => todo.completed).length);
}

refreshTodoMetrics();

app.use((req, res, next) => {
  res.on('finish', () => {
    const route = req.route ? req.route.path : req.path;
    httpRequestsTotal.labels(req.method, route, String(res.statusCode)).inc();
  });
  next();
});

app.get('/', (req, res) => {
  res.type('html').send(`
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${appName}</title>
  <style>
    body { font-family: Arial, sans-serif; max-width: 760px; margin: 40px auto; padding: 0 16px; }
    h1 { margin-bottom: 4px; }
    .meta { color: #444; margin-bottom: 18px; }
    form { display: flex; gap: 8px; margin: 16px 0; }
    input { flex: 1; padding: 10px; }
    button { padding: 10px 12px; cursor: pointer; }
    ul { list-style: none; padding: 0; }
    li { display: flex; justify-content: space-between; align-items: center; border: 1px solid #ddd; padding: 10px; border-radius: 8px; margin-bottom: 8px; }
    .done { text-decoration: line-through; color: #666; }
    .row { display: flex; gap: 8px; }
    code { background: #f3f3f3; padding: 2px 4px; border-radius: 4px; }
  </style>
</head>
<body>
  <h1>${appName}</h1>
  <p class="meta">${appMessage}</p>
  <p class="meta">Secret configured: <strong>${secretToken !== 'not-set'}</strong></p>
  <p class="meta">Ops endpoints: <code>/health</code> and <code>/metrics</code></p>

  <h2>Task Tracker</h2>
  <form id="task-form">
    <input id="task-input" type="text" placeholder="Add a task for your DevOps workflow" maxlength="120" required />
    <button type="submit">Add</button>
  </form>
  <ul id="task-list"></ul>

  <script>
    const taskForm = document.getElementById('task-form');
    const taskInput = document.getElementById('task-input');
    const taskList = document.getElementById('task-list');

    async function loadTasks() {
      const res = await fetch('/api/tasks');
      const tasks = await res.json();
      taskList.innerHTML = '';

      for (const task of tasks) {
        const li = document.createElement('li');
        const title = document.createElement('span');
        title.textContent = task.title;
        title.className = task.completed ? 'done' : '';

        const actions = document.createElement('div');
        actions.className = 'row';

        const toggleBtn = document.createElement('button');
        toggleBtn.textContent = task.completed ? 'Undo' : 'Done';
        toggleBtn.onclick = async () => {
          await fetch('/api/tasks/' + task.id + '/toggle', { method: 'PATCH' });
          await loadTasks();
        };

        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = 'Delete';
        deleteBtn.onclick = async () => {
          await fetch('/api/tasks/' + task.id, { method: 'DELETE' });
          await loadTasks();
        };

        actions.appendChild(toggleBtn);
        actions.appendChild(deleteBtn);
        li.appendChild(title);
        li.appendChild(actions);
        taskList.appendChild(li);
      }
    }

    taskForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = taskInput.value.trim();
      if (!title) return;
      await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title })
      });
      taskInput.value = '';
      await loadTasks();
    });

    loadTasks();
  </script>
</body>
</html>
  `);
});

app.get('/api', (req, res) => {
  res.json({
    app: appName,
    message: appMessage,
    secretConfigured: secretToken !== 'not-set',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/tasks', (req, res) => {
  res.json(todos);
});

app.post('/api/tasks', (req, res) => {
  const title = String(req.body?.title || '').trim();
  if (!title) {
    return res.status(400).json({ error: 'title is required' });
  }
  if (title.length > 120) {
    return res.status(400).json({ error: 'title must be 120 characters or fewer' });
  }

  const todo = {
    id: nextId++,
    title,
    completed: false,
    createdAt: new Date().toISOString()
  };
  todos.push(todo);
  refreshTodoMetrics();
  return res.status(201).json(todo);
});

app.patch('/api/tasks/:id/toggle', (req, res) => {
  const id = Number(req.params.id);
  const todo = todos.find((item) => item.id === id);
  if (!todo) {
    return res.status(404).json({ error: 'task not found' });
  }

  todo.completed = !todo.completed;
  refreshTodoMetrics();
  return res.json(todo);
});

app.delete('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const index = todos.findIndex((item) => item.id === id);
  if (index === -1) {
    return res.status(404).json({ error: 'task not found' });
  }

  const [removed] = todos.splice(index, 1);
  refreshTodoMetrics();
  return res.json({ deleted: removed.id });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

app.listen(port, () => {
  console.log(`${appName} listening on port ${port}`);
});
