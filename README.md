# dsh-memory

[![dsh.so 安全扫描](https://cdn.dsh.so/badge/dsh-memory-62.svg)](https://www.dsh.so/artifact/dsh-memory-62/?ref=badge)
[![dsh.so 安装验证 · DSH 0.2.3-alpha.2](https://cdn.dsh.so/badge/install/dsh-memory-62@0.2.3-alpha.2.svg)](https://www.dsh.so/artifact/dsh-memory-62/?ref=badge-install)
[![MIT 许可证](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

dsh-memory 是 DeepSeek Harness（DSH）的本地记忆插件。它将对话摘要、长期偏好和项目约定保存在本机，在相关对话中自动召回，并提供侧栏列表和 3D 记忆图谱。

## 安装

### Windows 一键安装

1. 启动一次 DSH 桌面端以初始化配置，然后完全退出 DSH。
2. [下载 Windows 安装包](https://github.com/Octidote/dsh-memory/releases/latest/download/dsh-memory-setup-windows.exe)，双击并确认安装目录。
3. 重新打开 DSH，在侧栏底部点击「记忆」。

安装程序使用 Windows 自带的 .NET Framework 4.x，内含插件文件，无需联网下载依赖，也无需单独安装 Git 或 Node.js。EXE 未使用 Windows 代码签名证书，系统可能显示未知发布者。可对照 [GitHub Releases](https://github.com/Octidote/dsh-memory/releases) 中的 SHA-256 校验下载文件。

程序优先读取 `DSH_HOME`，默认查找 `%USERPROFILE%\.dsh`，只操作 `profiles\desktop` 配置。未找到配置时可以选择包含 `profiles` 的 DSH 主目录。重复安装会校验文件，缺失或损坏时重新安装，拒绝覆盖更高版本。

升级前的旧插件和修改前的配置文件保留在 `profiles\desktop\.dsh-memory-backups\` 下。退出 DSH 后可在安装包所在目录运行 `.\dsh-memory-setup-windows.exe /uninstall` 卸载，保留记忆、备份和密钥。

### 从源码安装

需要 Node.js 20 或更高版本以及已初始化的 DSH 配置。可直接下载并解压源码 ZIP，在源码目录运行下方最后一条命令。使用 Git 时执行以下命令。

```powershell
git clone https://github.com/Octidote/dsh-memory.git
cd dsh-memory
node scripts/install.mjs desktop
```

脚本将插件复制到 `$DSH_HOME/profiles/desktop/node_modules/dsh-memory`，并登记到该配置的插件列表。重启 DSH 后，点击侧栏底部的「记忆」打开面板。使用其他配置时，将 `desktop` 换成对应名称。

> 请安装到配置目录中的真实路径。通过符号链接或目录联接安装，可能导致 DSH 无法解析 `@deepseek-ai/dsh-llm`。

### 更新

> **升级到 DSH 0.3 后侧栏无法加载？** 请使用 dsh-memory **0.20.1** 或更高版本。旧版的更新检查也可能受影响。此时先完全退出 DSH，在新版插件源码目录运行 `node scripts/install.mjs desktop`，再启动 DSH。使用 Web 配置时把 `desktop` 换成 `web`。无需清空或迁移记忆库。

从 **0.18.0** 起，插件会检查 GitHub 上的正式 Release。检测到带更新包的更高版本时，「记忆」旁会出现「更新」。点击后，插件会下载并校验更新包。看到「重启生效」后，重新打开 DSH 即可。更新保留本地记忆池。

从 **0.19.0** 起，更新包必须通过 Ed25519 签名校验，签名密钥与发布账号分离；校验失败或缺少签名的包会被拒绝。更新成功后旧版本会保留在 `node_modules/.dsh-memory-update/previous/`，新版本无法启动时可手动回滚。

**连续更新**。从 0.20.2 起，插件会在升级成功后用刚刚替换的版本刷新回滚副本。旧版升级时如果出现指向 `previous` 的 `EPERM` 或 `ENOTEMPTY`，请先退出 DSH，在新版源码目录执行一次 `node scripts/install.mjs desktop`，再重新启动 DSH。手动保存的其他备份不受影响。

早于 0.18.0 的版本需要先按上述安装步骤从新版源码手动升级一次。[GitHub Releases](https://github.com/Octidote/dsh-memory/releases)

## 使用

| 入口 | 操作 |
| --- | --- |
| **列表** | 按更新日期分组，每页最多 50 条。可按正文、标签或分类搜索整个记忆池。长文本会从命中词附近开始预览。 |
| **记忆详情** | 点击条目或在聚焦后按回车、空格键展开或收起。展开后可复制正文、更改分类、置顶、屏蔽、反馈或删除。 |
| **图谱** | 拖动旋转星云，滚轮缩放，右键拖动平移，双击重置视角。悬停查看摘要，点击星点高亮关联。打开「标签」可同时查看多条摘要。独立窗口还提供记忆详情和分类筛选。 |
| **设置 → 记录** | 暂停或恢复自动记录。暂停期间仍可搜索和召回已经保存的记忆。 |
| **设置 → 召回** | 切换经典或混合模式，输入查询查看候选、分数、覆盖率和命中原因。 |
| **设置 → 数据安全** | 查看读写状态、备份和持久化错误，校验、导入、导出或恢复加密备份。 |
| **设置 → 维护** | 查看质量统计或清空记忆池。 |

### 项目记忆与全局记忆

- **普通文件夹**从 0.24.0 起按会话工作目录的真实完整路径隔离。自动记录和默认保存的笔记都属于该目录。不同路径下的同名目录、父目录和子目录各自独立。可显式使用 `memory(action=save, scope=project)`。
- **Git 项目**按最近的 `.git` 文件或目录识别仓库根目录，无需调用 Git。仓库根目录和子目录共享记忆，独立检出目录彼此隔离。
- **升级兼容**保留已有记录的作用域，包括旧版本已标为全局的记录。仅缺少作用域的旧记录按原始工作目录识别归属。没有绝对工作目录时，显式保存项目记忆会提示错误。
- **全局记忆**可跨项目自动召回。用 `memory(action=save, scope=global)` 保存通用偏好，也可以直接告诉助手「把这条记为全局偏好」。
- 从 **0.21.0** 起，助手通过 `memory` 搜索、反馈和删除时只能访问当前项目与全局记忆，按 ID 或前缀操作也遵守相同范围。侧栏仍可查看和管理整个本地记忆池。
- 记忆池最多容纳 2500 条。满库时，显式保存会优先保留新笔记，淘汰权重最低的未置顶记录。全部置顶时，新增笔记会提示容量已满，自动记录会跳过无法容纳的新条目。
- **核心记忆**由你在列表中置顶。新会话第一步可注入最多两条符合当前作用域的核心记忆。屏蔽条目后，仍可在列表中查看。

### 记忆更正

同一项目或全局范围内，插件会识别简短、明确的中文设置陈述，例如「服务端口是 3000」和「服务端口改为 8080」。支持的字段包括默认编辑器、浏览器、模型、语言、包管理器、端口、主题、时区等。只处理新写入的明确陈述，不批量改写历史记录。提问、假设、临时尝试和助手回复不会作为自动更正的依据。

复杂事实可让助手先搜索原条目，再用 `memory(action=correct, id=原条目ID, text=更正后的完整内容)` 更正。新条目沿用原范围。旧条目显示「已被更正」，不再参与搜索注入、核心记忆和图谱，可在侧栏中查看或恢复。手动屏蔽的记录不会被自动恢复。已进入对话上下文的文字不会被追溯删除。

在标准模式等提供 `memory` 工具的预设下，助手可执行 `search`、`save`、`correct`、`forget` 和 `feedback`。连续三次标记「没用」且没有「有用」反馈的条目会暂停自动召回，标记「有用」可恢复。

### 界面预览

<p>
  <img src="docs/preview-ui-simple-list.png" width="44%" alt="深色模式下按日期分组的记忆列表">
  <img src="docs/preview-ui-detail.png" width="44%" alt="浅色模式下展开的对话、标签和管理操作">
</p>

列表中的提问和回答分行显示。上图使用示例数据。

![记忆星云与分类图例（示例数据）](docs/preview-graph3d-full.png)

从 **0.23.0** 起，图谱用星点表示记忆，颜色对应分类，亮星突出显示置顶或多次提及的内容。云气和星尘在本机生成。大图旋转时优先绘制强关联，停止后恢复全部连线。关闭自动旋转后，静止的图谱会停止重绘。

[内嵌图谱](docs/preview-graph3d-panel.png) · [设置与数据安全](docs/preview-ui17-settings.png)

## 记录与召回

插件对用户输入和助手最终回复做本地抽取式摘要，跳过工具调用等中间消息。入库前会遮蔽规则能识别的密钥、令牌和密码等敏感片段，并过滤纯寒暄、重复确认、仅含链接或代码块的片段，保留能识别的简短设置。显式保存笔记不受寒暄过滤影响。同一会话中，符合条件的提问与回复会在 15 分钟内合并成一条回合记忆。摘要可能省略细节，需长期保留的内容可以显式保存为笔记。

- **经典模式（默认）**用关键词、同义词、本地特征哈希向量和分类上下文排序。
- **混合模式**融合关键词、向量和标签排序，并按候选置信度和多样性筛选。
- 每轮第一步才会自动注入相关记忆。同一会话会避开重复注入，注入文本也会清理已知的伪指令模式。

摘要、分类、存储与召回都在本机运行，无需调用模型或嵌入 API。侧栏更新功能会访问 GitHub 获取发布信息和安装包。插件注入会话的召回片段会随交给 DSH 模型的提示一起处理。

## 数据与备份

数据位于 `$DSH_HOME/storages/dsh-memory/`。

| 路径 | 用途 |
| --- | --- |
| `memories.json` | AES-256-GCM 加密快照。 |
| `memories.json.journal.jsonl` | 加密追加日志。达到 200 条事件或 512 KiB 时合并为快照。 |
| `key.bin` | 本地加密密钥。迁移或手动备份时应一并保留，丢失后无法解密原有记忆。 |
| `config.json` | 记录开关、召回模式和阈值等设置。 |
| `backups/` | 加密快照备份，保留最近 16 份。 |
| `memories.json.lock` | 单写者锁。其他进程可以只读访问。 |

清空或恢复前，插件会先保存当前数据，再读回并核对备份。如果备份或校验失败，操作会中止。恢复会替换当前记忆池。备份文件上限为 **64 MiB**，按加密封装后的文件大小计算。导入、校验和恢复时会拒绝缺失记忆列表、正文无效或含同一作用域重复记录的归档，允许显式保存的空列表。导出的加密归档使用当前密钥，请妥善保存 `key.bin`，避免提交到仓库。能同时读取密钥与密文的人可以解密记忆。

多个 DSH 实例共享同一记忆库时，只有持有写锁的实例可以写入。只读实例在收到请求或处理对话时检查快照、日志和配置变化，即使还没有快照也能读取已写入的日志。原写入实例退出后，其他实例会在下次访问时尝试获取写锁，并重新读取磁盘数据后再写入。

<details>
<summary>存储与召回实现</summary>

- 旧版明文数据在加载时迁移为加密快照。日志事件通过 `revision` 与 `generation` 重放，末尾不完整的日志行会被**截断修复**（而不只是跳过），避免后续追加拼接成非法行导致存储锁定。快照损坏时插件拒绝加载并保留全部证据，不会用空快照覆盖。
- 记忆类型包括笔记（`note`）、对话摘要（`dialogue`）和合并回合（`episode`）。记录包括分类、标签、来源、召回次数和反馈计数。记忆池上限为 2500 条，淘汰时综合考虑重要度、时效和反馈；导入和恢复同样受此上限约束。
- 经典模式使用 384 维本地特征哈希向量。混合模式用 RRF 融合候选排名，可选的 `semantic` 特征默认关闭（其向量按需构建）。
- 70 条标注查询的评测结果如下。评测走与实际注入相同的闸门（最低分、覆盖率、margin、多样性），可用 `npm run eval` 复现。

| 模式 | Hit@1 | Hit@2 | MRR | 误召回率 |
| --- | ---: | ---: | ---: | ---: |
| 经典 | 96.7% | 98.3% | 0.975 | 0/10 |
| 混合 | 98.3% | 100% | 0.992 | 0/10 |

首条和前两条命中率按 60 条正例计算，误召回率按 10 条负例计算。补充集 `npm run eval:extra` 含 24 条正例和 20 条负例，两种模式均有 1 条误召回。以上为本地开发评测，不代表所有真实对话的准确率。

</details>

## 开发与发布

0.20.1 已使用 DSH 0.3.0-rc.2、rc.3、rc.4 的宿主依赖运行回归测试，并在 rc.4 Web 中验证侧栏搜索、分页、内嵌与独立图谱、设置。新版路由要求宿主提供已认证且仍有效的所有者身份；旧版继续通过 `connection.requestRejection` 检查请求。

```powershell
node scripts/install.mjs desktop
npm run check
npm test
npm run eval
npm run eval:extra
npm run bench:recall
```

测试通过 DSH 配置解析 `@deepseek-ai/*`，也可以设置 `DSH_MEMORY_HOST` 指向测试所用的已安装插件入口。测试使用临时记忆目录。更新测试每次生成一对临时 Ed25519 密钥，无需正式发布私钥。宿主入口在 [lib/index.js](lib/index.js)，侧栏客户端在 [lib/client.js](lib/client.js)，更新逻辑在 [lib/update.js](lib/update.js)。

发布时更新 `package.json` 的版本号，为对应提交创建同版本的 Git 标签，再生成并上传更新包。侧栏检查 GitHub 上的最新正式 Release。

```powershell
$env:DSH_MEMORY_SIGNING_KEY = 'path\to\release-private.pem'
npm run pack:update -- (Join-Path $env:TEMP 'dsh-memory-update.json')
```

将生成的 `dsh-memory-update.json` 作为 Release 附件上传。签名私钥必须离线保管，不要提交到仓库；`lib/update.js` 中内置的是对应的公钥。

Windows 发布时还需在 Windows 上编译并测试独立安装包。构建脚本使用 .NET Framework 的 C# 编译器，测试在临时 DSH 主目录中运行安装程序，安装进程的 PATH 指向空目录。

```powershell
$exe = Join-Path $env:TEMP 'dsh-memory-setup-windows.exe'
npm run pack:windows -- $exe
npm run test:windows -- $exe
Get-FileHash -Algorithm SHA256 $exe
```

将测试过的 EXE 与侧栏更新包一起上传，并在发布说明中列出 SHA-256。安装程序支持 `/quiet`，退出码 0 表示成功，1 表示操作失败，2 表示取消或参数无效。

## 许可证

[MIT](LICENSE)
