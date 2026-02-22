import yaml from 'js-yaml';

/**
 * Parse an Ansible YAML playbook/task file into builder state.
 * Returns { playConfig, tasks, vars, outputMode }
 */
function sanitizeYaml(code) {
  let text = code
    .replace(/[\uFEFF]/g, '')                      // BOM entfernen
    .replace(/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, ' ') // exotic whitespace → space
    .replace(/[\u2018\u2019]/g, "'")                 // smart single quotes → '
    .replace(/[\u201C\u201D\u00AB\u00BB]/g, '"')    // smart/guillemet double quotes → "
    .replace(/[\u2013\u2014]/g, '-')                 // en/em dash → hyphen
    .replace(/\r\n/g, '\n')                          // Windows line endings
    .replace(/\r/g, '\n')                            // old Mac line endings
    .replace(/\t/g, '  ');                           // tabs → 2 spaces

  // Fix trailing whitespace on each line (can cause YAML issues)
  text = text.split('\n').map(line => line.trimEnd()).join('\n');

  return text;
}

function quoteTaskNamesWithColon(code) {
  return code.split('\n').map(line => {
    const m = line.match(/^(\s*-\s*name:\s*)(.*)$/);
    if (!m) return line;
    const prefix = m[1];
    let rest = m[2];

    // split inline comment " # ..." (keep it)
    let comment = '';
    const commentIdx = rest.indexOf(' #');
    if (commentIdx >= 0) {
      comment = rest.slice(commentIdx);
      rest = rest.slice(0, commentIdx);
    }

    const val = rest.trim();
    if (!val) return line;
    if (val.startsWith('"') || val.startsWith("'")) return line;

    // YAML plain scalars with ": " can confuse parsers in some contexts; quote them.
    if (!val.includes(': ')) return line;

    const escaped = val.replace(/'/g, "''");
    return prefix + "'" + escaped + "'" + comment;
  }).join('\n');
}

// Known Ansible task-level directives (must be at same indent as module key)
const TASK_DIRECTIVES = new Set([
  'name', 'when', 'register', 'notify', 'become', 'become_user',
  'tags', 'ignore_errors', 'changed_when', 'failed_when',
  'no_log', 'environment', 'vars', 'args', 'block', 'rescue', 'always',
  'listen', 'check_mode', 'diff', 'any_errors_fatal', 'throttle',
  'loop', 'loop_control', 'with_items', 'with_dict', 'with_list',
  'with_fileglob', 'with_sequence', 'until', 'retries', 'delay',
  'collections', 'module_defaults', 'connection', 'timeout',
]);

/**
 * Fix YAML indentation for Ansible playbooks.
 * Uses Ansible-specific knowledge: task directives (when, notify, etc.)
 * must be at the same indent level as the module key.
 */
function fixAnsibleIndentation(code) {
  const lines = code.split('\n');
  const result = [];
  let taskKeyIndent = -1;  // indent of current task's keys (name:, module:, when:, etc.)
  let inBlockScalar = false;
  let blockScalarBaseIndent = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const stripped = line.trimStart();
    const curIndent = line.length - stripped.length;

    // Empty lines / document markers
    if (!stripped || stripped === '---' || stripped === '...') {
      result.push(stripped || '');
      if (stripped === '---') { taskKeyIndent = -1; inBlockScalar = false; }
      continue;
    }

    // Inside block scalar — keep as-is until de-indent
    if (inBlockScalar) {
      if (curIndent > blockScalarBaseIndent || !stripped) {
        result.push(line);
        continue;
      }
      inBlockScalar = false;
    }

    // Comments — keep at current indent
    if (stripped.startsWith('#')) {
      result.push(line);
      continue;
    }

    // Detect task list item: "- name:" pattern
    const taskMatch = stripped.match(/^-\s*name\s*:/);
    if (taskMatch) {
      // This is a new task item; the key indent = curIndent + 2
      taskKeyIndent = curIndent + 2;
      result.push(line);
    } else if (taskKeyIndent > 0) {
      // Inside a task — check if this line is a task directive
      const keyMatch = stripped.match(/^(\w[\w.]*)\s*:/);
      if (keyMatch) {
        const keyName = keyMatch[1];
        // Check if it's a known task directive or looks like a module name (contains dots)
        const isTaskDirective = TASK_DIRECTIVES.has(keyName) || keyName.includes('.');
        if (isTaskDirective && curIndent !== taskKeyIndent && Math.abs(curIndent - taskKeyIndent) <= 4) {
          // Fix indent to match task key level
          result.push(' '.repeat(taskKeyIndent) + stripped);
        } else if (curIndent < taskKeyIndent - 2) {
          // De-indented past the task — we're out of the task
          taskKeyIndent = -1;
          result.push(line);
        } else {
          result.push(line);
        }
      } else {
        result.push(line);
      }
    } else {
      result.push(line);
    }

    // Detect block scalars
    if (/:\s*[|>]/.test(stripped)) {
      inBlockScalar = true;
      blockScalarBaseIndent = (result[result.length - 1].length - result[result.length - 1].trimStart().length);
    }
  }

  return result.join('\n');
}

