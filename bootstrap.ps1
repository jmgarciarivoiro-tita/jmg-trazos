# jmg-trazos · Fase 0 · Crea el repo en GitHub con ramas y protecciones (convenciones MJT)
# Uso: desde la carpeta del proyecto ->  .\bootstrap.ps1
# GitHub Pages gratis requiere repo público. El código no tiene secretos: la clave pública de Supabase
# va como variable del repo y los datos están protegidos por RLS. Con GitHub Pro podés usar -Visibility private.
param(
  [string]$Repo = "jmg-trazos",
  [ValidateSet("private","public")][string]$Visibility = "public",
  [string]$SupabaseUrl = "https://xtpmayemgnqsxgafrrfq.supabase.co",
  [string]$SupabaseAnonKey = "sb_publishable_vlm2r4hfnTSpD_uqcRlkbg_jmkkrALi"
)
$ErrorActionPreference = "Stop"

gh auth status | Out-Null
$owner = (gh api user --jq .login)

if (-not (Test-Path .git)) {
  git init -b production
  git add .
  git commit -m "chore (repo): #1 initial scaffold"
}

gh repo create "$owner/$Repo" --$Visibility --source . --remote origin --push
git push -u origin production

foreach ($b in @("staging","developer")) {
  git branch $b production 2>$null
  git push -u origin $b
}

gh repo edit "$owner/$Repo" --default-branch developer --delete-branch-on-merge `
  --enable-squash-merge --enable-merge-commit=false --enable-rebase-merge=false

# Protección: nada de push directo a production/staging; developer exige 1 aprobación
$protect = @{
  production = 0; staging = 0; developer = 1
}
foreach ($b in $protect.Keys) {
  $body = @{
    required_status_checks = $null
    enforce_admins = $false
    required_pull_request_reviews = @{ required_approving_review_count = $protect[$b] }
    restrictions = $null
    allow_force_pushes = $false
    allow_deletions = $false
  } | ConvertTo-Json -Depth 5
  $body | gh api -X PUT "repos/$owner/$Repo/branches/$b/protection" --input - | Out-Null
  Write-Host "Protegida: $b"
}

foreach ($l in @("fase-0","fase-1","fase-2","fase-3","fase-4","fase-5")) {
  gh label create $l --repo "$owner/$Repo" --force | Out-Null
}
# GitHub Pages con despliegue por Actions + variables públicas del build
gh api -X POST "repos/$owner/$Repo/pages" -f build_type=workflow 2>$null | Out-Null
# El entorno github-pages solo deja publicar desde la rama por defecto (developer): habilitamos production
$envBody = '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
$envBody | gh api -X PUT "repos/$owner/$Repo/environments/github-pages" --input - 2>$null | Out-Null
gh api -X POST "repos/$owner/$Repo/environments/github-pages/deployment-branch-policies" -f name=production 2>$null | Out-Null
gh variable set NEXT_PUBLIC_SUPABASE_URL      --repo "$owner/$Repo" --body $SupabaseUrl
gh variable set NEXT_PUBLIC_SUPABASE_ANON_KEY --repo "$owner/$Repo" --body $SupabaseAnonKey
gh workflow run deploy-pages.yml --repo "$owner/$Repo" --ref production 2>$null

Write-Host "Repo:  https://github.com/$owner/$Repo"
Write-Host "Web:   https://$owner.github.io/$Repo/  (primer deploy: 1-2 minutos)"
