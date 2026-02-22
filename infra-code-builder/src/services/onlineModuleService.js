const CACHE = new Map();
const CACHE_TTL = 5 * 60 * 1000;

function cached(key, fn) {
  const entry = CACHE.get(key);
  if (entry && Date.now() - entry.ts < CACHE_TTL) return Promise.resolve(entry.data);
  return fn().then(data => { CACHE.set(key, { data, ts: Date.now() }); return data; });
}

// Vite proxy routes (see vite.config.js):
// /api/galaxy       → galaxy.ansible.com
// /api/terraform    → registry.terraform.io
// /api/psgallery    → www.powershellgallery.com
// /api/ansible-docs → docs.ansible.com
// /api/ms-learn     → learn.microsoft.com

// ─── ANSIBLE ────────────────────────────────────────────────────────────────

export async function searchAnsibleModules(query) {
  const key = `ansible:search:${query}`;
  return cached(key, async () => {
    const q = query.trim();
    const dotParts = q.split('.');

    // FQCN pattern: namespace.collection.module (e.g. community.general.ldap_entry)
    // or namespace.collection (e.g. community.general)
    if (dotParts.length >= 2) {
      const ns = dotParts[0];
      const col = dotParts[1];
      const moduleName = dotParts.length >= 3 ? dotParts.slice(2).join('.') : null;

      // Try to load the collection directly
      try {
        const colRes = await fetch(
          `/api/galaxy/api/v3/plugin/ansible/content/published/collections/index/${ns}/${col}/`
        );
        if (colRes.ok) {
          const colData = await colRes.json();
          const result = {
            id: `${ns}.${col}`,
            namespace: ns,
            collection: col,
            name: `${ns}.${col}`,
            description: colData.description || `Collection ${ns}.${col}`,
            version: colData.highest_version?.version || '',
            docsUrl: `https://galaxy.ansible.com/ui/repo/published/${ns}/${col}/docs/`,
            source: 'galaxy',
            _filterModule: moduleName || null,
          };
          return [result];
        }
      } catch {}
    }

    // Normal keyword search (no order_by — Galaxy API rejects -relevance)
    const keywords = q.replace(/\./g, ' ');
    const res = await fetch(
      `/api/galaxy/api/v3/plugin/ansible/search/collection-versions/?keywords=${encodeURIComponent(keywords)}&limit=20`
    );
    if (!res.ok) throw new Error('Galaxy API nicht erreichbar');
    const data = await res.json();
    const seen = new Set();
    const results = [];
    for (const item of (data.data || [])) {
      const cv = item.collection_version || item;
      const ns = cv.namespace || item.namespace;
      const name = cv.name || item.name;
      if (!ns || !name) continue;
      const key = `${ns}.${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        id: key,
        namespace: ns,
        collection: name,
        name: key,
        description: cv.description || item.description || '',
        version: cv.version || item.version || '',
        docsUrl: `https://galaxy.ansible.com/ui/repo/published/${ns}/${name}/docs/`,
        source: 'galaxy',
      });
    }
    return results;
  });
}

export async function fetchAnsibleCollectionModules(namespace, collection) {
  const key = `ansible:modules:${namespace}.${collection}`;
  return cached(key, async () => {
    const res = await fetch(
      `/api/galaxy/api/v3/plugin/ansible/content/published/collections/index/${namespace}/${collection}/`
    );
    if (!res.ok) return [];
    const meta = await res.json();
    const ver = meta.highest_version?.version || meta.latest_version?.version;
    if (!ver) return [];
    const vRes = await fetch(
      `/api/galaxy/api/v3/plugin/ansible/content/published/collections/index/${namespace}/${collection}/versions/${ver}/`
    );
    if (!vRes.ok) return [];
    const vData = await vRes.json();
    const contents = vData.contents || vData.metadata?.contents || [];
    return contents
      .filter(c => c.content_type === 'module')
      .map(c => ({
        id: `${namespace}.${collection}.${c.name}`,
        fqcn: `${namespace}.${collection}.${c.name}`,
        name: c.name,
        description: c.description || `Module from ${namespace}.${collection}`,
        collection: `${namespace}.${collection}`,
        docsUrl: `https://docs.ansible.com/ansible/latest/collections/${namespace}/${collection}/${c.name}_module.html`,
      }));
  });
}

