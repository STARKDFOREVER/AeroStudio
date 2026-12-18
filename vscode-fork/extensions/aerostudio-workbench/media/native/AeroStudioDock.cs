using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

namespace AeroStudio.NativeDock
{
    /// <summary>
    /// Native Win32 HWND Docking Host for AeroStudio (Code - OSS Fork).
    /// Embeds real mature desktop applications (KiCad 9, FreeCAD, QGroundControl, Gazebo, PulseView)
    /// directly inside the AeroStudio Electron main window without webview emulation.
    /// </summary>
    class Program
    {
        private const int GWL_STYLE = -16;
        private const uint WS_CHILD = 0x40000000;
        private const uint WS_VISIBLE = 0x10000000;
        private const uint WS_CAPTION = 0x00C00000;
        private const uint WS_THICKFRAME = 0x00040000;
        private const uint WS_OVERLAPPEDWINDOW = 0x00CF0000;
        private const uint SWP_NOZORDER = 0x0004;
        private const uint SWP_FRAMECHANGED = 0x0020;
        private const uint SWP_SHOWWINDOW = 0x0040;

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        private static extern IntPtr SetParent(IntPtr hWndChild, IntPtr hWndNewParent);

        [DllImport("user32.dll")]
        private static extern uint GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        private static extern uint SetWindowLong(IntPtr hWnd, int nIndex, uint dwNewLong);

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        private static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);

        private static string GetTitle(IntPtr hWnd)
        {
            int len = GetWindowTextLength(hWnd);
            if (len <= 0) return "";
            var sb = new StringBuilder(len + 1);
            GetWindowText(hWnd, sb, sb.Capacity);
            return sb.ToString();
        }

        private static IntPtr FindMainWindowByTitleOrProcess(string query)
        {
            IntPtr found = IntPtr.Zero;
            string q = query.ToLowerInvariant();
            EnumWindows((hWnd, lParam) =>
            {
                if (!IsWindowVisible(hWnd)) return true;
                string title = GetTitle(hWnd);
                uint pid;
                GetWindowThreadProcessId(hWnd, out pid);
                string procName = "";
                try { procName = Process.GetProcessById((int)pid).ProcessName; } catch { }

                if ((!string.IsNullOrEmpty(title) && title.ToLowerInvariant().Contains(q)) ||
                    (!string.IsNullOrEmpty(procName) && procName.ToLowerInvariant().Contains(q)))
                {
                    found = hWnd;
                    return false;
                }
                return true;
            }, IntPtr.Zero);
            return found;
        }

        private static IntPtr FindHostWindow()
        {
            IntPtr host = FindMainWindowByTitleOrProcess("aerostudio");
            if (host == IntPtr.Zero) host = FindMainWindowByTitleOrProcess("code - oss");
            return host;
        }

        private static void ListDockableWindows()
        {
            var items = new List<string>();
            EnumWindows((hWnd, lParam) =>
            {
                if (!IsWindowVisible(hWnd)) return true;
                string title = GetTitle(hWnd);
                if (string.IsNullOrWhiteSpace(title)) return true;
                uint pid;
                GetWindowThreadProcessId(hWnd, out pid);
                string procName = "";
                try { procName = Process.GetProcessById((int)pid).ProcessName; } catch { }
                string escTitle = title.Replace("\\", "\\\\").Replace("\"", "\\\"");
                string escProc = procName.Replace("\\", "\\\\").Replace("\"", "\\\"");
                items.Add(string.Format("{{\"hwnd\":\"{0}\",\"pid\":{1},\"process\":\"{2}\",\"title\":\"{3}\"}}",
                    hWnd.ToInt64(), pid, escProc, escTitle));
                return true;
            }, IntPtr.Zero);
            Console.WriteLine("[" + string.Join(",", items.ToArray()) + "]");
        }

        static int Main(string[] args)
        {
            if (args.Length == 0)
            {
                Console.Error.WriteLine("Usage: aerostudio-dock.exe <list|dock|move|undock> [args...]");
                return 1;
            }

            string cmd = args[0].ToLowerInvariant();
            if (cmd == "list")
            {
                ListDockableWindows();
                return 0;
            }

            if (cmd == "dock" && args.Length >= 6)
            {
                string target = args[1];
                int x = int.Parse(args[2]);
                int y = int.Parse(args[3]);
                int w = int.Parse(args[4]);
                int h = int.Parse(args[5]);

                IntPtr hostHwnd = FindHostWindow();
                if (hostHwnd == IntPtr.Zero)
                {
                    Console.Error.WriteLine("{\"ok\":false,\"error\":\"AeroStudio host window not found\"}");
                    return 2;
                }

                IntPtr childHwnd = IntPtr.Zero;
                long parsedHwnd;
                if (long.TryParse(target, out parsedHwnd))
                {
                    childHwnd = new IntPtr(parsedHwnd);
                }
                else
                {
                    childHwnd = FindMainWindowByTitleOrProcess(target);
                }

                if (childHwnd == IntPtr.Zero || childHwnd == hostHwnd)
                {
                    Console.Error.WriteLine("{\"ok\":false,\"error\":\"Target native window not found\"}");
                    return 3;
                }

                uint style = GetWindowLong(childHwnd, GWL_STYLE);
                style = (style & ~(WS_CAPTION | WS_THICKFRAME)) | WS_CHILD | WS_VISIBLE;
                SetWindowLong(childHwnd, GWL_STYLE, style);
                SetParent(childHwnd, hostHwnd);
                SetWindowPos(childHwnd, IntPtr.Zero, x, y, w, h, SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
                Console.WriteLine(string.Format("{{\"ok\":true,\"hostHwnd\":\"{0}\",\"childHwnd\":\"{1}\"}}",
                    hostHwnd.ToInt64(), childHwnd.ToInt64()));
                return 0;
            }

            if (cmd == "move" && args.Length >= 6)
            {
                IntPtr childHwnd = new IntPtr(long.Parse(args[1]));
                int x = int.Parse(args[2]);
                int y = int.Parse(args[3]);
                int w = int.Parse(args[4]);
                int h = int.Parse(args[5]);
                MoveWindow(childHwnd, x, y, w, h, true);
                Console.WriteLine("{\"ok\":true}");
                return 0;
            }

            if (cmd == "undock" && args.Length >= 2)
            {
                IntPtr childHwnd = new IntPtr(long.Parse(args[1]));
                SetParent(childHwnd, IntPtr.Zero);
                uint style = GetWindowLong(childHwnd, GWL_STYLE);
                style = (style & ~WS_CHILD) | WS_OVERLAPPEDWINDOW | WS_VISIBLE;
                SetWindowLong(childHwnd, GWL_STYLE, style);
                SetWindowPos(childHwnd, IntPtr.Zero, 120, 120, 1280, 800, SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
                Console.WriteLine("{\"ok\":true}");
                return 0;
            }

            Console.Error.WriteLine("{\"ok\":false,\"error\":\"Invalid arguments\"}");
            return 1;
        }
    }
}
