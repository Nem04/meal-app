param(
  [string]$OutputDirectory = "",
  [string]$ThreadId = "01a19b6b-5e39-7af0-989a-715ead0a4e93"
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
if ([string]::IsNullOrWhiteSpace($OutputDirectory)) {
  $OutputDirectory = Join-Path $repoRoot "exports"
}
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$bundleName = "meal-app-memory-$timestamp"
$bundleDir = Join-Path $OutputDirectory $bundleName
$zipPath = Join-Path $OutputDirectory "$bundleName.zip"
New-Item -ItemType Directory -Force -Path $bundleDir | Out-Null

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Write-TextFile {
  param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][AllowEmptyString()][string]$Text
  )
  $parent = Split-Path -Parent $Path
  if ($parent) {
    New-Item -ItemType Directory -Force -Path $parent | Out-Null
  }
  [System.IO.File]::WriteAllText($Path, $Text, $utf8NoBom)
}

function Copy-ProjectFile {
  param(
    [Parameter(Mandatory = $true)][string]$RelativePath
  )
  $source = Join-Path $repoRoot $RelativePath
  if (-not (Test-Path -LiteralPath $source)) {
    return
  }
  $destination = Join-Path $bundleDir $RelativePath
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
  Copy-Item -LiteralPath $source -Destination $destination -Force
}

$branch = (git -C $repoRoot rev-parse --abbrev-ref HEAD).Trim()
$head = (git -C $repoRoot rev-parse HEAD).Trim()
$headShort = (git -C $repoRoot rev-parse --short HEAD).Trim()
$remote = (git -C $repoRoot remote get-url origin).Trim()
$status = (git -C $repoRoot status --short --branch) -join "`n"
$recentLog = (git -C $repoRoot log -20 --oneline --decorate) -join "`n"

Write-TextFile -Path (Join-Path $bundleDir "repository-state\git-status.txt") -Text $status
Write-TextFile -Path (Join-Path $bundleDir "repository-state\git-log.txt") -Text $recentLog
Write-TextFile -Path (Join-Path $bundleDir "repository-state\git-remote.txt") -Text $remote

Copy-ProjectFile "README.md"
Copy-ProjectFile ".gitignore"
Copy-ProjectFile "docker-compose.yml"
Copy-ProjectFile "deploy\README.md"
Copy-ProjectFile "deploy\Caddyfile"
Copy-ProjectFile "deploy\.env.example"
Copy-ProjectFile "miniprogram\src\manifest.json"
Copy-ProjectFile "miniprogram\src\utils\http.js"
Copy-ProjectFile "backend\package.json"
Copy-ProjectFile "miniprogram\package.json"

$docsSource = Join-Path $repoRoot "docs"
if (Test-Path -LiteralPath $docsSource) {
  Copy-Item -LiteralPath $docsSource -Destination $bundleDir -Recurse -Force
}

$agentsPath = Join-Path $repoRoot "AGENTS.md"
if (Test-Path -LiteralPath $agentsPath) {
  Copy-ProjectFile "AGENTS.md"
} else {
  Write-TextFile -Path (Join-Path $bundleDir "AGENTS.md.status.txt") -Text (
    "本项目根目录当前没有 AGENTS.md。`n" +
    "长期约定主要保存在 README.md、docs/ 和本记忆包中的 PROJECT_MEMORY.md。`n"
  )
}

$projectMemory = @"
# 家庭点菜项目长期记忆

导出时间：$(Get-Date -Format "yyyy-MM-dd HH:mm:ss zzz")
仓库：$remote
分支：$branch
提交：$head

## 项目目标

基于微信小程序的家庭点餐系统，把“开饭、点菜、食材合并、备菜核对、库存、菜谱、日志”串成一条家庭协作链。主要用户为主厨、家人和未绑定身份的朋友。

## 不可破坏的业务规则

1. 点菜结果必须按规范食材名称和单位合并，不能出现三条相同的葱。
2. 备菜勾选只更新备菜状态，任何情况下都不能自动扣减库存。
3. 库存只由明确的人工增、减、盘点或确认后的批量录入改变。
4. 库存不推断保质期，不做隐式跨单位换算。
5. 菜谱“另存为我家版”是独立副本，编辑副本不能改变原版。
6. 日志和照片必须归属于具体饭局，删除饭局时同步清理对应记录和文件。
7. 未绑定微信进入朋友模式只能浏览，不能点菜、编辑、上传或删除。
8. 朋友模式响应不能暴露成员姓名、点菜提交人、日志正文和照片地址。
9. AppSecret、绑定口令、会话令牌和 SSH 私钥不得进入小程序包或公开仓库。

## 用户与权限

- 朋友：未绑定身份的微信用户，只读浏览。
- 家人：通过家人码绑定，可点菜和查看家庭数据，不能管理库存、菜谱和身份。
- 主厨：通过主厨码绑定，可开饭、结束点菜、维护库存和菜谱、上传日志照片。
- 同一角色码可绑定多个微信；每个微信保留自己的提交审计记录。

## 主要功能

- 微信 OpenID 登录、角色绑定、角色切换、退出登录和会话恢复。
- 开饭、点菜、成员提交审计、结束点菜、删除已点菜品和饭局归档。
- 食材规范化、按名称与单位合并、按菜明细和备菜汇总。
- 库存单条维护、盘点、批量文本解析和无单位食材录入。
- 菜谱新建、分类、搜索、食材与步骤编辑、加入菜单和另存我家版。
- 日志留言、评分、月历详情和每顿最多三张照片。

