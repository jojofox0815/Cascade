/**
 * Parse a PowerShell script into builder state.
 * Returns { scriptConfig, parameters, cmdlets }
 */
export function parsePowerShellCode(code) {
  if (!code || !code.trim()) return null;

  const lines = code.split('\n');
  const scriptConfig = {
    scriptName: 'ImportedScript',
    description: '',
    requiresAdmin: false,
    errorHandling: false,
    logging: false,
    modules: [],
  };
  const parameters = [];
  const cmdlets = [];

  // Parse header comment block
  const synopsisMatch = code.match(/\.SYNOPSIS\s*\n\s*(.+)/i);
  if (synopsisMatch) scriptConfig.scriptName = synopsisMatch[1].trim();

  const descMatch = code.match(/\.DESCRIPTION\s*\n\s*(.+)/i);
  if (descMatch) scriptConfig.description = descMatch[1].trim();

  // Detect features
  if (/\$ErrorActionPreference\s*=/.test(code)) scriptConfig.errorHandling = true;
  if (/function\s+Write-Log\b/i.test(code)) scriptConfig.logging = true;
  if (/#Requires\s+-RunAsAdministrator/i.test(code)) scriptConfig.requiresAdmin = true;

  // Parse Import-Module / #Requires -Modules
  const moduleMatches = code.matchAll(/(?:Import-Module|#Requires\s+-Modules?)\s+([^\n]+)/gi);
  for (const m of moduleMatches) {
    const mods = m[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    scriptConfig.modules.push(...mods);
  }

  // Parse param block
  const paramBlockMatch = code.match(/\[CmdletBinding\([^\)]*\)\]\s*\n\s*param\s*\(([\s\S]*?)\n\)/i);
  if (paramBlockMatch) {
    parseParamBlock(paramBlockMatch[1], parameters);
  }

  // Find the "main body" — after param block, after Write-Log "Script started", after the outer try {
  let bodyStart = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.match(/^Write-Log\s+["']Script started/i)) { bodyStart = i + 1; break; }
    if (line.match(/^\)\s*$/) && i > 5) { bodyStart = i + 1; break; }
  }

  // Skip outer try { if errorHandling
  if (scriptConfig.errorHandling) {
    for (let i = bodyStart; i < lines.length; i++) {
      if (lines[i].trim() === 'try {') { bodyStart = i + 1; break; }
    }
  }

  // Find body end — before the outer catch block or exit
  let bodyEnd = lines.length;
  for (let i = lines.length - 1; i > bodyStart; i--) {
    const line = lines[i].trim();
    if (line === 'exit' || line.match(/^Write-Log\s+["']Script completed/i) || line === '}') {
      bodyEnd = i;
    }
    if (line.match(/^catch\s*\{/) || line === 'catch {') {
      bodyEnd = i;
      break;
    }
  }

  // Parse body lines into cmdlets and control flow
  parseBody(lines.slice(bodyStart, bodyEnd), cmdlets);

  return { scriptConfig, parameters, cmdlets };
}

function parseParamBlock(block, parameters) {
  // Split by parameter declarations
  const paramRegex = /\[Parameter\(([^\)]*)\)\]\s*\n?\s*\[(\w+(?:\[\])?)\]\s*\$(\w+)/gi;
  let m;
  while ((m = paramRegex.exec(block)) !== null) {
    const attrs = m[1];
    const type = m[2].toLowerCase();
    const name = m[3];
    const mandatory = /Mandatory\s*=\s*\$true/i.test(attrs);
    const defaultMatch = block.slice(m.index).match(new RegExp(`\\$${name}\\s*=\\s*(.+)`, 'i'));

    parameters.push({
      name,
      type: mapPsType(type),
      mandatory,
      default: defaultMatch ? defaultMatch[1].trim().replace(/,\s*$/, '') : '',
    });
  }

  // Simpler fallback: [type]$name patterns without [Parameter()]
  if (parameters.length === 0) {
    const simpleRegex = /\[(\w+(?:\[\])?)\]\s*\$(\w+)/g;
    while ((m = simpleRegex.exec(block)) !== null) {
      parameters.push({
        name: m[2],
        type: mapPsType(m[1].toLowerCase()),
        mandatory: false,
        default: '',
      });
    }
  }
}

function mapPsType(t) {
  const map = { string: 'string', int: 'int', int32: 'int', bool: 'bool', switch: 'bool', 'string[]': 'string[]' };
  return map[t] || 'string';
}

function parseBody(lines, cmdlets) {
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '{' || trimmed === '') continue;

    // Skip Write-Log helper function, comment-only lines that aren't task comments
    if (trimmed.startsWith('function ')) continue;
    if (trimmed === '}') {
      // Block end
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'end' },
      });
      continue;
    }

    // Control flow: foreach
    const foreachMatch = trimmed.match(/^foreach\s*\(\s*\$(\w+)\s+in\s+(.+?)\s*\)\s*\{?\s*$/i);
    if (foreachMatch) {
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'foreach', variable: foreachMatch[1], collection: foreachMatch[2].trim() },
      });
      continue;
    }

    // Control flow: for
    const forMatch = trimmed.match(/^for\s*\(\s*(.+?)\s*;\s*(.+?)\s*;\s*(.+?)\s*\)\s*\{?\s*$/i);
    if (forMatch) {
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'for', init: forMatch[1], condition: forMatch[2], increment: forMatch[3] },
      });
      continue;
    }

    // Control flow: while
    const whileMatch = trimmed.match(/^while\s*\(\s*(.+?)\s*\)\s*\{?\s*$/i);
    if (whileMatch) {
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'while', condition: whileMatch[1] },
      });
      continue;
    }

    // Control flow: if
    const ifMatch = trimmed.match(/^if\s*\(\s*(.+?)\s*\)\s*\{?\s*$/i);
    if (ifMatch) {
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'if', condition: ifMatch[1] },
      });
      continue;
    }

    // Control flow: } elseif
    const elseifMatch = trimmed.match(/^}\s*elseif\s*\(\s*(.+?)\s*\)\s*\{?\s*$/i);
    if (elseifMatch) {
      // Replace the last 'end' with elseif
      if (cmdlets.length > 0 && cmdlets[cmdlets.length - 1]._controlFlow?.type === 'end') {
        cmdlets.pop();
      }
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'elseif', condition: elseifMatch[1] },
      });
      continue;
    }

    // Control flow: } else {
    const elseMatch = trimmed.match(/^}\s*else\s*\{?\s*$/i);
    if (elseMatch) {
      if (cmdlets.length > 0 && cmdlets[cmdlets.length - 1]._controlFlow?.type === 'end') {
        cmdlets.pop();
      }
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'else' },
      });
      continue;
    }

    // Control flow: try
    if (trimmed === 'try {' || trimmed === 'try') {
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'try' },
      });
      continue;
    }

    // Control flow: } catch
    const catchMatch = trimmed.match(/^}\s*catch\s*(?:\[([^\]]+)\])?\s*\{?\s*$/i);
    if (catchMatch) {
      if (cmdlets.length > 0 && cmdlets[cmdlets.length - 1]._controlFlow?.type === 'end') {
        cmdlets.pop();
      }
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'catch', exceptionType: catchMatch[1] || '' },
      });
      continue;
    }

    // Control flow: } finally
    const finallyMatch = trimmed.match(/^}\s*finally\s*\{?\s*$/i);
    if (finallyMatch) {
      if (cmdlets.length > 0 && cmdlets[cmdlets.length - 1]._controlFlow?.type === 'end') {
        cmdlets.pop();
      }
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'finally' },
      });
      continue;
    }

    // Control flow: switch
    const switchMatch = trimmed.match(/^switch\s*\(\s*(.+?)\s*\)\s*\{?\s*$/i);
    if (switchMatch) {
      cmdlets.push({
        id: genId(),
        _controlFlow: { type: 'switch', expression: switchMatch[1] },
      });
      continue;
    }

    // Comment line — store as prefix for next cmdlet
    if (trimmed.startsWith('#')) {
      const comment = trimmed.replace(/^#\s*/, '');
      // Look ahead for the next cmdlet line
      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (nextLine && !nextLine.startsWith('#') && !isControlFlow(nextLine)) {
          // Parse next line as cmdlet with this comment
          i++;
          parseCmdletLine(lines[i].trim(), cmdlets, comment);
          continue;
        }
      }
      continue;
    }

    // Regular cmdlet line
    parseCmdletLine(trimmed, cmdlets, '');
  }
}