export async function fetchAnsibleModuleDoc(namespace, collection, moduleName) {
  const key = `ansible:doc:${namespace}.${collection}.${moduleName}`;
  return cached(key, async () => {
    const realUrl = `https://docs.ansible.com/ansible/latest/collections/${namespace}/${collection}/${moduleName}_module.html`;
    const proxyUrl = `/api/ansible-docs/ansible/latest/collections/${namespace}/${collection}/${moduleName}_module.html`;
    try {
      const res = await fetch(proxyUrl);
      if (!res.ok) return { url: realUrl, params: [], description: '', raw: null };
      const html = await res.text();
      const params = parseAnsibleDocParams(html);
      const descMatch = html.match(/<p[^>]*class="[^"]*first[^"]*"[^>]*>(.*?)<\/p>/s);
      return {
        url: realUrl,
        params,
        description: descMatch ? descMatch[1].replace(/<[^>]+>/g, '').trim() : '',
        raw: html,
      };
    } catch {
      return { url: realUrl, params: [], description: '', raw: null };
    }
  });
}

function parseAnsibleDocParams(html) {
  const params = [];
  const tableRegex = /<tr[^>]*>[\s\S]*?<td[^>]*>[\s\S]*?<strong>([\w]+)<\/strong>[\s\S]*?<\/td>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<\/tr>/gi;
  let match;
  let count = 0;
  while ((match = tableRegex.exec(html)) !== null && count < 30) {
    const name = match[1];
    const cell = match[2];
    const isRequired = /required/i.test(cell);
    const choicesMatch = cell.match(/Choices:[\s\S]*?<ul[^>]*>([\s\S]*?)<\/ul>/i);
    let options = [];
    if (choicesMatch) {
      const optRegex = /<li[^>]*>[\s\S]*?<code[^>]*>([\w\-]+)<\/code>/gi;
      let om;
      while ((om = optRegex.exec(choicesMatch[1])) !== null) options.push(om[1]);
    }
    const defaultMatch = cell.match(/Default:\s*<code[^>]*>([\s\S]*?)<\/code>/i);
    const descClean = cell.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    params.push({
      name,
      type: options.length > 0 ? 'select' : 'text',
      required: isRequired,
      options: options.length > 0 ? options : undefined,
      default: defaultMatch ? defaultMatch[1].replace(/<[^>]+>/g, '').trim() : undefined,
      description: descClean,
    });
    count++;
  }
  return params;
}

// ─── ANSIBLE FULLTEXT ────────────────────────────────────────────────────────