## 技术栈

- 小程序：uni-app、Vue 3、微信小程序 API。
- 后端：Node.js、原生 HTTP/路由、REST/JSON。
- 数据库：SQLite，使用事务与 WAL 处理家庭级并发。
- 部署：Docker Compose、Caddy、HTTPS。
- 生产 API：https://api.nemooooo.site
- 正式小程序 AppID：wx78b04ce0799de8a3

## 解析规则

- 支持阿拉伯数字、小数、分数和中文数量，例如 0.5、1/2、十二、一点五。
- 支持常见单位：斤、两、克、个、根、片、块、瓶、盒、杯、勺等。
- 无单位短食材允许默认数量 1、单位为空，例如蒜末、木耳、生姜、姜片、肉片。
- 只有数量没有名称（如 0.5勺）必须返回可理解的失败原因，不能静默写库。

## 验证命令

```powershell
cd backend
npm test

cd ..\miniprogram
npm test
npm run build:mp-weixin
```

小程序构建目录：miniprogram\dist\build\mp-weixin

## 发布提醒

- 后端改动需重建并重启 Docker app 容器。
- 小程序前端改动需重新构建，并在微信开发者工具上传新版本。
- 上传使用构建目录，不直接上传 miniprogram\src。

## 导出边界

本记忆包只包含显式选中的项目文档、配置模板、Git 状态和已跟踪代码快照。
不包含 deploy\.env.production、数据库文件、日志照片、私有 SSH 密钥、会话令牌或运行时缓存。
"@
Write-TextFile -Path (Join-Path $bundleDir "PROJECT_MEMORY.md") -Text $projectMemory

$conversationSummary = @"
# Codex 当前项目线程摘要

- 线程 ID：$ThreadId
- 线程标题：规划家庭点菜小程序
- 当前仓库提交：$headShort
- 线程导出的内容是技术摘要，不是 Codex 原始内部缓存。

## 已确认的长期决策

- 面向两人家庭起步，同时保留局域网和远程访问能力。
- 不做复杂账号体系，使用微信身份、主厨码和家人码绑定。
- 朋友模式只读；主厨负责管理和开饭；家人负责点菜与查看。
- 食材按规范名称和单位合并；跨单位不隐式换算。
- 备菜状态与库存事实严格分离。
- 菜谱采用版本化副本，“我家版”独立维护。
- 日志与照片归属于饭局，月历负责历史回顾。
- 文本解析采用确定性规则、结构化失败原因和人工确认，不自动猜测后写库。

## 已完成的工作范围

- 产品需求、UI 风格、后端架构、开发计划和小程序迁移文档。
- 微信 OpenID 登录、多微信角色绑定、朋友只读模式。
- 饭局、点菜、合并食材、备菜、库存、菜谱、日志和照片的完整链路。
- 生产 HTTPS 部署、正式 AppID、合法域名和 Docker 容器运行。
- 单元测试、接口测试、多账号验收和真机联调。

## 原始会话导出

Codex 原始线程仍由 Codex 客户端管理。如需逐条消息导出，请在当前线程的会话菜单中查找“导出/复制会话”入口；如果没有该入口，可在 Codex 中请求分页读取并整理为 Markdown。
"@
Write-TextFile -Path (Join-Path $bundleDir "CONVERSATION_SUMMARY.md") -Text $conversationSummary

$threadMetadata = [ordered]@{
  threadId = $ThreadId
  title = "规划家庭点菜小程序"
  repository = $remote
  branch = $branch
  commit = $head
  exportedAt = (Get-Date).ToString("o")
} | ConvertTo-Json -Depth 4
Write-TextFile -Path (Join-Path $bundleDir "thread-metadata.json") -Text $threadMetadata

$rehydratePrompt = @"
# 新线程接续提示

请先完整阅读：

1. AGENTS.md（如果存在）
2. README.md
3. PROJECT_MEMORY.md
4. CONVERSATION_SUMMARY.md
5. docs/ 下与当前任务相关的需求、架构和发布文档

然后检查 Git 状态并运行 backend 与 miniprogram 的完整测试。修改前先确认现有用户指令、业务红线和当前部署状态。
"@
Write-TextFile -Path (Join-Path $bundleDir "REHYDRATE_PROMPT.md") -Text $rehydratePrompt

$snapshotPath = Join-Path $bundleDir "repository-snapshot.zip"
git -C $repoRoot archive --format=zip -o $snapshotPath HEAD

$manifestFiles = Get-ChildItem -LiteralPath $bundleDir -Recurse -File |
  Where-Object { $_.FullName -ne (Join-Path $bundleDir "manifest.json") } |
  Sort-Object FullName |
  ForEach-Object {
    [ordered]@{
      path = $_.FullName.Substring($bundleDir.Length + 1).Replace("\", "/")
      size = $_.Length
      sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
  }

$manifest = [ordered]@{
  schemaVersion = 1
  generatedAt = (Get-Date).ToString("o")
  repository = $remote
  branch = $branch
  commit = $head
  threadId = $ThreadId
  files = @($manifestFiles)
} | ConvertTo-Json -Depth 6
Write-TextFile -Path (Join-Path $bundleDir "manifest.json") -Text $manifest

if (Test-Path -LiteralPath $zipPath) {
  Remove-Item -LiteralPath $zipPath -Force
}
Compress-Archive -LiteralPath $bundleDir -DestinationPath $zipPath -CompressionLevel Optimal

Write-Output $zipPath
