export function generateOpenTofuConfig(config) {
  const { providers, resources, variables, outputs, backend } = config;
  const files = {};

  // main.tf
  let main = '';
  if (providers && providers.length > 0) {
    main += 'terraform {\n  required_providers {\n';
    providers.forEach(p => {
      main += `    ${p.id} = {\n      source  = "${p.source}"\n      version = "${p.version}"\n    }\n`;
    });
    main += '  }\n';
    if (backend) {
      main += `\n  backend "${backend.type}" {\n`;
      Object.entries(backend.config || {}).forEach(([k, v]) => {
        if (v) main += `    ${k} = "${v}"\n`;
      });
      main += '  }\n';
    }
    main += '}\n\n';

    providers.forEach(p => {
      main += `provider "${p.id}" {\n`;
      if (p.id === 'azurerm') {
        main += '  features {}\n';
      }
      (p.configValues || []).forEach(cv => {
        if (cv.value) main += `  ${cv.name} = "${cv.value}"\n`;
      });
      main += '}\n\n';
    });
  }
  files['main.tf'] = main;

  // variables.tf
  let varsContent = '';
  if (variables && variables.length > 0) {
    variables.forEach(v => {
      varsContent += `variable "${v.name}" {\n`;
      if (v.description) varsContent += `  description = "${v.description}"\n`;
      varsContent += `  type        = ${v.type || 'string'}\n`;
      if (v.default !== undefined && v.default !== '') {
        if (v.type === 'number' || v.type === 'bool') {
          varsContent += `  default     = ${v.default}\n`;
        } else {
          varsContent += `  default     = "${v.default}"\n`;
        }
      }
      if (v.sensitive) varsContent += '  sensitive   = true\n';
      varsContent += '}\n\n';
    });
  }
  files['variables.tf'] = varsContent;

  // resources in main.tf or separate files
  let resourceContent = '';
  if (resources && resources.length > 0) {
    resources.forEach(r => {
      const resName = r.localName || r.name.replace(/[^a-z0-9_]/g, '_');
      resourceContent += `resource "${r.resourceType}" "${resName}" {\n`;
      Object.entries(r.params || {}).forEach(([key, value]) => {
        if (value === '' || value === undefined || value === null) return;
        if (key === 'tags') {
          resourceContent += '  tags = {\n';
          value.split('\n').forEach(line => {
            const trimmed = line.trim();
            if (trimmed) resourceContent += `    ${trimmed}\n`;
          });
          resourceContent += '  }\n';
        } else if (key === 'labels') {
          resourceContent += '  metadata {\n    labels = {\n';
          value.split('\n').forEach(line => {
            const trimmed = line.trim();
            if (trimmed) resourceContent += `      ${trimmed}\n`;
          });
          resourceContent += '    }\n  }\n';
        } else if (key === 'ingress' || key === 'egress') {
          resourceContent += `  ${key} {\n    ${value.split('\n').join('\n    ')}\n  }\n`;
        } else if (key === 'ports' && value.includes('\n')) {
          value.split('\n').forEach(line => {
            const [int_, ext_] = line.trim().split(':');
            if (int_ && ext_) {
              resourceContent += `  ports {\n    internal = ${int_.trim()}\n    external = ${ext_.trim()}\n  }\n`;
            }
          });
        } else if (typeof value === 'boolean') {
          resourceContent += `  ${key} = ${value}\n`;
        } else if (value === 'true' || value === 'false') {
          resourceContent += `  ${key} = ${value}\n`;
        } else if (!isNaN(value) && value !== '') {
          resourceContent += `  ${key} = ${value}\n`;
        } else if (value.startsWith('var.') || value.startsWith('aws_') || value.startsWith('azurerm_') || value.startsWith('google_') || value.includes('.id') || value.includes('.arn')) {
          resourceContent += `  ${key} = ${value}\n`;
        } else if (key === 'vpc_security_group_ids') {
          resourceContent += `  ${key} = [${value.split(',').map(s => `"${s.trim()}"`).join(', ')}]\n`;
        } else if (key === 'address_space') {
          resourceContent += `  ${key} = ["${value}"]\n`;
        } else {
          resourceContent += `  ${key} = "${value}"\n`;
        }
      });
      resourceContent += '}\n\n';
    });
  }
  files['resources.tf'] = resourceContent;

  // outputs.tf
  let outputContent = '';
  if (outputs && outputs.length > 0) {
    outputs.forEach(o => {
      outputContent += `output "${o.name}" {\n`;
      if (o.description) outputContent += `  description = "${o.description}"\n`;
      outputContent += `  value       = ${o.value}\n`;
      if (o.sensitive) outputContent += '  sensitive   = true\n';
      outputContent += '}\n\n';
    });
  }
  files['outputs.tf'] = outputContent;

  // terraform.tfvars
  let tfvars = '';
  if (variables && variables.length > 0) {
    variables.forEach(v => {
      if (v.tfvarValue !== undefined && v.tfvarValue !== '') {
        if (v.type === 'number' || v.type === 'bool') {
          tfvars += `${v.name} = ${v.tfvarValue}\n`;
        } else {
          tfvars += `${v.name} = "${v.tfvarValue}"\n`;
        }
      }
    });
  }
  files['terraform.tfvars'] = tfvars;

  return files;
}