export async function fullTextSearchAnsibleModules(query) {
  const key = `ansible:fulltext:${query}`;
  return cached(key, async () => {
    const q = query.toLowerCase().trim();
    const words = q.split(/\s+/);
    const collectionSet = new Map();

    async function tryCollection(ns, col) {
      const fqn = `${ns}.${col}`;
      if (collectionSet.has(fqn)) return;
      try {
        const res = await fetch(`/api/galaxy/api/v3/plugin/ansible/content/published/collections/index/${ns}/${col}/`);
        if (res.ok) {
          const data = await res.json();
          collectionSet.set(fqn, { namespace: ns, collection: col, description: data.description || '' });
        }
      } catch {}
    }

    // Strategy 1: direct collection lookups — try each word and abbreviation as collection name
    const namespaces = ['ansible', 'community', 'microsoft', 'amazon', 'google', 'azure', 'vmware', 'cisco', 'junipernetworks', 'arista'];
    const candidates = new Set();
    // Full query without spaces as collection name (e.g. "active directory" -> "activedirectory")
    const joined = words.join('');
    // First letters abbreviation (e.g. "active directory" -> "ad")
    const abbrev = words.map(w => w[0]).join('');
    for (const w of [...words, joined, abbrev]) {
      for (const ns of namespaces) candidates.add(`${ns}|${w}`);
    }
    await Promise.all([...candidates].map(c => { const [ns, col] = c.split('|'); return tryCollection(ns, col); }));

    // Strategy 2: Galaxy keyword search with each word
    const searchTerms = [q, ...words.filter(w => w.length > 2)];
    const uniqueTerms = [...new Set(searchTerms)];
    const searchResults = await Promise.all(uniqueTerms.slice(0, 3).map(t => searchAnsibleModules(t).catch(() => [])));
    for (const collections of searchResults) {
      for (const col of collections.slice(0, 4)) {
        const k = `${col.namespace}.${col.collection}`;
        if (!collectionSet.has(k)) collectionSet.set(k, col);
      }
    }

    // Load modules from all found collections in parallel
    const allModules = [];
    const loads = [...collectionSet.values()].map(async (col) => {
      try {
        return await fetchAnsibleCollectionModules(col.namespace, col.collection);
      } catch { return []; }
    });
    const results = await Promise.all(loads);
    for (const mods of results) {
      for (const m of mods) {
        // Match any word against name, description, or collection
        const text = `${m.name} ${m.description} ${m.collection || ''}`.toLowerCase();
        if (words.every(w => text.includes(w))) {
          allModules.push(m);
        }
      }
    }
    const seen = new Set();
    return allModules.filter(m => { if (seen.has(m.id)) return false; seen.add(m.id); return true; });
  });
}

// ─── OPENTOFU / TERRAFORM ───────────────────────────────────────────────────

export async function searchTerraformProviders(query) {
  const key = `tf:providers:${query}`;
  return cached(key, async () => {
    const results = [];
    const seen = new Set();
    const addResult = (p) => {
      const id = `${p.namespace}/${p.provider}`;
      if (seen.has(id)) return;
      seen.add(id);
      results.push(p);
    };

    // Strategy 1: direct hashicorp lookup (most common providers)
    try {
      const directRes = await fetch(`/api/terraform/v1/providers/hashicorp/${encodeURIComponent(query)}`);
      if (directRes.ok) {
        const p = await directRes.json();
        if (p.name) {
          addResult({
            id: `${p.namespace}/${p.name}`,
            name: `${p.namespace}/${p.name}`,
            namespace: p.namespace,
            provider: p.name,
            description: p.description || '',
            version: p.version,
            downloads: p.downloads || 0,
            docsUrl: `https://registry.terraform.io/providers/${p.namespace}/${p.name}/latest/docs`,
            source: 'registry',
          });
        }
      }
    } catch {}

    // Strategy 2: v2 API with filter[name]
    try {
      const res = await fetch(
        `/api/terraform/v2/providers?filter%5Bname%5D=${encodeURIComponent(query)}&page%5Bsize%5D=15`
      );
      if (res.ok) {
        const data = await res.json();
        for (const item of (data.data || [])) {
          addResult({
            id: item.attributes?.['full-name'] || item.id,
            name: item.attributes?.['full-name'] || item.id,
            namespace: item.attributes?.namespace,
            provider: item.attributes?.name,
            description: item.attributes?.description || '',
            version: item.attributes?.version,
            downloads: item.attributes?.downloads || 0,
            docsUrl: `https://registry.terraform.io/providers/${item.attributes?.['full-name'] || item.id}/latest/docs`,
            source: 'registry',
          });
        }
      }
    } catch {}

    // Strategy 3: v2 with namespace filter (e.g. searching "hashicorp" lists all their providers)
    try {
      const res3 = await fetch(
        `/api/terraform/v2/providers?filter%5Bnamespace%5D=${encodeURIComponent(query)}&page%5Bsize%5D=15`
      );
      if (res3.ok) {
        const data3 = await res3.json();
        for (const item of (data3.data || [])) {
          addResult({
            id: item.attributes?.['full-name'] || item.id,
            name: item.attributes?.['full-name'] || item.id,
            namespace: item.attributes?.namespace,
            provider: item.attributes?.name,
            description: item.attributes?.description || '',
            version: item.attributes?.version,
            downloads: item.attributes?.downloads || 0,
            docsUrl: `https://registry.terraform.io/providers/${item.attributes?.['full-name'] || item.id}/latest/docs`,
            source: 'registry',
          });
        }
      }
    } catch {}

    // Sort by downloads descending — official/popular providers first
    results.sort((a, b) => (b.downloads || 0) - (a.downloads || 0));
    return results;
  });
}

