# InfraCode Builder

Interaktiver Baukasten zum Erstellen von **Ansible Playbooks**, **OpenTofu/Terraform**-Konfigurationen und **PowerShell**-Skripten nach Best Practice.

## Features

- **Ansible Builder** — Playbooks, Tasks, Rollen, Variablen-Dateien. 27+ Module (apt, yum, copy, template, service, docker, win_shell, win_powershell, …). PowerShell-Code direkt in Ansible-Tasks integrierbar.
- **OpenTofu Builder** — Provider (AWS, Azure, GCP, Kubernetes, Docker, Proxmox), Ressourcen, Variablen, Outputs, Backend-Konfiguration. Generiert `main.tf`, `variables.tf`, `resources.tf`, `outputs.tf`, `terraform.tfvars`.
- **PowerShell Builder** — Cmdlets aus 8 Kategorien (Filesystem, System, Netzwerk, AD, Registry, DSC, …). Script-Parameter, Try/Catch, Logging, Pipeline-Support.
- **Online-Suche** — Ansible Galaxy, Terraform Registry, PowerShell Gallery durchsuchen (wenn online).
- **Offline-fähig** — Alle lokalen Module funktionieren ohne Internetverbindung.
- **Export** — Einzelne Dateien kopieren/downloaden oder alle als ZIP exportieren.
- **Modernes UI** — Dark Theme, Drag & Drop Reihenfolge, Syntax-Highlighting, Tabs pro Datei.

## Starten

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Technologie

- React 19 + Vite
- TailwindCSS v4
- Lucide Icons
- react-syntax-highlighter
- js-yaml, jszip, file-saver