/**
 * Iteratively fix YAML by parsing error location.
 * Extracts the error line from yaml.load error message and tries to fix it.
 */
function iterativeYamlFix(code, maxAttempts = 15) {
  let current = code;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return yaml.load(current);
    } catch (e) {
      const match = e.message.match(/\((\d+):(\d+)\)/);
      if (!match) return null;

      const errorLine = parseInt(match[1]) - 1; // 0-indexed
      const lines = current.split('\n');
      if (errorLine < 0 || errorLine >= lines.length) return null;

      const problemLine = lines[errorLine];
      const stripped = problemLine.trimStart();
      const curIndent = problemLine.length - stripped.length;

      // Find the nearest previous line with content to determine correct indent
      let fixedIndent = curIndent;
      let foundFix = false;

      // Look for a sibling key at a consistent indent
      for (let j = errorLine - 1; j >= 0; j--) {
        const prev = lines[j];
        const prevStripped = prev.trimStart();
        if (!prevStripped || prevStripped.startsWith('#')) continue;
        const prevIndent = prev.length - prevStripped.length;

        // If we find a line at the same indent (+/- 1), align with it
        if (prevStripped.match(/^\w[\w.]*\s*:/) && Math.abs(prevIndent - curIndent) <= 2) {
          fixedIndent = prevIndent;
          foundFix = true;
          break;
        }
        // If we find a line at lower indent, our line is a child
        if (prevIndent < curIndent) {
          // Align with siblings at this level
          for (let k = j + 1; k < errorLine; k++) {
            const sib = lines[k];
            const sibStripped = sib.trimStart();
            if (!sibStripped || sibStripped.startsWith('#')) continue;
            const sibIndent = sib.length - sibStripped.length;
            if (sibIndent > prevIndent && sibIndent !== curIndent) {
              fixedIndent = sibIndent;
              foundFix = true;
              break;
            }
          }
          if (!foundFix) {
            fixedIndent = prevIndent + 2;
            foundFix = true;
          }
          break;
        }
      }

      if (!foundFix || fixedIndent === curIndent) return null;
      lines[errorLine] = ' '.repeat(fixedIndent) + stripped;
      current = lines.join('\n');
    }
  }
  return null;
}

