export const opentofuProviders = [
  {
    id: 'aws',
    name: 'AWS',
    source: 'hashicorp/aws',
    description: 'Amazon Web Services',
    version: '~> 5.0',
    configParams: [
      { name: 'region', type: 'text', required: true, description: 'AWS Region', default: 'eu-central-1' },
      { name: 'profile', type: 'text', description: 'AWS CLI profile' },
    ],
  },
  {
    id: 'azurerm',
    name: 'Azure',
    source: 'hashicorp/azurerm',
    description: 'Microsoft Azure',
    version: '~> 3.0',
    configParams: [
      { name: 'features', type: 'text', description: 'Features block (auto-generated)', hidden: true },
      { name: 'subscription_id', type: 'text', description: 'Azure Subscription ID' },
    ],
  },
  {
    id: 'google',
    name: 'Google Cloud',
    source: 'hashicorp/google',
    description: 'Google Cloud Platform',
    version: '~> 5.0',
    configParams: [
      { name: 'project', type: 'text', required: true, description: 'GCP Project ID' },
      { name: 'region', type: 'text', required: true, description: 'GCP Region', default: 'europe-west1' },
    ],
  },
  {
    id: 'kubernetes',
    name: 'Kubernetes',
    source: 'hashicorp/kubernetes',
    description: 'Kubernetes cluster management',
    version: '~> 2.0',
    configParams: [
      { name: 'config_path', type: 'text', description: 'Path to kubeconfig', default: '~/.kube/config' },
    ],
  },
  {
    id: 'docker',
    name: 'Docker',
    source: 'kreuzwerker/docker',
    description: 'Docker provider',
    version: '~> 3.0',
    configParams: [
      { name: 'host', type: 'text', description: 'Docker daemon host', default: 'unix:///var/run/docker.sock' },
    ],
  },
  {
    id: 'proxmox',
    name: 'Proxmox',
    source: 'telmate/proxmox',
    description: 'Proxmox Virtual Environment',
    version: '~> 3.0',
    configParams: [
      { name: 'pm_api_url', type: 'text', required: true, description: 'Proxmox API URL' },
      { name: 'pm_user', type: 'text', required: true, description: 'API User' },
      { name: 'pm_password', type: 'text', description: 'API Password (use var)' },
    ],
  },
];

