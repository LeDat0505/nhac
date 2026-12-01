# Chạy wrangler (công cụ của Cloudflare) cho dự án.
# Ví dụ:  powershell -File .\scripts\wr.ps1 deploy
#         powershell -File .\scripts\wr.ps1 login
# Dùng Node portable ở thư mục cha "\.tools\node" nếu có, không thì dùng Node cài sẵn trên máy (cần Node 20+).
$repo = Split-Path $PSScriptRoot -Parent
$portable = Join-Path (Split-Path $repo -Parent) '.tools\node\node.exe'
$node = if (Test-Path $portable) { $env:PATH = (Split-Path $portable) + ';' + $env:PATH; $portable } else { 'node' }
Set-Location $repo
if (-not (Test-Path '.\node_modules\wrangler')) { 'Chưa cài thư viện. Chạy "npm install" trong thư mục dự án trước.'; exit 1 }
& $node '.\node_modules\wrangler\bin\wrangler.js' @args