export function parseAnsibleCode(code) {
  const { text: inputText, fileMap } = normalizeInput(code);
  if (!inputText || !inputText.trim()) return null;

  const sanitized = sanitizeYaml(inputText).trim();
  const sanitizedAndQuoted = quoteTaskNamesWithColon(sanitized);

  let parsed;
  // Strategy 1: yaml.load directly
  try {
    parsed = yaml.load(sanitizedAndQuoted);
  } catch (e1) {
    parsed = null;

    // Strategy 2: Ansible-specific indentation fix (highest priority for indent errors)
    if (!parsed && /indentation|indent/i.test(e1.message)) {
      try {
        const fixed = fixAnsibleIndentation(sanitizedAndQuoted);
        parsed = yaml.load(fixed);
      } catch (e2) {
        // pass
      }
    }

    // Strategy 3: iterative error-line fixing (parses error location, fixes, retries)
    if (!parsed) {
      parsed = iterativeYamlFix(sanitizedAndQuoted);
    }

    // Strategy 4: Ansible fix + iterative fix combined
    if (!parsed) {
      const ansibleFixed = fixAnsibleIndentation(sanitizedAndQuoted);
      parsed = iterativeYamlFix(ansibleFixed);
    }

    // Strategy 5: strip comments + Ansible fix + iterative fix
    if (!parsed) {
      const stripped = sanitizedAndQuoted.split('\n').filter(l => !l.match(/^\s*#/)).join('\n');
      const ansibleFixed = fixAnsibleIndentation(stripped);
      parsed = iterativeYamlFix(ansibleFixed);
    }

    // Strategy 6: fix unrecognized escape sequences (\s \d \w in double-quoted strings)
    if (!parsed && /unknown escape sequence/i.test(e1.message)) {
      try {
        const fixedEscapes = sanitizedAndQuoted.replace(/"([^"]*?)"/g, (match, inner) => {
          const fixed = inner.replace(/\\([^0abtnvfre "\/\\N_LP\nxuU])/g, '\\\\$1');
          return '"' + fixed + '"';
        });
        parsed = yaml.load(fixedEscapes);
      } catch (e6) {
        // pass
      }
    }

    if (!parsed) {
      throw new Error('YAML-Syntaxfehler: ' + e1.message.split('\n')[0]);
    }
  }

  if (!parsed) return null;

  // If yaml returned a string (not structured), it's not valid
  if (typeof parsed === 'string') return null;

  // Detect format: playbook (array with plays), task list (array of tasks), or vars (object)
  if (Array.isArray(parsed)) {
    const first = parsed[0];
    if (first && (first.hosts || first.roles || (first.tasks && Array.isArray(first.tasks)))) {
      return parsePlaybook(first, fileMap);
    }
    return parseTaskFile(parsed, fileMap);
  }

  if (typeof parsed === 'object') {
    // Could also be a single play without array wrapper
    if (parsed.hosts || parsed.tasks) {
      return parsePlaybook(parsed, fileMap);
    }
    return parseVarsFile(parsed);
  }

  return null;
}

function parsePlaybook(play, fileMap) {
  const playConfig = {
    name: play.name || 'Imported Playbook',
    hosts: play.hosts || 'all',
    become: !!play.become,
    gatherFacts: play.gather_facts !== false,
  };

  const vars = [];
  if (play.vars && typeof play.vars === 'object') {
    for (const [key, value] of Object.entries(play.vars)) {
      vars.push({
        id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
        key,
        value: typeof value === 'object' ? JSON.stringify(value) : String(value),
      });
    }
  }

  const roles = parseRoles(play.roles);
  const tasks = flattenTasks(play.tasks || [], {}, createFlattenCtx(fileMap));
  const handlers = flattenTasks(play.handlers || [], {}, createFlattenCtx(fileMap));

  return { playConfig, tasks, vars, handlers, roles, outputMode: 'playbook' };
}

function parseTaskFile(taskList, fileMap) {
  const tasks = flattenTasks(taskList, {}, createFlattenCtx(fileMap));
  return { tasks, outputMode: 'tasks' };
}

function parseVarsFile(varsObj) {
  const vars = [];
  for (const [key, value] of Object.entries(varsObj)) {
    vars.push({
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      key,
      value: typeof value === 'object' ? JSON.stringify(value) : String(value),
    });
  }
  return { vars, outputMode: 'vars' };
}

function parseTask(task) {
  const id = Date.now().toString() + Math.random().toString(36).slice(2, 6);

  // Find the module key — it's any key that's not a known task directive
  const directives = new Set([
    'name', 'when', 'register', 'notify', 'become', 'become_user',
    'tags', 'ignore_errors', 'loop', 'loop_control', 'with_items',
    'with_dict', 'with_list', 'with_fileglob', 'with_sequence',
    'until', 'retries', 'delay', 'changed_when', 'failed_when',
    'no_log', 'environment', 'vars', 'args', 'block', 'rescue', 'always',
    'listen', 'check_mode', 'diff', 'any_errors_fatal', 'throttle',
    'collections', 'module_defaults', 'connection', 'timeout',
  ]);

  let moduleName = null;
  let moduleParams = {};

  for (const key of Object.keys(task)) {
    if (!directives.has(key)) {
      moduleName = key;
      const val = task[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        moduleParams = { ...val };
      } else if (typeof val === 'string') {
        // Free-form module (e.g. shell: "echo hello")
        moduleParams = { free_form: val };
      }
      break;
    }
  }

  if (!moduleName) return null;

  // Merge args into params
  if (task.args && typeof task.args === 'object') {
    moduleParams = { ...moduleParams, ...task.args };
  }

  // Strip ansible.builtin. / ansible.windows. / collection prefix for display
  const shortName = moduleName.replace(/^[a-z_]+\.[a-z_]+\./, '');

  // Determine loop type
  let loopType = 'none';
  let loopItems = '';
  let loopVar = '';
  let until = '';
  let retries = '';
  let delay = '';

  if (task.loop !== undefined) {
    loopType = 'loop';
    if (Array.isArray(task.loop)) {
      loopItems = task.loop.map(i => typeof i === 'object' ? JSON.stringify(i) : String(i)).join('\n');
    } else {
      loopItems = String(task.loop);
    }
    if (task.loop_control && task.loop_control.loop_var) {
      loopVar = task.loop_control.loop_var;
    }
  } else if (task.with_items !== undefined) {
    loopType = 'with_items';
    if (Array.isArray(task.with_items)) {
      loopItems = task.with_items.map(i => typeof i === 'object' ? JSON.stringify(i) : String(i)).join('\n');
    } else {
      loopItems = String(task.with_items);
    }
  } else if (task.with_dict !== undefined) {
    loopType = 'with_dict';
    loopItems = typeof task.with_dict === 'string' ? task.with_dict : JSON.stringify(task.with_dict);
  } else if (task.until !== undefined) {
    loopType = 'until';
    until = String(task.until);
    retries = task.retries !== undefined ? String(task.retries) : '';
    delay = task.delay !== undefined ? String(task.delay) : '';
  }

  // Convert params: stringify complex values
  const cleanedParams = {};
  for (const [k, v] of Object.entries(moduleParams)) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'object') {
      if (Array.isArray(v)) {
        cleanedParams[k] = v.join(', ');
      } else {
        cleanedParams[k] = JSON.stringify(v);
      }
    } else {
      cleanedParams[k] = String(v);
    }
  }

  // Build module definition with discovered params
  const paramDefs = Object.keys(cleanedParams).map(name => ({
    name,
    type: 'text',
    required: false,
    description: '',
  }));

  const module = {
    id: moduleName,
    name: moduleName,
    description: task.name || shortName,
    params: paramDefs,
    source: 'imported',
  };

  return {
    id,
    module,
    taskName: task.name || shortName,
    params: cleanedParams,
    when: task.when ? (Array.isArray(task.when) ? task.when.join(' and ') : String(task.when)) : '',
    register: task.register || '',
    notify: task.notify ? (Array.isArray(task.notify) ? task.notify.join(', ') : String(task.notify)) : '',
    become: task.become,
    tags: task.tags ? (Array.isArray(task.tags) ? task.tags.join(', ') : String(task.tags)) : '',
    ignoreErrors: !!task.ignore_errors,
    loopType,
    loopItems,
    loopVar,
    until,
    retries,
    delay,
  };
}