function parseCmdletLine(line, cmdlets, comment) {
  if (!line) return;

  // Variable assignment: $var = Cmdlet-Name ...
  let assignTo = '';
  let cmdLine = line;
  const assignMatch = line.match(/^\$(\w+)\s*=\s*(.+)$/);
  if (assignMatch) {
    assignTo = assignMatch[1];
    cmdLine = assignMatch[2].trim();
  }

  // Pipeline: keep first command
  let pipelineTo = '';
  const pipeIdx = cmdLine.indexOf(' | ');
  if (pipeIdx > 0) {
    pipelineTo = cmdLine.slice(pipeIdx + 3).trim();
    cmdLine = cmdLine.slice(0, pipeIdx).trim();
  }

  // Parse cmdlet name and parameters
  // Pattern: Verb-Noun -Param1 Value1 -Param2 "Value2" ...
  const cmdNameMatch = cmdLine.match(/^([A-Z][a-zA-Z]+-[A-Z][a-zA-Z]+)\s*(.*)?$/);
  if (!cmdNameMatch) {
    // Not a recognized cmdlet pattern — store as raw command
    cmdlets.push({
      id: genId(),
      def: { id: 'raw_' + genId(), name: line.split(/\s/)[0] || 'Expression', description: 'Imported expression', params: [{ name: 'Expression', type: 'text', required: false }], source: 'imported' },
      params: { Expression: line },
      comment,
      assignTo,
      pipelineTo,
    });
    return;
  }

  const cmdName = cmdNameMatch[1];
  const argString = (cmdNameMatch[2] || '').trim();
  const params = parseParams(argString);

  const paramDefs = Object.keys(params).map(name => ({
    name,
    type: 'text',
    required: false,
    description: '',
  }));

  cmdlets.push({
    id: genId(),
    def: {
      id: cmdName.toLowerCase(),
      name: cmdName,
      description: comment || `${cmdName} (imported)`,
      params: paramDefs,
      source: 'imported',
    },
    params,
    comment,
    assignTo,
    pipelineTo,
  });
}

function parseParams(argString) {
  const params = {};
  if (!argString) return params;

  // Match -ParamName followed by value (quoted string, variable, or bare word)
  const regex = /-(\w+)\s+("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\$[^\s,|]+|[^\s-][^\s|]*)/g;
  let m;
  while ((m = regex.exec(argString)) !== null) {
    let val = m[2];
    // Strip surrounding quotes
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    params[m[1]] = val;
  }

  // Also match switch params: -ParamName (without value, before next -Param or end)
  const switchRegex = /-(\w+)(?=\s+-\w|\s*$)/g;
  while ((m = switchRegex.exec(argString)) !== null) {
    if (!params[m[1]]) {
      // Only add if not already captured as key-value
      params[m[1]] = '$true';
    }
  }

  return params;
}

function isControlFlow(line) {
  return /^(foreach|for|while|if|else|elseif|try|catch|finally|switch|do|}\s*(else|elseif|catch|finally))/i.test(line) || line === '}';
}

let _idCounter = 0;
function genId() {
  return Date.now().toString() + (++_idCounter).toString(36);
}