export async function fetchTerraformProviderResources(namespace, provider) {
  const key = `tf:resources:${namespace}/${provider}`;
  return cached(key, async () => {
    const res = await fetch(
      `/api/terraform/v1/providers/${namespace}/${provider}`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const resources = [];
    for (const cat of (data.docs || [])) {
      if (cat.category === 'resources') {
        resources.push({
          id: `${provider}_${cat.title}`,
          name: `${provider}_${cat.title}`,
          slug: cat.slug || cat.title,
          docId: cat.id,
          subcategory: cat.subcategory || '',
          description: cat.title,
          docsUrl: `https://registry.terraform.io/providers/${namespace}/${provider}/latest/docs/resources/${cat.slug || cat.title}`,
        });
      }
    }
    return resources;
  });
}

export async function fetchTerraformResourceDoc(namespace, provider, resourceSlug, docId) {
  const key = `tf:doc:${namespace}/${provider}/${resourceSlug}`;
  return cached(key, async () => {
    const realUrl = `https://registry.terraform.io/providers/${namespace}/${provider}/latest/docs/resources/${resourceSlug}`;
    try {
      // Use v2 provider-docs/{id} endpoint — the only reliable way to get doc content
      if (docId) {
        const res = await fetch(`/api/terraform/v2/provider-docs/${docId}`);
        if (res.ok) {
          const d = await res.json();
          const content = d.data?.attributes?.content || '';
          if (content) {
            const params = parseTerraformDocParams(content);
            return { url: realUrl, params, markdown: content, description: d.data?.attributes?.title || '' };
          }
        }
      }
      return { url: realUrl, params: [], markdown: '', description: '' };
    } catch {
      return { url: realUrl, params: [], markdown: '', description: '' };
    }
  });
}

function parseTerraformDocParams(markdown) {
  const params = [];
  const argSection = markdown.split(/##\s*Argument\s*Reference/i)[1];
  if (!argSection) return params;
  const block = argSection.split(/##\s*Attribute[s]?\s*Reference/i)[0] || argSection.split(/^## /m)[0];
  const lineRegex = /\*\s*`([\w_]+)`\s*[-–—]*\s*\(?(Required|Optional)?\)?\s*[-–—]?\s*(.*)/gi;
  let m;
  let count = 0;
  while ((m = lineRegex.exec(block)) !== null && count < 40) {
    const name = m[1];
    if (['id', 'arn', 'self_link', 'project'].includes(name) && !m[2]) continue;
    params.push({
      name,
      type: 'text',
      required: /required/i.test(m[2] || ''),
      description: m[3]?.replace(/[`*]/g, '').trim().slice(0, 200) || '',
    });
    count++;
  }
  return params;
}

// ─── OPENTOFU FULLTEXT ───────────────────────────────────────────────────────

export async function fullTextSearchTerraformResources(query) {
  const key = `tf:fulltext:${query}`;
  return cached(key, async () => {
    const q = query.toLowerCase();
    const providers = await searchTerraformProviders(query);
    const top = providers.slice(0, 4);
    const allResources = [];
    const loads = top.map(async (prov) => {
      try {
        const res = await fetchTerraformProviderResources(prov.namespace, prov.provider);
        return res.map(r => ({ ...r, _provider: prov }));
      } catch { return []; }
    });
    const results = await Promise.all(loads);
    for (const resources of results) {
      for (const r of resources) {
        if (r.name.toLowerCase().includes(q) || r.description.toLowerCase().includes(q) ||
            (r.subcategory || '').toLowerCase().includes(q)) {
          allResources.push(r);
        }
      }
    }
    const seen = new Set();
    return allResources.filter(r => { if (seen.has(r.id)) return false; seen.add(r.id); return true; });
  });
}

// ─── POWERSHELL ─────────────────────────────────────────────────────────────
// Uses PS Gallery OData v2 API (XML) instead of NuGet JSON API

function parseODataXml(xml) {
  const entries = xml.match(/<entry>([\s\S]*?)<\/entry>/gi) || [];
  return entries.map(e => {
    const get = (tag) => {
      const m = e.match(new RegExp(`<d:${tag}[^>]*>(.*?)</d:${tag}>`, 's'));
      return m ? m[1].trim() : '';
    };
    const tagsStr = get('Tags');
    return {
      id: get('Id'),
      version: get('Version'),
      description: get('Description').replace(/&#xD;\n/g, ' ').slice(0, 300),
      authors: get('Authors'),
      tags: tagsStr ? tagsStr.split(/\s+/) : [],
      downloadCount: parseInt(get('DownloadCount') || '0', 10),
    };
  });
}

export async function searchPowerShellModules(query) {
  const key = `ps:search:${query}`;
  return cached(key, async () => {
    const url = `/api/psgallery/api/v2/Search()?$filter=IsLatestVersion&searchTerm='${encodeURIComponent(query)}'&targetFramework=''&includePrerelease=false&$skip=0&$top=20&$orderby=DownloadCount%20desc`;
    const res = await fetch(url);
    if (!res.ok) throw new Error('PowerShell Gallery nicht erreichbar');
    const xml = await res.text();
    const pkgs = parseODataXml(xml);
    return pkgs.map(p => ({
      id: p.id,
      name: p.id,
      description: p.description,
      version: p.version,
      authors: p.authors,
      tags: p.tags,
      docsUrl: `https://www.powershellgallery.com/packages/${p.id}`,
      source: 'gallery',
    }));
  });
}

export async function fetchPowerShellModuleCommands(moduleName) {
  const key = `ps:commands:${moduleName}`;
  return cached(key, async () => {
    try {
      const url = `/api/psgallery/api/v2/Search()?$filter=IsLatestVersion&searchTerm='${encodeURIComponent(moduleName)}'&targetFramework=''&includePrerelease=false&$skip=0&$top=5&$orderby=DownloadCount%20desc`;
      const res = await fetch(url);
      if (!res.ok) return [];
      const xml = await res.text();
      const pkgs = parseODataXml(xml);
      const pkg = pkgs.find(p => p.id.toLowerCase() === moduleName.toLowerCase()) || pkgs[0];
      if (!pkg) return [];
      const tags = pkg.tags || [];
      const cmdlets = tags
        .filter(t => /^PSCommand_/i.test(t) || /^PSCmdlet_/i.test(t))
        .map(t => t.replace(/^PS(Command|Cmdlet)_/i, ''));
      const functions = tags
        .filter(t => /^PSFunction_/i.test(t))
        .map(t => t.replace(/^PSFunction_/i, ''));
      const all = [...new Set([...cmdlets, ...functions])];
      if (all.length === 0) {
        return [{
          id: `${pkg.id}.main`,
          name: pkg.id,
          moduleName: pkg.id,
          description: pkg.description?.slice(0, 150) || `Module ${pkg.id}`,
          docsUrl: `https://www.powershellgallery.com/packages/${pkg.id}`,
        }];
      }
      return all.map(name => ({
        id: `${pkg.id}.${name}`,
        name,
        moduleName: pkg.id,
        description: `Cmdlet from ${pkg.id}`,
        docsUrl: `https://learn.microsoft.com/en-us/powershell/module/${pkg.id.toLowerCase()}/${name.toLowerCase()}`,
      }));
    } catch {
      return [];
    }
  });
}

export async function fetchPowerShellCmdletDoc(moduleName, cmdletName) {
  const key = `ps:doc:${moduleName}/${cmdletName}`;
  return cached(key, async () => {
    const realUrl = `https://learn.microsoft.com/en-us/powershell/module/${moduleName.toLowerCase()}/${cmdletName.toLowerCase()}`;
    const proxyUrl = `/api/ms-learn/en-us/powershell/module/${moduleName.toLowerCase()}/${cmdletName.toLowerCase()}`;
    try {
      const res = await fetch(proxyUrl);
      if (!res.ok) return { url: realUrl, params: [], description: '' };
      const html = await res.text();
      const params = parsePowerShellDocParams(html);
      const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
      return {
        url: realUrl,
        params,
        description: descMatch ? descMatch[1] : '',
      };
    } catch {
      return { url: realUrl, params: [], description: '' };
    }
  });
}

// ─── POWERSHELL FULLTEXT ─────────────────────────────────────────────────────

export async function fullTextSearchPowerShellCmdlets(query) {
  const key = `ps:fulltext:${query}`;
  return cached(key, async () => {
    const q = query.toLowerCase();
    const modules = await searchPowerShellModules(query);
    const top = modules.slice(0, 6);
    const allCmdlets = [];
    const loads = top.map(async (mod) => {
      try {
        const cmds = await fetchPowerShellModuleCommands(mod.name);
        return cmds;
      } catch { return []; }
    });
    const results = await Promise.all(loads);
    for (const cmds of results) {
      for (const c of cmds) {
        if (c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q) ||
            (c.moduleName || '').toLowerCase().includes(q)) {
          allCmdlets.push(c);
        }
      }
    }
    // If no cmdlet names matched, return all cmdlets from matching modules (description match is enough)
    if (allCmdlets.length === 0) {
      for (const cmds of results) {
        allCmdlets.push(...cmds);
      }
    }
    const seen = new Set();
    return allCmdlets.filter(c => { if (seen.has(c.id)) return false; seen.add(c.id); return true; });
  });
}

function parsePowerShellDocParams(html) {
  const params = [];
  const paramSection = html.split(/id="parameters"/i)[1];
  if (!paramSection) return params;
  // Remove <wbr> tags that break parameter names (e.g. -Script<wbr>Block -> -ScriptBlock)
  const cleaned = paramSection.replace(/<wbr\s*\/?>/gi, '');
  const block = cleaned.split(/<h2/i)[0] || cleaned;
  const hRegex = /<h3[^>]*>[\s\S]*?-([\w]+)[\s\S]*?<\/h3>([\s\S]*?)(?=<h3|<h2|$)/gi;
  let m;
  let count = 0;
  while ((m = hRegex.exec(block)) !== null && count < 30) {
    const name = m[1];
    if (['Confirm', 'WhatIf', 'Verbose', 'Debug', 'ErrorAction', 'ErrorVariable',
         'OutVariable', 'OutBuffer', 'WarningAction', 'WarningVariable',
         'InformationAction', 'InformationVariable', 'PipelineVariable',
         'ProgressAction'].includes(name)) continue;
    const body = m[2];
    const typeMatch = body.match(/Type:[\s\S]*?<[^>]+>([\w\[\]]+)/i);
    const reqMatch = body.match(/Required:\s*(True|False)/i);
    const descText = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
    params.push({
      name,
      type: 'text',
      required: reqMatch ? reqMatch[1] === 'True' : false,
      description: descText.split('Type:')[0]?.trim() || '',
      psType: typeMatch ? typeMatch[1] : 'String',
    });
    count++;
  }
  return params;
}