function flattenTasks(taskList, inherited = {}, ctx) {
  const out = [];
  for (const t of taskList || []) {
    if (!t || typeof t !== 'object') continue;

    // include_tasks / import_tasks best-effort resolution
    const includeTarget = extractIncludeTasksTarget(t);
    if (includeTarget && ctx?.fileMap) {
      const resolvedKey = resolveFileKey(ctx.fileMap, includeTarget, ctx.baseDir);
      if (resolvedKey && !ctx.visited.has(resolvedKey)) {
        ctx.visited.add(resolvedKey);
        const includeText = String(ctx.fileMap[resolvedKey] || '');
        const included = parseIncludedTaskFile(includeText, ctx.fileMap, resolvedKey);
        out.push(...flattenTasks(included, inherited, ctx));
        continue;
      }
    }

    if (Array.isArray(t.block)) {
      const parentWhen = t.when ? (Array.isArray(t.when) ? t.when.join(' and ') : String(t.when)) : '';
      const childInherited = {
        when: mergeWhen(inherited.when, parentWhen),
        become: t.become !== undefined ? t.become : inherited.become,
        tags: mergeTags(inherited.tags, t.tags),
        ignoreErrors: (t.ignore_errors !== undefined) ? !!t.ignore_errors : inherited.ignoreErrors,
      };
      out.push(...flattenTasks(t.block, childInherited, ctx));

      if (Array.isArray(t.rescue)) {
        out.push(...flattenTasks(t.rescue, { ...childInherited, _phasePrefix: 'RESCUE | ' }, ctx));
      }
      if (Array.isArray(t.always)) {
        out.push(...flattenTasks(t.always, { ...childInherited, _phasePrefix: 'ALWAYS | ' }, ctx));
      }
      continue;
    }

    const parsed = parseTask(t);
    if (!parsed) continue;

    const mergedWhen = mergeWhen(inherited.when, parsed.when);
    const mergedTags = mergeTags(inherited.tags, parsed.tags);

    out.push({
      ...parsed,
      when: mergedWhen,
      tags: mergedTags,
      become: (parsed.become !== undefined) ? parsed.become : inherited.become,
      ignoreErrors: (parsed.ignoreErrors !== undefined && parsed.ignoreErrors !== false)
        ? parsed.ignoreErrors
        : (inherited.ignoreErrors || false),
      taskName: (inherited._phasePrefix ? (inherited._phasePrefix + (parsed.taskName || '')) : parsed.taskName),
    });
  }
  return out;
}

