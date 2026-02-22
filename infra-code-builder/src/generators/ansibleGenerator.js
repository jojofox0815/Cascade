import yaml from 'js-yaml';

export function generateAnsiblePlaybook(config) {
  const { name, hosts, become, gatherFacts, tasks, vars, handlers, roles } = config;

  const play = {};
  play.name = name || 'Generated Playbook';
  play.hosts = hosts || 'all';
  if (become) play.become = true;
  if (gatherFacts === false) play.gather_facts = false;

  if (vars && Object.keys(vars).length > 0) {
    play.vars = vars;
  }

  if (roles && roles.length > 0) {
    play.roles = roles;
  }

  if (tasks && tasks.length > 0) {
    play.tasks = tasks.map(formatTask);
  }

  if (handlers && handlers.length > 0) {
    play.handlers = handlers.map(formatTask);
  }

  return '---\n' + yaml.dump([play], {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
    quotingType: '"',
    forceQuotes: false,
  });
}

export function generateAnsibleTaskFile(tasks) {
  const formatted = tasks.map(formatTask);
  return '---\n' + yaml.dump(formatted, {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
  });
}

export function generateAnsibleVarsFile(vars) {
  return '---\n' + yaml.dump(vars, {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
  });
}

export function generateAnsibleRole(roleName, tasks, vars, handlers) {
  const files = {};

  files[`roles/${roleName}/tasks/main.yml`] = generateAnsibleTaskFile(tasks || []);
  files[`roles/${roleName}/vars/main.yml`] = generateAnsibleVarsFile(vars || {});
  files[`roles/${roleName}/handlers/main.yml`] = generateAnsibleTaskFile(handlers || []);
  files[`roles/${roleName}/defaults/main.yml`] = '---\n# Default variables\n';
  files[`roles/${roleName}/meta/main.yml`] = '---\ndependencies: []\n';
  files[`roles/${roleName}/templates/.gitkeep`] = '';
  files[`roles/${roleName}/files/.gitkeep`] = '';

  return files;
}

function formatTask(task) {
  const result = {};
  if (task.name) result.name = task.name;

  const moduleKey = task.module.includes('.') ? task.module : `ansible.builtin.${task.module}`;

  if (task.module === 'win_powershell' || task.module === 'win_shell') {
    const params = { ...task.params };
    if (task.module === 'win_shell' && params.free_form) {
      result[`ansible.windows.${task.module}`] = params.free_form;
      delete params.free_form;
      if (Object.keys(params).length > 0) {
        result.args = params;
      }
    } else if (task.module === 'win_powershell' && params.script) {
      const script = params.script;
      delete params.script;
      result[`ansible.windows.${task.module}`] = { script, ...params };
    } else {
      result[moduleKey] = cleanParams(params);
    }
  } else if (task.module === 'set_fact' && task.params.key_value) {
    const facts = {};
    task.params.key_value.split('\n').forEach(line => {
      const [k, ...v] = line.split(':');
      if (k && v.length) facts[k.trim()] = v.join(':').trim();
    });
    result[moduleKey] = facts;
  } else {
    result[moduleKey] = cleanParams(task.params);
  }

  if (task.loop) result.loop = task.loop;
  if (task.loop_control) result.loop_control = task.loop_control;
  if (task.with_items) result.with_items = task.with_items;
  if (task.with_dict) result.with_dict = task.with_dict;
  if (task.when) result.when = task.when;
  if (task.register) result.register = task.register;
  if (task.until) result.until = task.until;
  if (task.retries) result.retries = task.retries;
  if (task.delay) result.delay = task.delay;
  if (task.notify) result.notify = task.notify;
  if (task.become !== undefined) result.become = task.become;
  if (task.tags && task.tags.length) result.tags = task.tags;
  if (task.ignore_errors) result.ignore_errors = true;

  return result;
}

function cleanParams(params) {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === '' || value === undefined || value === null) continue;
    if (typeof value === 'string' && value.includes('\n') && key !== 'free_form' && key !== 'script') {
      if (key === 'env') {
        const envObj = {};
        value.split('\n').forEach(line => {
          const [k, ...v] = line.split(':');
          if (k && v.length) envObj[k.trim()] = v.join(':').trim();
        });
        cleaned[key] = envObj;
      } else {
        cleaned[key] = value;
      }
    } else if (key === 'ports' || key === 'volumes') {
      cleaned[key] = value.split(',').map(s => s.trim()).filter(Boolean);
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}
