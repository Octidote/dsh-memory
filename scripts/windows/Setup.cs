using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using JsonObject = System.Collections.Generic.Dictionary<string, object>;

internal static class Setup
{
    const string Plugin = "dsh-memory";
    const string Title = "dsh-memory  " + Payload.Version;
    static readonly Encoding Utf8 = new UTF8Encoding(false, true);
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    [STAThread]
    static int Main(string[] args)
    {
        bool quiet = args.Contains("/quiet");
        bool remove = args.Contains("/uninstall");
        if (args.Any(arg => arg != "/quiet" && arg != "/uninstall")) return 2;
        try
        {
            var home = Environment.GetEnvironmentVariable("DSH_HOME");
            var user = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (String.IsNullOrWhiteSpace(home)) home = Path.Combine(user, ".dsh");
            else if (home == "~") home = user;
            else if (home.StartsWith("~/") || home.StartsWith(@"~\")) home = user + home.Substring(1);
            home = Path.GetFullPath(home);
            if (!File.Exists(Manifest(home)) && !quiet)
            {
                using (var picker = new FolderBrowserDialog())
                {
                    picker.Description = "找不到 DSH 桌面配置。请选择包含 profiles 的 .dsh 目录。首次使用请先启动一次 DSH 桌面端。";
                    picker.ShowNewFolderButton = false;
                    if (picker.ShowDialog() != DialogResult.OK) return 2;
                    home = picker.SelectedPath;
                }
            }
            if (!File.Exists(Manifest(home)))
                throw new InvalidDataException("未找到桌面配置，请先启动一次 DSH。\n" + Manifest(home));
            if (!quiet)
            {
                string action = remove ? "卸载" : "安装或更新";
                string message = "是否" + action + "当前用户的 DSH 桌面记忆插件？\n\n" +
                    Path.GetDirectoryName(Manifest(home)) + "\n\n请先完全退出 DSH。现有记忆和设置会保留。";
                if (MessageBox.Show(message, Title, MessageBoxButtons.OKCancel, MessageBoxIcon.Information)
                    != DialogResult.OK) return 2;
            }
            bool created;
            string result;
            using (var mutex = new Mutex(true, @"Local\Octidote.dsh-memory.setup", out created))
            {
                if (!created) throw new IOException("另一个安装程序正在运行。");
                result = Apply(home, remove);
            }
            if (!quiet) MessageBox.Show(result, Title, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 0;
        }
        catch (Exception e)
        {
            if (!quiet) MessageBox.Show("操作未完成。请完全退出 DSH 并检查配置目录。\n\n" + e.Message,
                Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    static string Manifest(string home)
    {
        return Path.Combine(home, "profiles", "desktop", "package.json");
    }

    static void CheckPath(string path)
    {
        try
        {
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("无法安装到链接目录或文件。\n" + path);
        }
        catch (FileNotFoundException) { }
        catch (DirectoryNotFoundException) { }
    }

    static JsonObject Child(JsonObject parent, string key)
    {
        object value;
        if (!parent.TryGetValue(key, out value)) parent[key] = value = new JsonObject();
        var obj = value as JsonObject;
        if (obj == null) throw new InvalidDataException("无效的配置项 " + key);
        return obj;
    }

    static JsonObject ReadJson(string path)
    {
        var obj = Json.DeserializeObject(File.ReadAllText(path, Utf8)) as JsonObject;
        if (obj == null) throw new InvalidDataException("无效的配置文件 " + path);
        return obj;
    }

    const string LocalPath = ".dsh-memory-local/node_modules/dsh-memory";

    static bool Register(JsonObject manifest, string target, bool remove)
    {
        object name;
        if ((!manifest.TryGetValue("name", out name) || name as string != "dsh-profile-desktop")
            && !manifest.ContainsKey("dsh"))
            throw new InvalidDataException("此目录不是 DSH 桌面配置。");
        var profile = Child(Child(manifest, "dsh"), "profile");
        object value;
        var bundles = profile.TryGetValue("bundles", out value) ? value as object[] : new object[0];
        if (bundles == null) throw new InvalidDataException("无效的 dsh.profile.bundles 列表。");
        var updated = bundles.Where(b => b as string != Plugin).ToList();
        int count = bundles.Length - updated.Count;
        bool change = count != (remove ? 0 : 1);
        if (change)
        {
            if (!remove) updated.Add(Plugin);
            profile["bundles"] = updated;
        }
        if (remove && !manifest.ContainsKey("dependencies")) return change;
        var deps = Child(manifest, "dependencies");
        if (deps.TryGetValue(Plugin, out value))
        {
            // Accept the absolute path produced by DSH's own plugin manager.
            string spec = (value as string ?? "").Replace('\\', '/');
            if (spec != "link:./" + LocalPath && spec != "link:" + LocalPath
                && !String.Equals(spec, "link:" + target.Replace('\\', '/'), StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("已由其他来源管理 dsh-memory，请先在 DSH 中确认安装来源。");
            if (remove) { deps.Remove(Plugin); change = true; }
        }
        else if (!remove)
        {
            deps.Add(Plugin, "link:./" + LocalPath);
            change = true;
        }
        return change;
    }

    static string Digest(string file)
    {
        using (var sha = SHA256.Create())
        using (var stream = File.OpenRead(file))
            return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "").ToLowerInvariant();
    }

    static void Extract(string stage)
    {
        Directory.CreateDirectory(Path.Combine(stage, "lib"));
        for (int i = 0; i < Payload.Paths.Length; i++)
        {
            string path = Path.Combine(stage, Payload.Paths[i]);
            using (var input = Assembly.GetExecutingAssembly().GetManifestResourceStream("file" + i))
            using (var output = File.Open(path, FileMode.CreateNew, FileAccess.Write))
                input.CopyTo(output);
            if (Digest(path) != Payload.Hashes[i])
                throw new InvalidDataException("安装文件校验失败，请重新下载。");
        }
    }

    static string Apply(string home, bool remove)
    {
        string manifest = Manifest(home);
        string profile = Path.GetDirectoryName(manifest);
        string modules = Path.Combine(profile, "node_modules");
        string entry = Path.Combine(modules, Plugin);
        string local = Path.Combine(profile, ".dsh-memory-local");
        string packages = Path.Combine(local, "node_modules");
        string target = Path.Combine(packages, Plugin);
        string history = Path.Combine(profile, ".dsh-memory-backups");
        string lockfile = Path.Combine(profile, "pnpm-lock.yaml");
        foreach (string path in new[] { home, Path.Combine(home, "profiles"), profile, manifest,
                                        modules, local, packages, target, history, lockfile })
            CheckPath(path);

        byte[] original = File.ReadAllBytes(manifest);
        var config = ReadJson(manifest);
        bool change = Register(config, target, remove);
        byte[] oldLock = File.Exists(lockfile) ? File.ReadAllBytes(lockfile) : null;
        string spec = remove ? null : (string)Child(config, "dependencies")[Plugin];
        string newLock = oldLock == null ? null : ProfileLock.Edit(Utf8.GetString(oldLock), spec, remove);
        bool linked = Junction.IsManaged(entry, target);
        bool legacy = !linked && Directory.Exists(entry);
        if (legacy && Directory.Exists(target))
            throw new IOException("检测到两份独立的插件，请先确认要保留的版本。");
        string source = legacy ? entry : target;
        bool installed = Directory.Exists(source);
        if (installed)
        {
            CheckPath(Path.Combine(source, "package.json"));
            var existing = ReadJson(Path.Combine(source, "package.json"));
            Version version;
            if (existing["name"] as string != Plugin || !Version.TryParse(existing["version"] as string, out version))
                throw new InvalidDataException("插件目录包含其他文件或版本信息无效。");
            var requested = new Version(Payload.Version);
            if (!remove && version > requested)
                throw new InvalidOperationException("已安装更高版本 " + version + "，已取消降级。");
            if (!remove && linked && !change && newLock == null && version == requested)
            {
                CheckPath(Path.Combine(target, "lib"));
                bool same = true;
                for (int i = 0; i < Payload.Paths.Length; i++)
                {
                    string path = Path.Combine(target, Payload.Paths[i]);
                    CheckPath(path);
                    if (!File.Exists(path) || Digest(path) != Payload.Hashes[i]) same = false;
                }
                if (same) return "当前版本已安装，文件校验通过。";
            }
        }
        else if (remove && !change && !linked && newLock == null) return "当前未安装记忆插件。";

        // Stage beside the target so all moves stay on one volume. Keep the
        // original package and profile outside node_modules for recovery.
        string id = DateTime.UtcNow.ToString("yyyyMMdd-HHmmss") + "-" + Guid.NewGuid().ToString("N");
        string backup = Path.Combine(history, id);
        string previous = Path.Combine(backup, Plugin);
        string stage = Path.Combine(profile, ".dsh-memory-stage-" + id);
        string tempLink = Path.Combine(profile, ".dsh-memory-link-" + id);
        string pending = Path.Combine(profile, ".dsh-memory-profile-" + id + ".tmp");
        string lockTemp = pending + ".yaml";
        string lockBackup = Path.Combine(backup, "pnpm-lock.yaml");
        bool lockChanged = false;
        bool moved = false, placed = false, addedLink = false, removedLink = false;
        bool committed = false;
        try
        {
            if (!remove)
            {
                Directory.CreateDirectory(modules);
                Directory.CreateDirectory(packages);
                Extract(stage);
                if (!linked) Junction.Create(tempLink, target);
            }
            if (change)
            {
                File.WriteAllText(pending, Json.Serialize(config) + "\n", Utf8);
                if (Register(ReadJson(pending), target, remove)) throw new InvalidDataException("配置写入校验失败。");
            }
            if (newLock != null) File.WriteAllText(lockTemp, newLock, Utf8);
            if (installed || change || newLock != null) Directory.CreateDirectory(backup);
            if (!File.ReadAllBytes(manifest).SequenceEqual(original) ||
                (oldLock == null ? File.Exists(lockfile) : !File.ReadAllBytes(lockfile).SequenceEqual(oldLock)))
                throw new IOException("DSH 配置发生变化，请重新运行。");
            if (linked && remove)
            {
                Directory.Move(entry, tempLink);
                removedLink = true;
            }
            if (installed)
            {
                Directory.Move(source, previous);
                moved = true;
            }
            if (!remove)
            {
                Directory.Move(stage, target);
                placed = true;
                if (!linked)
                {
                    Directory.Move(tempLink, entry);
                    addedLink = true;
                }
                if (!Junction.IsManaged(entry, target) || !File.Exists(Path.Combine(entry, "package.json")))
                    throw new IOException("无法加载安装后的记忆插件。");
            }
            if (newLock != null)
            {
                File.Replace(lockTemp, lockfile, lockBackup);
                lockChanged = true;
            }
            if (change) File.Replace(pending, manifest, Path.Combine(backup, "package.json"));
            committed = true;
        }
        catch
        {
            if (lockChanged) File.Replace(lockBackup, lockfile, null);
            if (addedLink) Directory.Move(entry, tempLink);
            if (placed) Directory.Move(target, stage);
            if (moved) Directory.Move(previous, source);
            if (removedLink) Directory.Move(tempLink, entry);
            throw;
        }
        finally
        {
            // Clean only our unique staging paths, never a user installation.
            // Never recursively delete a junction or a pending rollback.
            if (committed || !removedLink)
                try { Directory.Delete(tempLink, false); } catch (IOException) { }
            try { if (Directory.Exists(stage)) Directory.Delete(stage, true); } catch (IOException) { }
            try { File.Delete(pending); } catch (IOException) { }
            try { File.Delete(lockTemp); } catch (IOException) { }
        }
        return remove ? "已卸载插件，记忆数据已保留。请重新启动 DSH。"
            : "安装完成。请重新启动 DSH，点击侧栏底部的「记忆」。";
    }
}
