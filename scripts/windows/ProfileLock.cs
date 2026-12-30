using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

// DSH desktop's pnpm v9 lock has a single root importer. A link: dependency
// has no transitive package records. Edit just its three-line mapping, never
// regenerate or resolve the other plugins' dependencies during offline setup.
internal static class ProfileLock
{
    const string Key = "      dsh-memory:";
    const string Version = "        version: link:.dsh-memory-local/node_modules/dsh-memory";

    static int End(List<string> lines, int start, int indentation)
    {
        int i = start + 1;
        while (i < lines.Count && (lines[i].Length == 0 || lines[i].StartsWith(new string(' ', indentation)))) i++;
        while (i > start + 1 && lines[i - 1].Length == 0) i--;
        return i;
    }

    public static string Edit(string text, string spec, bool remove)
    {
        string newline = text.Contains("\r\n") ? "\r\n" : "\n";
        var lines = text.Replace("\r\n", "\n").Split('\n').ToList();
        if (!lines.Contains("lockfileVersion: '9.0'")) return null;
        int importers = lines.IndexOf("importers:");
        if (importers < 0) return null;
        int root = importers + 1;
        while (root < lines.Count && lines[root].Length == 0) root++;
        if (root >= lines.Count || (lines[root] != "  .:" && lines[root] != "  .: {}")) return null;
        int end = End(lines, root, 4);
        int deps = lines.IndexOf("    dependencies:", root + 1, end - root - 1);
        if (deps < 0)
        {
            if (remove) return null;
            if (lines.Skip(root + 1).Take(end - root - 1).Any(l => l.StartsWith("    dependencies:")))
                throw new InvalidDataException("无法安全修改非标准的 pnpm 依赖列表。");
            lines[root] = "  .:";
            deps = root + 1;
            lines.Insert(deps, "    dependencies:");
        }
        int boundary = End(lines, deps, 6);
        int index = lines.IndexOf(Key, deps + 1, boundary - deps - 1);
        if (index >= 0)
        {
            if (End(lines, index, 8) != index + 3 || !lines[index + 1].StartsWith("        specifier: link:")
                || lines[index + 2] != Version)
                throw new InvalidDataException("锁文件中已有其他 dsh-memory 来源，请先检查插件管理器。");
            if (!remove && lines[index + 1] == "        specifier: " + spec) return null;
            lines.RemoveRange(index, 3);
            if (remove && boundary == deps + 4)
            {
                lines.RemoveAt(deps);
                if (End(lines, root, 4) == root + 1) lines[root] = "  .: {}";
            }
        }
        else if (remove) return null;
        if (!remove)
            lines.InsertRange(deps + 1, new[] { Key, "        specifier: " + spec, Version });
        return String.Join(newline, lines);
    }
}
