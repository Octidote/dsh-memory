using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

// A junction works for normal Windows users, including on machines without
// Developer Mode, Node or a shell on PATH. Never traverse an arbitrary link.
internal static class Junction
{
    const uint MountPoint = 0xA0000003;
    const uint GetReparsePoint = 0x000900A8;
    const uint SetReparsePoint = 0x000900A4;

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern SafeFileHandle CreateFile(string path, uint access, uint share, IntPtr security,
        uint disposition, uint flags, IntPtr template);

    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool DeviceIoControl(SafeFileHandle file, uint control, byte[] input, int length,
        byte[] output, int capacity, out int returned, IntPtr overlapped);

    static void Control(string path, uint code, byte[] input, byte[] output, out int used)
    {
        // OPEN_EXISTING | BACKUP_SEMANTICS | OPEN_REPARSE_POINT
        using (var file = CreateFile(path, input == null ? 0u : 0x40000000u,
            7, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero))
        {
            if (file.IsInvalid || !DeviceIoControl(file, code, input, input == null ? 0 : input.Length,
                output, output == null ? 0 : output.Length, out used, IntPtr.Zero))
                throw new Win32Exception(Marshal.GetLastWin32Error());
        }
    }

    public static bool IsManaged(string path, string target)
    {
        FileAttributes flags;
        try { flags = File.GetAttributes(path); }
        catch (FileNotFoundException) { return false; }
        catch (DirectoryNotFoundException) { return false; }
        if ((flags & FileAttributes.ReparsePoint) == 0) return false;

        byte[] buffer = new byte[16384];
        int size;
        Control(path, GetReparsePoint, null, buffer, out size);
        int offset = 16 + BitConverter.ToUInt16(buffer, 8);
        int length = BitConverter.ToUInt16(buffer, 10);
        if (size >= offset + length && BitConverter.ToUInt32(buffer, 0) == MountPoint
            && String.Equals(Encoding.Unicode.GetString(buffer, offset, length), @"\??\" + target,
                StringComparison.OrdinalIgnoreCase)) return true;
        throw new IOException("插件目录指向其他位置，已取消操作。\n" + path);
    }

    // Only called on a new, unique staging directory beside the final link.
    public static void Create(string path, string target)
    {
        byte[] name = Encoding.Unicode.GetBytes(@"\??\" + target);
        byte[] display = Encoding.Unicode.GetBytes(target);
        byte[] buffer = new byte[20 + name.Length + display.Length];
        using (var writer = new BinaryWriter(new MemoryStream(buffer)))
        {
            writer.Write(MountPoint);
            writer.Write(checked((ushort)(buffer.Length - 8)));
            writer.Write((ushort)0);
            writer.Write((ushort)0);
            writer.Write((ushort)name.Length);
            writer.Write((ushort)(name.Length + 2));
            writer.Write((ushort)display.Length);
            writer.Write(name);
            writer.Write((ushort)0);
            writer.Write(display);
            writer.Write((ushort)0);
        }
        Directory.CreateDirectory(path);
        int used;
        Control(path, SetReparsePoint, buffer, null, out used);
        if (!IsManaged(path, target)) throw new IOException("目录联接校验失败。");
    }
}
