using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace AeroStudio.NativeDock
{
    /// <summary>
    /// Native Win32 HWND Docking Host for AeroStudio (Code - OSS Fork).
    /// Supports one-shot dock, live resize-tracking dock-watch, move, list, and clean undock/restore.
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

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindow(IntPtr hWnd);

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

        [DllImport("user32.dll")]
        private static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);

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

        private static IntPtr ResolveTargetHwnd(string target, IntPtr hostHwnd)
        {
            long parsedHwnd;
            IntPtr childHwnd = long.TryParse(target, out parsedHwnd)
                ? new IntPtr(parsedHwnd)
                : FindMainWindowByTitleOrProcess(target);
            return (childHwnd == hostHwnd) ? IntPtr.Zero : childHwnd;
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

        private static void DockOnce(IntPtr hostHwnd, IntPtr childHwnd, int x, int y, int w, int h)
        {
            uint style = GetWindowLong(childHwnd, GWL_STYLE);
            style = (style & ~(WS_CAPTION | WS_THICKFRAME)) | WS_CHILD | WS_VISIBLE;
            SetWindowLong(childHwnd, GWL_STYLE, style);
            SetParent(childHwnd, hostHwnd);
            SetWindowPos(childHwnd, IntPtr.Zero, x, y, Math.Max(320, w), Math.Max(240, h),
                SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
        }

        private static void RestoreWindow(IntPtr childHwnd)
        {
            if (!IsWindow(childHwnd)) return;
            SetParent(childHwnd, IntPtr.Zero);
            uint style = GetWindowLong(childHwnd, GWL_STYLE);
            style = (style & ~WS_CHILD) | WS_OVERLAPPEDWINDOW | WS_VISIBLE;
            SetWindowLong(childHwnd, GWL_STYLE, style);
            SetWindowPos(childHwnd, IntPtr.Zero, 120, 120, 1280, 800,
                SWP_NOZORDER | SWP_FRAMECHANGED | SWP_SHOWWINDOW);
        }

        static int Main(string[] args)
        {
            if (args.Length == 0)
            {
                Console.Error.WriteLine("Usage: aerostudio-dock.exe <list|dock|dock-watch|move|undock> [args...]");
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
                IntPtr hostHwnd = FindHostWindow();
                if (hostHwnd == IntPtr.Zero) { Console.Error.WriteLine("{\"ok\":false,\"error\":\"AeroStudio host window not found\"}"); return 2; }
                IntPtr childHwnd = ResolveTargetHwnd(args[1], hostHwnd);
                if (childHwnd == IntPtr.Zero) { Console.Error.WriteLine("{\"ok\":false,\"error\":\"Target native window not found\"}"); return 3; }

                DockOnce(hostHwnd, childHwnd, int.Parse(args[2]), int.Parse(args[3]), int.Parse(args[4]), int.Parse(args[5]));
                Console.WriteLine(string.Format("{{\"ok\":true,\"hostHwnd\":\"{0}\",\"childHwnd\":\"{1}\"}}", hostHwnd.ToInt64(), childHwnd.ToInt64()));
                return 0;
            }

            // dock-watch <target> <leftInset> <topInset> <rightInset> <bottomInset>
            // Continuously tracks AeroStudio client rect so embedded CAD/EDA window resizes smoothly with the IDE!
            if (cmd == "dock-watch" && args.Length >= 6)
            {
                IntPtr hostHwnd = FindHostWindow();
                if (hostHwnd == IntPtr.Zero) { Console.Error.WriteLine("{\"ok\":false,\"error\":\"AeroStudio host window not found\"}"); return 2; }
                IntPtr childHwnd = ResolveTargetHwnd(args[1], hostHwnd);
                if (childHwnd == IntPtr.Zero) { Console.Error.WriteLine("{\"ok\":false,\"error\":\"Target native window not found\"}"); return 3; }

                int leftInset = int.Parse(args[2]);
                int topInset = int.Parse(args[3]);
                int rightInset = int.Parse(args[4]);
                int bottomInset = int.Parse(args[5]);

                RECT rect;
                GetClientRect(hostHwnd, out rect);
                int lastW = Math.Max(320, (rect.Right - rect.Left) - leftInset - rightInset);
                int lastH = Math.Max(240, (rect.Bottom - rect.Top) - topInset - bottomInset);
                DockOnce(hostHwnd, childHwnd, leftInset, topInset, lastW, lastH);

                Console.WriteLine(string.Format("{{\"ok\":true,\"mode\":\"watch\",\"hostHwnd\":\"{0}\",\"childHwnd\":\"{1}\"}}", hostHwnd.ToInt64(), childHwnd.ToInt64()));
                Console.Out.Flush();

                while (IsWindow(hostHwnd) && IsWindow(childHwnd))
                {
                    if (GetClientRect(hostHwnd, out rect))
                    {
                        int curW = Math.Max(320, (rect.Right - rect.Left) - leftInset - rightInset);
                        int curH = Math.Max(240, (rect.Bottom - rect.Top) - topInset - bottomInset);
                        if (curW != lastW || curH != lastH)
                        {
                            MoveWindow(childHwnd, leftInset, topInset, curW, curH, true);
                            lastW = curW;
                            lastH = curH;
                        }
                    }
                    Thread.Sleep(60);
                }
                return 0;
            }

            if (cmd == "move" && args.Length >= 6)
            {
                IntPtr childHwnd = new IntPtr(long.Parse(args[1]));
                MoveWindow(childHwnd, int.Parse(args[2]), int.Parse(args[3]), int.Parse(args[4]), int.Parse(args[5]), true);
                Console.WriteLine("{\"ok\":true}");
                return 0;
            }

            if (cmd == "undock" && args.Length >= 2)
            {
                RestoreWindow(new IntPtr(long.Parse(args[1])));
                Console.WriteLine("{\"ok\":true}");
                return 0;
            }

            Console.Error.WriteLine("{\"ok\":false,\"error\":\"Invalid arguments\"}");
            return 1;
        }
    }
}
