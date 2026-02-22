/**
 * Parse OpenTofu/Terraform HCL config into builder state.
 * Returns { providers, resources, variables, outputs, backend }
 */
export function parseOpenTofuCode(files) {
  // files can be a string (single file) or an object { filename: content }
  let allContent = '';
  if (typeof files === 'string') {
    allContent = files;
  } else if (typeof files === 'object') {
    allContent = Object.values(files).filter(Boolean).join('\n\n');
  }
  if (!allContent.trim()) return null;

  const providers = [];
  const resources = [];
  const variables = [];
  const outputs = [];
  let backend = { type: '', config: {} };

  // Parse all top-level blocks
  const blocks = parseHclBlocks(allContent);

  for (const block of blocks) {
    if (block.type === 'terraform') {
      // Look for backend and required_providers inside
      const backendBlocks = parseHclBlocks(block.body);
      for (const bb of backendBlocks) {
        if (bb.type === 'backend') {
          backend = { type: bb.labels[0] || '', config: parseHclAttributes(bb.body) };
        }
        if (bb.type === 'required_providers') {
          const attrs = parseHclAttributes(bb.body);
          for (const [name, val] of Object.entries(attrs)) {
            // required_providers block: provider_name = { source = "...", version = "..." }
            if (typeof val === 'object' && val.source) {
              const existing = providers.find(p => p.name === name);
              if (!existing) {
                providers.push({
                  id: name,
                  name,
                  source: val.source,
                  version: val.version || '',
                  configValues: [],
                });
              }
            }
          }
        }
      }
    } else if (block.type === 'provider') {
      const name = block.labels[0] || 'unknown';
      const attrs = parseHclAttributes(block.body);
      const existing = providers.find(p => p.name === name || p.id === name);
      if (existing) {
        existing.configValues = Object.entries(attrs).map(([k, v]) => ({
          name: k,
          value: typeof v === 'object' ? JSON.stringify(v) : String(v),
        }));
      } else {
        providers.push({
          id: name,
          name,
          source: `hashicorp/${name}`,
          version: '',
          configValues: Object.entries(attrs).map(([k, v]) => ({
            name: k,
            value: typeof v === 'object' ? JSON.stringify(v) : String(v),
          })),
        });
      }
    } else if (block.type === 'resource') {
      const resourceType = block.labels[0] || 'unknown';
      const localName = block.labels[1] || 'main';
      const attrs = parseHclAttributes(block.body);

      const paramDefs = Object.keys(attrs).map(name => ({
        name,
        type: 'text',
        required: false,
        description: '',
      }));

      const params = {};
      for (const [k, v] of Object.entries(attrs)) {
        params[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
      }

      resources.push({
        id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
        def: {
          id: resourceType,
          name: resourceType,
          description: `${resourceType} (imported)`,
          params: paramDefs,
          provider: resourceType.split('_')[0],
          category: 'imported',
          source: 'imported',
        },
        localName,
        params,
      });
    } else if (block.type === 'variable') {
      const name = block.labels[0] || '';
      const attrs = parseHclAttributes(block.body);
      variables.push({
        name,
        type: attrs.type || 'string',
        default: attrs.default !== undefined ? (typeof attrs.default === 'object' ? JSON.stringify(attrs.default) : String(attrs.default)) : '',
        description: attrs.description || '',
      });
    } else if (block.type === 'output') {
      const name = block.labels[0] || '';
      const attrs = parseHclAttributes(block.body);
      outputs.push({
        name,
        value: attrs.value || '',
        description: attrs.description || '',
      });
    } else if (block.type === 'data') {
      // Data sources — treat like resources
      const resourceType = block.labels[0] || 'unknown';
      const localName = block.labels[1] || 'main';
      const attrs = parseHclAttributes(block.body);

      const paramDefs = Object.keys(attrs).map(name => ({
        name,
        type: 'text',
        required: false,
        description: '',
      }));

      const params = {};
      for (const [k, v] of Object.entries(attrs)) {
        params[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
      }

      resources.push({
        id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
        def: {
          id: `data.${resourceType}`,
          name: `data.${resourceType}`,
          description: `Data: ${resourceType} (imported)`,
          params: paramDefs,
          provider: resourceType.split('_')[0],
          category: 'imported',
          source: 'imported',
        },
        localName,
        params,
      });
    }
  }

  return { providers, resources, variables, outputs, backend };
}

/**
 * Simple HCL block parser — extracts top-level blocks with their types, labels, and body content.
 */
function parseHclBlocks(content) {
  const blocks = [];
  let i = 0;
  const len = content.length;

  while (i < len) {
    // Skip whitespace and comments
    while (i < len && /\s/.test(content[i])) i++;
    if (i >= len) break;

    // Skip single-line comments
    if (content[i] === '#' || (content[i] === '/' && content[i + 1] === '/')) {
      while (i < len && content[i] !== '\n') i++;
      continue;
    }
    // Skip multi-line comments
    if (content[i] === '/' && content[i + 1] === '*') {
      i += 2;
      while (i < len - 1 && !(content[i] === '*' && content[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    // Read block type (identifier)
    const typeStart = i;
    while (i < len && /[a-zA-Z0-9_-]/.test(content[i])) i++;
    const blockType = content.slice(typeStart, i).trim();
    if (!blockType) { i++; continue; }

    // Read labels (quoted strings)
    const labels = [];
    while (i < len) {
      while (i < len && content[i] === ' ') i++;
      if (content[i] === '"') {
        i++;
        const labelStart = i;
        while (i < len && content[i] !== '"') i++;
        labels.push(content.slice(labelStart, i));
        i++; // skip closing quote
      } else {
        break;
      }
    }

    // Skip to opening brace
    while (i < len && content[i] !== '{') {
      if (content[i] === '\n') { i++; break; } // no block body
      i++;
    }
    if (i >= len || content[i] !== '{') continue;
    i++; // skip {

    // Find matching closing brace
    let depth = 1;
    const bodyStart = i;
    while (i < len && depth > 0) {
      if (content[i] === '{') depth++;
      else if (content[i] === '}') depth--;
      if (depth > 0) i++;
    }
    const body = content.slice(bodyStart, i);
    i++; // skip }

    blocks.push({ type: blockType, labels, body });
  }

  return blocks;
}

/**
 * Parse HCL attributes from a block body.
 * Handles: key = "value", key = number, key = bool, key = [list], key = { obj }
 */
function parseHclAttributes(body) {
  const attrs = {};
  const lines = body.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    // Simple attribute: key = value
    const attrMatch = line.match(/^(\w+)\s*=\s*(.+)$/);
    if (attrMatch) {
      const key = attrMatch[1];
      let val = attrMatch[2].trim();

      if (val.startsWith('"') && val.endsWith('"')) {
        attrs[key] = val.slice(1, -1);
      } else if (val === 'true') {
        attrs[key] = true;
      } else if (val === 'false') {
        attrs[key] = false;
      } else if (/^\d+$/.test(val)) {
        attrs[key] = parseInt(val);
      } else if (val.startsWith('[')) {
        // Collect multi-line list
        let listStr = val;
        while (!listStr.includes(']') && i + 1 < lines.length) {
          i++;
          listStr += ' ' + lines[i].trim();
        }
        // Simple extraction of quoted items
        const items = [];
        const itemRegex = /"([^"]+)"/g;
        let m;
        while ((m = itemRegex.exec(listStr)) !== null) items.push(m[1]);
        attrs[key] = items.length > 0 ? items : listStr;
      } else if (val.startsWith('{')) {
        // Nested block as attribute value — collect until matching }
        let blockStr = val;
        let depth = (blockStr.match(/\{/g) || []).length - (blockStr.match(/\}/g) || []).length;
        while (depth > 0 && i + 1 < lines.length) {
          i++;
          blockStr += '\n' + lines[i];
          depth += (lines[i].match(/\{/g) || []).length - (lines[i].match(/\}/g) || []).length;
        }
        attrs[key] = parseHclAttributes(blockStr.replace(/^\{/, '').replace(/\}\s*$/, ''));
      } else {
        attrs[key] = val;
      }
    }
  }

  return attrs;
}
