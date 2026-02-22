export const powershellModules = [
  {
    id: 'ps_file_ops',
    name: 'File Operations',
    category: 'Filesystem',
    description: 'File and folder management',
    cmdlets: [
      {
        id: 'copy_item',
        name: 'Copy-Item',
        description: 'Copy files or directories',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'Source path' },
          { name: 'Destination', type: 'text', required: true, description: 'Destination path' },
          { name: 'Recurse', type: 'bool', default: false, description: 'Copy recursively' },
          { name: 'Force', type: 'bool', default: false, description: 'Force overwrite' },
        ],
      },
      {
        id: 'new_item',
        name: 'New-Item',
        description: 'Create files or directories',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'Path to create' },
          { name: 'ItemType', type: 'select', options: ['File', 'Directory', 'SymbolicLink'], required: true, description: 'Item type' },
          { name: 'Value', type: 'text', description: 'Content (for files)' },
          { name: 'Force', type: 'bool', default: false, description: 'Force create' },
        ],
      },
      {
        id: 'remove_item',
        name: 'Remove-Item',
        description: 'Delete files or directories',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'Path to remove' },
          { name: 'Recurse', type: 'bool', default: false, description: 'Remove recursively' },
          { name: 'Force', type: 'bool', default: false, description: 'Force remove' },
        ],
      },
      {
        id: 'get_content',
        name: 'Get-Content',
        description: 'Read file contents',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'File path' },
          { name: 'Tail', type: 'text', description: 'Last N lines' },
          { name: 'Encoding', type: 'select', options: ['UTF8', 'ASCII', 'Unicode', 'UTF32'], description: 'Encoding' },
        ],
      },
      {
        id: 'set_content',
        name: 'Set-Content',
        description: 'Write content to file',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'File path' },
          { name: 'Value', type: 'textarea', required: true, description: 'Content to write' },
          { name: 'Encoding', type: 'select', options: ['UTF8', 'ASCII', 'Unicode', 'UTF32'], description: 'Encoding' },
        ],
      },
    ],
  },
  {
    id: 'ps_services',
    name: 'Service Management',
    category: 'System',
    description: 'Windows service management',
    cmdlets: [
      {
        id: 'get_service',
        name: 'Get-Service',
        description: 'Get service status',
        params: [
          { name: 'Name', type: 'text', description: 'Service name (supports wildcards)' },
          { name: 'DisplayName', type: 'text', description: 'Display name' },
        ],
      },
      {
        id: 'start_service',
        name: 'Start-Service',
        description: 'Start a service',
        params: [
          { name: 'Name', type: 'text', required: true, description: 'Service name' },
          { name: 'PassThru', type: 'bool', default: false, description: 'Return service object' },
        ],
      },
      {
        id: 'stop_service',
        name: 'Stop-Service',
        description: 'Stop a service',
        params: [
          { name: 'Name', type: 'text', required: true, description: 'Service name' },
          { name: 'Force', type: 'bool', default: false, description: 'Force stop dependent services' },
        ],
      },
      {
        id: 'restart_service',
        name: 'Restart-Service',
        description: 'Restart a service',
        params: [
          { name: 'Name', type: 'text', required: true, description: 'Service name' },
          { name: 'Force', type: 'bool', default: false, description: 'Force restart' },
        ],
      },
      {
        id: 'set_service',
        name: 'Set-Service',
        description: 'Configure a service',
        params: [
          { name: 'Name', type: 'text', required: true, description: 'Service name' },
          { name: 'StartupType', type: 'select', options: ['Automatic', 'Boot', 'Disabled', 'Manual', 'System'], description: 'Startup type' },
          { name: 'Status', type: 'select', options: ['Running', 'Stopped', 'Paused'], description: 'Desired status' },
        ],
      },
    ],
  },
  {
    id: 'ps_process',
    name: 'Process Management',
    category: 'System',
    description: 'Process management',
    cmdlets: [
      {
        id: 'get_process',
        name: 'Get-Process',
        description: 'Get running processes',
        params: [
          { name: 'Name', type: 'text', description: 'Process name' },
          { name: 'Id', type: 'text', description: 'Process ID' },
        ],
      },
      {
        id: 'start_process',
        name: 'Start-Process',
        description: 'Start a process',
        params: [
          { name: 'FilePath', type: 'text', required: true, description: 'Executable path' },
          { name: 'ArgumentList', type: 'text', description: 'Arguments' },
          { name: 'WorkingDirectory', type: 'text', description: 'Working directory' },
          { name: 'Wait', type: 'bool', default: false, description: 'Wait for completion' },
          { name: 'NoNewWindow', type: 'bool', default: false, description: 'No new window' },
        ],
      },
      {
        id: 'stop_process',
        name: 'Stop-Process',
        description: 'Stop a process',
        params: [
          { name: 'Name', type: 'text', description: 'Process name' },
          { name: 'Id', type: 'text', description: 'Process ID' },
          { name: 'Force', type: 'bool', default: false, description: 'Force stop' },
        ],
      },
    ],
  },
  {
    id: 'ps_registry',
    name: 'Registry',
    category: 'System',
    description: 'Windows Registry management',
    cmdlets: [
      {
        id: 'get_itemproperty',
        name: 'Get-ItemProperty',
        description: 'Read registry value',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'Registry path' },
          { name: 'Name', type: 'text', description: 'Value name' },
        ],
      },
      {
        id: 'set_itemproperty',
        name: 'Set-ItemProperty',
        description: 'Set registry value',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'Registry path' },
          { name: 'Name', type: 'text', required: true, description: 'Value name' },
          { name: 'Value', type: 'text', required: true, description: 'Value data' },
          { name: 'Type', type: 'select', options: ['String', 'DWord', 'QWord', 'Binary', 'MultiString', 'ExpandString'], description: 'Value type' },
        ],
      },
      {
        id: 'new_itemproperty',
        name: 'New-ItemProperty',
        description: 'Create registry value',
        params: [
          { name: 'Path', type: 'text', required: true, description: 'Registry path' },
          { name: 'Name', type: 'text', required: true, description: 'Value name' },
          { name: 'Value', type: 'text', required: true, description: 'Value data' },
          { name: 'PropertyType', type: 'select', options: ['String', 'DWord', 'QWord', 'Binary', 'MultiString', 'ExpandString'], description: 'Value type' },
        ],
      },
    ],
  },
  {
    id: 'ps_network',
    name: 'Networking',
    category: 'Network',
    description: 'Network configuration and testing',
    cmdlets: [
      {
        id: 'test_connection',
        name: 'Test-Connection',
        description: 'Ping / test connectivity',
        params: [
          { name: 'ComputerName', type: 'text', required: true, description: 'Target hostname/IP' },
          { name: 'Count', type: 'text', default: '4', description: 'Ping count' },
          { name: 'Quiet', type: 'bool', default: false, description: 'Return boolean only' },
        ],
      },
      {
        id: 'test_netconnection',
        name: 'Test-NetConnection',
        description: 'Test TCP connectivity',
        params: [
          { name: 'ComputerName', type: 'text', required: true, description: 'Target hostname/IP' },
          { name: 'Port', type: 'text', description: 'TCP port' },
        ],
      },
      {
        id: 'invoke_webrequest',
        name: 'Invoke-WebRequest',
        description: 'HTTP/HTTPS request',
        params: [
          { name: 'Uri', type: 'text', required: true, description: 'URL' },
          { name: 'Method', type: 'select', options: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'], default: 'GET', description: 'HTTP Method' },
          { name: 'Body', type: 'textarea', description: 'Request body' },
          { name: 'ContentType', type: 'text', description: 'Content type' },
          { name: 'OutFile', type: 'text', description: 'Save response to file' },
        ],
      },
      {
        id: 'invoke_restmethod',
        name: 'Invoke-RestMethod',
        description: 'REST API request',
        params: [
          { name: 'Uri', type: 'text', required: true, description: 'API URL' },
          { name: 'Method', type: 'select', options: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'], default: 'GET', description: 'HTTP Method' },
          { name: 'Body', type: 'textarea', description: 'Request body' },
          { name: 'ContentType', type: 'text', default: 'application/json', description: 'Content type' },
          { name: 'Headers', type: 'textarea', description: 'Headers (hashtable format)' },
        ],
      },
    ],
  },
  {
    id: 'ps_ad',
    name: 'Active Directory',
    category: 'Identity',
    description: 'Active Directory management',
    cmdlets: [
      {
        id: 'get_aduser',
        name: 'Get-ADUser',
        description: 'Get AD user(s)',
        params: [
          { name: 'Identity', type: 'text', description: 'User identity (SAM, DN, SID)' },
          { name: 'Filter', type: 'text', description: 'LDAP filter', default: '*' },
          { name: 'Properties', type: 'text', description: 'Properties to retrieve (comma-separated)' },
          { name: 'SearchBase', type: 'text', description: 'Search base OU' },
        ],
      },
      {
        id: 'new_aduser',
        name: 'New-ADUser',
        description: 'Create AD user',
        params: [
          { name: 'Name', type: 'text', required: true, description: 'Full name' },
          { name: 'SamAccountName', type: 'text', required: true, description: 'SAM account name' },
          { name: 'UserPrincipalName', type: 'text', description: 'UPN (user@domain)' },
          { name: 'GivenName', type: 'text', description: 'First name' },
          { name: 'Surname', type: 'text', description: 'Last name' },
          { name: 'Path', type: 'text', description: 'OU path' },
          { name: 'Enabled', type: 'bool', default: true, description: 'Enable account' },
          { name: 'AccountPassword', type: 'text', description: 'Initial password (use SecureString)' },
        ],
      },
      {
        id: 'set_aduser',
        name: 'Set-ADUser',
        description: 'Modify AD user',
        params: [
          { name: 'Identity', type: 'text', required: true, description: 'User identity' },
          { name: 'Description', type: 'text', description: 'Description' },
          { name: 'Department', type: 'text', description: 'Department' },
          { name: 'Title', type: 'text', description: 'Job title' },
          { name: 'Enabled', type: 'bool', description: 'Enable/disable' },
        ],
      },
      {
        id: 'get_adgroup',
        name: 'Get-ADGroup',
        description: 'Get AD group(s)',
        params: [
          { name: 'Identity', type: 'text', description: 'Group identity' },
          { name: 'Filter', type: 'text', description: 'LDAP filter', default: '*' },
        ],
      },
      {
        id: 'add_adgroupmember',
        name: 'Add-ADGroupMember',
        description: 'Add member to AD group',
        params: [
          { name: 'Identity', type: 'text', required: true, description: 'Group identity' },
          { name: 'Members', type: 'text', required: true, description: 'Members to add (comma-separated)' },
        ],
      },
    ],
  },
  {
    id: 'ps_scheduled_tasks',
    name: 'Scheduled Tasks',
    category: 'System',
    description: 'Task Scheduler management',
    cmdlets: [
      {
        id: 'register_scheduledtask',
        name: 'Register-ScheduledTask',
        description: 'Create a scheduled task',
        params: [
          { name: 'TaskName', type: 'text', required: true, description: 'Task name' },
          { name: 'Action', type: 'text', required: true, description: 'Action (script/command path)' },
          { name: 'Trigger', type: 'text', required: true, description: 'Trigger (e.g. Daily, AtStartup)' },
          { name: 'RunLevel', type: 'select', options: ['Limited', 'Highest'], default: 'Limited', description: 'Run level' },
          { name: 'User', type: 'text', description: 'Run as user' },
        ],
      },
      {
        id: 'get_scheduledtask',
        name: 'Get-ScheduledTask',
        description: 'Get scheduled tasks',
        params: [
          { name: 'TaskName', type: 'text', description: 'Task name (wildcard supported)' },
          { name: 'TaskPath', type: 'text', description: 'Task folder path' },
        ],
      },
    ],
  },
  {
    id: 'ps_dsc',
    name: 'DSC (Desired State)',
    category: 'Configuration',
    description: 'Desired State Configuration',
    cmdlets: [
      {
        id: 'dsc_config',
        name: 'DSC Configuration',
        description: 'Create a DSC configuration block',
        params: [
          { name: 'ConfigName', type: 'text', required: true, description: 'Configuration name' },
          { name: 'NodeName', type: 'text', required: true, description: 'Target node', default: 'localhost' },
          { name: 'Resources', type: 'textarea', required: true, description: 'DSC Resources (one per line: Type Name)' },
        ],
      },
    ],
  },
];

export const powershellCategories = [...new Set(powershellModules.map(m => m.category))];
