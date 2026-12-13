// Uses the .NET Framework compiler included with Windows 10/11. Keep C# 5 compatible.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

sealed class Launcher : Form
{
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly string games = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Flicker2D");
    readonly ComboBox names = new ComboBox();
    readonly Label status;
    readonly Button play, folder, shortcut;
    readonly ProgressBar progress = new ProgressBar();
    bool busy;
    static readonly Color ink = Color.FromArgb(24, 31, 53);
    static readonly Color mint = Color.FromArgb(83, 250, 225);

    Label TextAt(string text, int y, int size, bool bold, int height)
    {
        var label = new Label { Text = text, ForeColor = ink, Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular) };
        label.SetBounds(26, y, 476, height);
        Controls.Add(label);
        return label;
    }

    Button ActionAt(string text, int x, int y, int width, Color color, Action action)
    {
        var b = new Button { Text = text, BackColor = color, ForeColor = color == ink ? Color.White : ink,
            FlatStyle = FlatStyle.Flat, Cursor = Cursors.Hand, Font = new Font("Segoe UI", 10, FontStyle.Bold) };
        b.FlatAppearance.BorderSize = 0;
        b.SetBounds(x, y, width, 41);
        b.Click += delegate { Guard(action); };
        Controls.Add(b);
        return b;
    }

    public Launcher()
    {
        Text = "Flicker2D";
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        BackColor = Color.FromArgb(242, 245, 250);
        ClientSize = new Size(528, 575);
        TextAt("Flicker2D", 20, 22, true, 45);
        ActionAt("Play demo", 361, 23, 141, ink, delegate { Run("Preparing the demo...", delegate { Launch(Engine(), "demo", root); }); });
        TextAt("Visual game creator   /   No Rust installation needed", 71, 10, false, 30);
        var visual = ActionAt("New Project", 26, 108, 230, mint, delegate { OpenStudio(true); });
        ActionAt("Open Editor", 266, 108, 236, ink, delegate { OpenStudio(false); });
        TextAt("Start blank, or open the example and load saved .flicker files.", 159, 10, false, 30);
        TextAt("Advanced: native Rust projects", 213, 13, true, 30);
        TextAt("Separate code projects. Requires Rust and C++ build tools.", 246, 10, false, 26);
        names.Font = new Font("Segoe UI", 13);
        names.SetBounds(26, 281, 476, 34);
        names.MaxLength = 48;
        Controls.Add(names);
        play = ActionAt("New Rust game", 26, 331, 230, mint, Play);
        shortcut = ActionAt("Build desktop shortcut", 266, 331, 236, ink, Build);
        folder = ActionAt("Open game folder", 26, 384, 230, Color.White, delegate { Process.Start(Project()); });
        ActionAt("Setup help", 266, 384, 236, Color.White, Setup);
        progress.SetBounds(26, 448, 476, 5);
        progress.Style = ProgressBarStyle.Marquee;
        progress.Visible = false;
        Controls.Add(progress);
        status = TextAt("", 469, 10, false, 88);
        names.TextChanged += delegate { if (!busy) RefreshActions(); };
        AcceptButton = visual;
        FormClosing += delegate(object sender, FormClosingEventArgs e) { if (busy) { e.Cancel = true; status.Text = "Please wait for the build to finish before closing."; } };
        Load += delegate {
            ReloadGames();
            int i = 1;
            string first = "my-game";
            while (Directory.Exists(Path.Combine(games, first))) first = "my-game-" + (++i);
            names.Text = names.Items.Count == 0 ? first : names.Items[0].ToString();
            visual.Select();
            RefreshActions();
        };
    }

    void OpenStudio(bool blank)
    {
        string file = Path.Combine(root, "editor", "index.html");
        if (!File.Exists(file)) throw new IOException("Extract the entire ZIP, including the editor folder.");
        // A separate local page avoids losing URL fragments in Windows ShellExecute.
        if (blank) file = Path.Combine(root, "editor", "new.html");
        Process.Start(new ProcessStartInfo(file) { UseShellExecute = true });
        status.Text = "Editor opened in your browser. Use Save to download your editable .flicker project.";
    }
    static string GameName(string text)
    {
        string name = Regex.Replace(text.Trim().ToLowerInvariant(), " +", "-");
        if (!Regex.IsMatch(name, "^[a-z][a-z0-9_-]{0,47}$") ||
            Regex.IsMatch(name, "^(con|prn|aux|nul|com[0-9]|lpt[0-9]|build|deps|examples|incremental)$")) return "";
        return name;
    }
    string Project() { return Path.Combine(games, GameName(names.Text)); }
    bool Exists() { return GameName(names.Text) != "" && File.Exists(Path.Combine(Project(), "Cargo.toml")); }
    void ReloadGames()
    {
        string old = names.Text;
        names.Items.Clear();
        if (Directory.Exists(games)) foreach (string dir in Directory.GetDirectories(games))
            if (File.Exists(Path.Combine(dir, "Cargo.toml")) && GameName(Path.GetFileName(dir)) != "") names.Items.Add(Path.GetFileName(dir));
        names.Text = old;
    }
    void RefreshActions()
    {
        bool existing = Exists();
        play.Text = existing ? "Run Rust game" : "New Rust game";
        play.Enabled = GameName(names.Text) != "";
        folder.Enabled = existing;
        shortcut.Enabled = existing && File.Exists(Path.Combine(Project(), "build.bat"));
        status.Text = !play.Enabled ? "Start with a letter. Use letters, numbers, spaces, - or _. Try My Game." :
            (existing ? "Saved in: " : "New game: ") + Project() + "\n" +
            (existing ? "To start another game, type a different name." : "You'll start with a playable brick-breaking game.");
    }
    void Guard(Action action)
    {
        try { action(); }
        catch (Exception ex) { MessageBox.Show(this, ex.Message, "Flicker2D"); }
    }
    void Setup()
    {
        if (MessageBox.Show(this, "To build games, install Rust. Choose the default setup and install the C++ desktop tools and Windows SDK when prompted. Then reopen Flicker2D.\n\nOpen the official Rust installer page?", "Setup help", MessageBoxButtons.YesNo) == DialogResult.Yes)
            Process.Start("https://rustup.rs/");
    }
    static string[] SearchDirectories(string path)
    {
        // The single-char overload emitted by newer compilers is absent on .NET Framework.
        return (path ?? "").Split(new char[] { ';' }, StringSplitOptions.RemoveEmptyEntries);
    }
    static string Cargo()
    {
        string path = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), @".cargo\bin\cargo.exe");
        if (File.Exists(path)) return path;
        foreach (string dir in SearchDirectories(Environment.GetEnvironmentVariable("PATH"))) {
            if (String.IsNullOrWhiteSpace(dir)) continue;
            path = Path.Combine(dir.Trim('"'), "cargo.exe");
            if (File.Exists(path)) return path;
        }
        throw new InvalidOperationException("Rust was not found. Click Setup help to install it, then reopen the launcher.");
    }
    static ProcessStartInfo Info(string program, string args, string dir)
    {
        return new ProcessStartInfo(program, args) { WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true };
    }
    static void Launch(string program, string args, string dir)
    {
        using (var p = Process.Start(Info(program, args, dir))) { }
    }
    static void Execute(string program, string args, string dir)
    {
        var start = Info(program, args, dir);
        start.RedirectStandardOutput = start.RedirectStandardError = true;
        using (var p = Process.Start(start)) {
            var stdout = p.StandardOutput.ReadToEndAsync();
            var stderr = p.StandardError.ReadToEndAsync();
            p.WaitForExit();
            if (p.ExitCode != 0) {
                string log = stdout.Result + "\n" + stderr.Result;
                string hint = log.Contains("link.exe") ? "Install Desktop development with C++ and a Windows SDK using Visual Studio Build Tools." :
                    "Close running copies of the game. Check your connection and Rust setup, then try again.";
                throw new InvalidOperationException(hint + "\n\n" + log.Substring(Math.Max(0, log.Length - 950)));
            }
        }
    }
    string Engine()
    {
        string bundled = Path.Combine(root, "flicker2d.exe");
        if (File.Exists(bundled)) return bundled;
        Execute(Cargo(), "build --release --locked --target-dir target", root);
        return Path.Combine(root, @"target\release\flicker2d.exe");
    }
    async void Run(string message, Action job)
    {
        if (busy) return;
        busy = true;
        foreach (Control c in Controls) if (c is Button || c == names) c.Enabled = false;
        progress.Visible = true;
        status.Text = message + " The first build can take a few minutes.";
        string result = "";
        try { await Task.Run(job); result = message.StartsWith("Building shortcut") ? "Desktop shortcut ready. Double-click it to play." : "Game started. Press Space to serve, A/D to move, and Esc to quit."; }
        catch (Exception ex) { result = "Couldn't finish. Try Setup help or check the message above."; MessageBox.Show(this, ex.Message, "Flicker2D"); }
        finally {
            progress.Visible = false;
            foreach (Control c in Controls) if (c is Button || c == names) c.Enabled = true;
            Guard(ReloadGames);
            busy = false;
            RefreshActions();
            status.Text = result;
        }
    }
    void Play()
    {
        string name = GameName(names.Text), dir = Project();
        bool create = !Exists();
        if (create && Directory.Exists(dir)) throw new IOException("That folder already exists. Choose another name.");
        Run(create ? "Creating your game..." : "Building your game...", delegate {
            string cargo = Cargo();
            if (create) {
                Directory.CreateDirectory(games);
                Execute(Engine(), "new " + name, games);
            }
            Execute(cargo, "build --release --target-dir target", dir);
            Launch(Path.Combine(dir, @"target\release\" + name + ".exe"), "", dir);
        });
    }
    void Build()
    {
        string dir = Project();
        Run("Building shortcut...", delegate { Execute(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /c build.bat", dir); });
    }
    [STAThread] static int Main(string[] args)
    {
        if (args.Length == 1 && (args[0] == "--check" || args[0] == "--check-path")) {
            var parts = SearchDirectories("one;;two words;");
            if (parts.Length != 2 || parts[1] != "two words" || SearchDirectories(null).Length != 0) return 1;
            if (args[0] == "--check-path") return 0;
            if (!File.Exists(Cargo())) return 1;
        }
        Application.EnableVisualStyles();
        using (var window = new Launcher()) {
            if (args.Length == 1 && args[0] == "--check") {
                window.names.Text = "My First Game";
                return GameName(window.names.Text) == "my-first-game" && GameName("../bad") == "" && window.play.Enabled ? 0 : 1;
            }
            Application.Run(window);
        }
        return 0;
    }
}