function normalizeInput(codeOrFiles) {
  if (typeof codeOrFiles === 'string') {
    return { text: codeOrFiles, fileMap: null };
  }
  if (codeOrFiles && typeof codeOrFiles === 'object') {
    const fileMap = { ...codeOrFiles };
    const text = Object.values(fileMap).filter(Boolean).join('\n\n');
    return { text, fileMap };
  }
  return { text: '', fileMap: null };
}

function createFlattenCtx(fileMap) {
  return {
    fileMap: fileMap || null,
    visited: new Set(),
    baseDir: '',
  };
}

function parseRoles(rolesVal) {
  if (!rolesVal) return [];
  if (!Array.isArray(rolesVal)) return [];
  return rolesVal.map(r => {
    if (typeof r === 'string') {
      return { id: Date.now().toString() + Math.random().toString(36).slice(2, 6), role: r, vars: '' };
    }
    if (r && typeof r === 'object') {
      const roleName = r.role || r.name || r.src || '';
      const vars = r.vars && typeof r.vars === 'object' ? JSON.stringify(r.vars, null, 2) : '';
      return { id: Date.now().toString() + Math.random().toString(36).slice(2, 6), role: roleName ? String(roleName) : JSON.stringify(r), vars };
    }
    return { id: Date.now().toString() + Math.random().toString(36).slice(2, 6), role: String(r), vars: '' };
  }).filter(r => r.role);
}

function extractIncludeTasksTarget(task) {
  if (!task || typeof task !== 'object') return null;
  const includeKeys = [
    'include_tasks', 'import_tasks',
    'ansible.builtin.include_tasks', 'ansible.builtin.import_tasks',
  ];
  for (const key of Object.keys(task)) {
    if (!includeKeys.includes(key)) continue;
    const val = task[key];
    if (typeof val === 'string') return val;
    if (val && typeof val === 'object') return val.file || val.name || val.apply || null;
  }
  return null;
}

function resolveFileKey(fileMap, ref, baseDir) {
  if (!fileMap || !ref) return null;
  const cleaned = String(ref).replace(/^\.\//, '').trim();
  if (!cleaned) return null;
  const direct = fileMap[cleaned] ? cleaned : null;
  if (direct) return direct;

  const candidates = Object.keys(fileMap);
  const bySuffix = candidates.find(k => k.endsWith('/' + cleaned) || k.endsWith(cleaned));
  if (bySuffix) return bySuffix;

  if (baseDir) {
    const joined = (baseDir.replace(/\/+$/, '') + '/' + cleaned).replace(/^\.\//, '');
    if (fileMap[joined]) return joined;
    const bySuffix2 = candidates.find(k => k.endsWith('/' + joined) || k.endsWith(joined));
    if (bySuffix2) return bySuffix2;
  }
  return null;
}

function parseIncludedTaskFile(text, fileMap, filename) {
  const sanitized = quoteTaskNamesWithColon(sanitizeYaml(String(text) || '').trim());
  let parsed;
  try {
    parsed = yaml.load(sanitized);
  } catch {
    // As a fallback, try the main parser (it has indentation fixes)
    const res = parseAnsibleCode({ [filename]: String(text) });
    return res?.tasks || [];
  }
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    if (parsed.tasks && Array.isArray(parsed.tasks)) return parsed.tasks;
  }
  return [];
}

function mergeWhen(a, b) {
  const aa = (a || '').trim();
  const bb = (b || '').trim();
  if (!aa) return bb;
  if (!bb) return aa;
  return `(${aa}) and (${bb})`;
}

function mergeTags(a, b) {
  const as = String(a || '').split(',').map(s => s.trim()).filter(Boolean);
  const bs = Array.isArray(b)
    ? b.map(s => String(s).trim()).filter(Boolean)
    : String(b || '').split(',').map(s => s.trim()).filter(Boolean);
  const set = new Set([...as, ...bs]);
  return [...set].join(', ');
}