export const opentofuResources = [
  // AWS
  {
    id: 'aws_instance',
    name: 'aws_instance',
    provider: 'aws',
    category: 'Compute',
    description: 'EC2 Instance',
    params: [
      { name: 'ami', type: 'text', required: true, description: 'AMI ID' },
      { name: 'instance_type', type: 'text', required: true, description: 'Instance type', default: 't3.micro' },
      { name: 'key_name', type: 'text', description: 'SSH key pair name' },
      { name: 'subnet_id', type: 'text', description: 'Subnet ID' },
      { name: 'vpc_security_group_ids', type: 'text', description: 'Security group IDs (comma-separated)' },
      { name: 'tags', type: 'textarea', description: 'Tags (key = "value" per line)' },
    ],
  },
  {
    id: 'aws_s3_bucket',
    name: 'aws_s3_bucket',
    provider: 'aws',
    category: 'Storage',
    description: 'S3 Bucket',
    params: [
      { name: 'bucket', type: 'text', required: true, description: 'Bucket name' },
      { name: 'tags', type: 'textarea', description: 'Tags' },
    ],
  },
  {
    id: 'aws_vpc',
    name: 'aws_vpc',
    provider: 'aws',
    category: 'Network',
    description: 'Virtual Private Cloud',
    params: [
      { name: 'cidr_block', type: 'text', required: true, description: 'CIDR block', default: '10.0.0.0/16' },
      { name: 'enable_dns_support', type: 'bool', default: true, description: 'Enable DNS support' },
      { name: 'enable_dns_hostnames', type: 'bool', default: true, description: 'Enable DNS hostnames' },
      { name: 'tags', type: 'textarea', description: 'Tags' },
    ],
  },
  {
    id: 'aws_subnet',
    name: 'aws_subnet',
    provider: 'aws',
    category: 'Network',
    description: 'VPC Subnet',
    params: [
      { name: 'vpc_id', type: 'text', required: true, description: 'VPC ID (e.g. aws_vpc.main.id)' },
      { name: 'cidr_block', type: 'text', required: true, description: 'CIDR block' },
      { name: 'availability_zone', type: 'text', description: 'AZ' },
      { name: 'map_public_ip_on_launch', type: 'bool', default: false, description: 'Auto-assign public IP' },
      { name: 'tags', type: 'textarea', description: 'Tags' },
    ],
  },
  {
    id: 'aws_security_group',
    name: 'aws_security_group',
    provider: 'aws',
    category: 'Network',
    description: 'Security Group',
    params: [
      { name: 'name', type: 'text', required: true, description: 'SG name' },
      { name: 'description', type: 'text', description: 'Description' },
      { name: 'vpc_id', type: 'text', description: 'VPC ID' },
      { name: 'ingress', type: 'textarea', description: 'Ingress rules (HCL block)' },
      { name: 'egress', type: 'textarea', description: 'Egress rules (HCL block)' },
    ],
  },
  {
    id: 'aws_iam_role',
    name: 'aws_iam_role',
    provider: 'aws',
    category: 'IAM',
    description: 'IAM Role',
    params: [
      { name: 'name', type: 'text', required: true, description: 'Role name' },
      { name: 'assume_role_policy', type: 'textarea', required: true, description: 'Assume role policy JSON' },
      { name: 'tags', type: 'textarea', description: 'Tags' },
    ],
  },
  {
    id: 'aws_lambda_function',
    name: 'aws_lambda_function',
    provider: 'aws',
    category: 'Compute',
    description: 'Lambda Function',
    params: [
      { name: 'function_name', type: 'text', required: true, description: 'Function name' },
      { name: 'role', type: 'text', required: true, description: 'IAM Role ARN' },
      { name: 'handler', type: 'text', required: true, description: 'Handler (e.g. index.handler)' },
      { name: 'runtime', type: 'select', options: ['nodejs20.x', 'python3.12', 'python3.11', 'java21', 'dotnet8', 'go1.x'], required: true, description: 'Runtime' },
      { name: 'filename', type: 'text', description: 'Path to deployment package' },
      { name: 'timeout', type: 'text', default: '3', description: 'Timeout in seconds' },
      { name: 'memory_size', type: 'text', default: '128', description: 'Memory in MB' },
    ],
  },
  // Azure
  {
    id: 'azurerm_resource_group',
    name: 'azurerm_resource_group',
    provider: 'azurerm',
    category: 'Core',
    description: 'Azure Resource Group',
    params: [
      { name: 'name', type: 'text', required: true, description: 'Resource group name' },
      { name: 'location', type: 'text', required: true, description: 'Azure region', default: 'westeurope' },
      { name: 'tags', type: 'textarea', description: 'Tags' },
    ],
  },
  {
    id: 'azurerm_virtual_network',
    name: 'azurerm_virtual_network',
    provider: 'azurerm',
    category: 'Network',
    description: 'Azure Virtual Network',
    params: [
      { name: 'name', type: 'text', required: true, description: 'VNet name' },
      { name: 'resource_group_name', type: 'text', required: true, description: 'Resource group' },
      { name: 'location', type: 'text', required: true, description: 'Location' },
      { name: 'address_space', type: 'text', required: true, description: 'Address space (e.g. 10.0.0.0/16)' },
    ],
  },
  {
    id: 'azurerm_linux_virtual_machine',
    name: 'azurerm_linux_virtual_machine',
    provider: 'azurerm',
    category: 'Compute',
    description: 'Azure Linux VM',
    params: [
      { name: 'name', type: 'text', required: true, description: 'VM name' },
      { name: 'resource_group_name', type: 'text', required: true, description: 'Resource group' },
      { name: 'location', type: 'text', required: true, description: 'Location' },
      { name: 'size', type: 'text', required: true, description: 'VM size', default: 'Standard_B1s' },
      { name: 'admin_username', type: 'text', required: true, description: 'Admin username' },
    ],
  },
  // GCP
  {
    id: 'google_compute_instance',
    name: 'google_compute_instance',
    provider: 'google',
    category: 'Compute',
    description: 'GCE Instance',
    params: [
      { name: 'name', type: 'text', required: true, description: 'Instance name' },
      { name: 'machine_type', type: 'text', required: true, description: 'Machine type', default: 'e2-micro' },
      { name: 'zone', type: 'text', required: true, description: 'Zone', default: 'europe-west1-b' },
      { name: 'image', type: 'text', required: true, description: 'Boot disk image' },
    ],
  },
  // Kubernetes
  {
    id: 'kubernetes_namespace',
    name: 'kubernetes_namespace',
    provider: 'kubernetes',
    category: 'Core',
    description: 'Kubernetes Namespace',
    params: [
      { name: 'name', type: 'text', required: true, description: 'Namespace name' },
      { name: 'labels', type: 'textarea', description: 'Labels (key = "value" per line)' },
    ],
  },
  {
    id: 'kubernetes_deployment',
    name: 'kubernetes_deployment',
    provider: 'kubernetes',
    category: 'Workloads',
    description: 'Kubernetes Deployment',
    params: [
      { name: 'name', type: 'text', required: true, description: 'Deployment name' },
      { name: 'namespace', type: 'text', description: 'Namespace', default: 'default' },
      { name: 'replicas', type: 'text', description: 'Number of replicas', default: '1' },
      { name: 'image', type: 'text', required: true, description: 'Container image' },
      { name: 'container_port', type: 'text', description: 'Container port' },
    ],
  },
  // Docker
  {
    id: 'docker_container_tf',
    name: 'docker_container',
    provider: 'docker',
    category: 'Containers',
    description: 'Docker Container',
    params: [
      { name: 'name', type: 'text', required: true, description: 'Container name' },
      { name: 'image', type: 'text', required: true, description: 'Image reference' },
      { name: 'ports', type: 'textarea', description: 'Port mappings (internal:external per line)' },
      { name: 'env', type: 'textarea', description: 'Environment variables' },
      { name: 'restart', type: 'select', options: ['no', 'on-failure', 'always', 'unless-stopped'], description: 'Restart policy' },
    ],
  },
];

export const opentofuResourceCategories = [...new Set(opentofuResources.map(r => r.category))];
