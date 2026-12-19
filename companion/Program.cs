using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AdjutantHelper
{
    static class Program
    {
        static Form window;
        static WebView2 browser;
        static NotifyIcon tray;
        static Icon appIcon;
        static Timer retryTimer;
        static bool exiting;
        static bool ready;
        static string targetUrl;

        [DllImport("user32.dll")]
        static extern bool SetProcessDPIAware();

        [STAThread]
        static void Main(string[] args)
        {
            SetProcessDPIAware();
            int port = 8777;
            for (int i = 0; i < args.Length - 1; i++)
            {
                if (args[i] == "--port")
                {
                    int parsed;
                    if (int.TryParse(args[i + 1], out parsed) && parsed > 0 && parsed < 65536) port = parsed;
                }
            }
            targetUrl = "http://127.0.0.1:" + port + "/?companion=1";

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            appIcon = BuildIcon();

            window = new Form();
            window.Text = "ADJUTANT // HELPER";
            window.Icon = appIcon;
            window.BackColor = Color.FromArgb(5, 6, 7);
            window.ForeColor = Color.FromArgb(215, 221, 226);
            window.Font = new Font("Consolas", 9f);
            window.FormBorderStyle = FormBorderStyle.FixedSingle;
            window.MaximizeBox = false;
            window.MinimizeBox = true;
            window.StartPosition = FormStartPosition.Manual;
            window.TopMost = true;
            window.ShowInTaskbar = true;

            Rectangle area = Screen.PrimaryScreen.WorkingArea;
            int width = 452;
            int height = Math.Min(748, Math.Max(480, area.Height - 32));
            window.Size = new Size(width, height);
            window.Location = new Point(area.Right - width - 18, area.Bottom - height - 8);

            browser = new WebView2();
            browser.Dock = DockStyle.Fill;
            try { browser.DefaultBackgroundColor = Color.FromArgb(5, 6, 7); } catch (Exception) { }
            window.Controls.Add(browser);

            tray = new NotifyIcon();
            tray.Icon = appIcon;
            tray.Text = "ADJUTANT HELPER";
            tray.Visible = true;
            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("Show deck", null, delegate { ShowDeck(); });
            ToolStripMenuItem stayOnTop = new ToolStripMenuItem("Stay on top");
            stayOnTop.Checked = true;
            stayOnTop.CheckOnClick = true;
            stayOnTop.CheckedChanged += delegate
            {
                if (window != null) window.TopMost = stayOnTop.Checked;
            };
            menu.Items.Add(stayOnTop);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Exit", null, delegate { ExitApp(); });
            tray.ContextMenuStrip = menu;
            tray.DoubleClick += delegate { ShowDeck(); };

            retryTimer = new Timer();
            retryTimer.Interval = 2500;
            retryTimer.Tick += delegate
            {
                if (ready && !exiting) browser.CoreWebView2.Navigate(targetUrl);
            };

            window.Resize += delegate
            {
                if (window.WindowState == FormWindowState.Minimized && window.Visible)
                {
                    window.Hide();
                    tray.ShowBalloonTip(1500, "ADJUTANT HELPER", "Still running here in the tray. Double-click the icon to open it.", ToolTipIcon.None);
                }
            };
            window.FormClosing += delegate(object sender, FormClosingEventArgs e)
            {
                if (!exiting && e.CloseReason == CloseReason.UserClosing)
                {
                    e.Cancel = true;
                    window.Hide();
                    tray.ShowBalloonTip(1500, "ADJUTANT HELPER", "Still running here in the tray. Right-click the icon to exit.", ToolTipIcon.None);
                }
            };
            window.Shown += delegate { InitBrowser(); };

            Application.Run(window);

            exiting = true;
            if (retryTimer != null) retryTimer.Stop();
            if (tray != null)
            {
                tray.Visible = false;
                tray.Dispose();
            }
            if (window != null) window.Dispose();
            if (appIcon != null) appIcon.Dispose();
        }

        static void ShowDeck()
        {
            if (window == null) return;
            window.Show();
            if (window.WindowState == FormWindowState.Minimized) window.WindowState = FormWindowState.Normal;
            window.Activate();
            window.BringToFront();
        }

        static void ExitApp()
        {
            exiting = true;
            if (retryTimer != null) retryTimer.Stop();
            if (tray != null) tray.Visible = false;
            if (window != null) window.Close();
        }

        static async void InitBrowser()
        {
            try
            {
                string dataFolder = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "AdjutantHelper",
                    "WebView2");
                Directory.CreateDirectory(dataFolder);
                CoreWebView2Environment environment = await CoreWebView2Environment.CreateAsync(null, dataFolder);
                await browser.EnsureCoreWebView2Async(environment);
                if (exiting) return;
                ready = true;
                browser.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                browser.CoreWebView2.Settings.IsStatusBarEnabled = false;
                browser.CoreWebView2.Settings.IsBuiltInErrorPageEnabled = false;
                browser.CoreWebView2.Settings.AreDevToolsEnabled = true;
                browser.CoreWebView2.NavigationCompleted += delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
                {
                    if (exiting || window == null) return;
                    if (e.IsSuccess)
                    {
                        retryTimer.Stop();
                        window.Text = "ADJUTANT // HELPER";
                    }
                    else
                    {
                        window.Text = "ADJUTANT // HELPER \u2014 waiting for service";
                        retryTimer.Start();
                    }
                };
                browser.CoreWebView2.Navigate(targetUrl);
            }
            catch (Exception error)
            {
                ShowFatal("The WebView2 runtime is needed for this window.\n" + error.Message + "\n\nInstall Microsoft Edge WebView2 Runtime, then start the helper again.");
            }
        }

        static void ShowFatal(string message)
        {
            if (window == null) return;
            if (window.InvokeRequired)
            {
                window.BeginInvoke((Action)delegate { ShowFatal(message); });
                return;
            }
            browser.Visible = false;
            Label label = new Label();
            label.Dock = DockStyle.Fill;
            label.ForeColor = Color.FromArgb(255, 120, 120);
            label.BackColor = Color.FromArgb(5, 6, 7);
            label.TextAlign = ContentAlignment.MiddleCenter;
            label.Padding = new Padding(18);
            label.Text = message;
            window.Controls.Add(label);
            label.BringToFront();
        }

        static Icon BuildIcon()
        {
            Bitmap bitmap = new Bitmap(32, 32);
            using (Graphics g = Graphics.FromImage(bitmap))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.Clear(Color.FromArgb(6, 8, 9));
                Point[] diamond = { new Point(16, 3), new Point(28, 16), new Point(16, 29), new Point(4, 16) };
                using (Pen pen = new Pen(Color.FromArgb(255, 59, 59), 2.5f)) g.DrawPolygon(pen, diamond);
                using (SolidBrush brush = new SolidBrush(Color.FromArgb(255, 59, 59))) g.FillEllipse(brush, 13, 13, 6, 6);
            }
            IntPtr handle = bitmap.GetHicon();
            bitmap.Dispose();
            return Icon.FromHandle(handle);
        }
    }
}
