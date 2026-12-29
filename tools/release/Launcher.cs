// Standalone Windows launcher. Only the static build is ever served.
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Diagnostics;
using System.Text;
using System.Collections.Generic;
using System.Threading;
using System.Reflection;

[assembly: AssemblyTitle("BLUEWATER Local Launcher")]
[assembly: AssemblyVersion("1.0.0.0")]

internal static class Launcher {
    static int port = 4180;
    static readonly Dictionary<string, string> files = new Dictionary<string, string>(StringComparer.Ordinal);
    static readonly Dictionary<string, string> types = new Dictionary<string, string> {
        {".html","text/html; charset=utf-8"}, {".js","text/javascript; charset=utf-8"},
        {".css","text/css; charset=utf-8"}, {".wasm","application/wasm"},
        {".glb","model/gltf-binary"}, {".webp","image/webp"}, {".txt","text/plain; charset=utf-8"}
    };
    static void Index(string folder, string prefix) {
        if ((File.GetAttributes(folder) & FileAttributes.ReparsePoint) != 0)
            throw new IOException("The game folder must contain regular files.");
        foreach (string file in Directory.GetFiles(folder)) {
            if (!types.ContainsKey(Path.GetExtension(file)) ||
                (File.GetAttributes(file) & FileAttributes.ReparsePoint) != 0) continue;
            files.Add(prefix + Path.GetFileName(file), file);
        }
    }

    static void Write(NetworkStream stream, string status, string type, string file, bool head) {
        // Close after each response. Loopback connections serve only a few hashed assets.
        using (FileStream data = file == null ? null : File.OpenRead(file)) {
            string header = "HTTP/1.1 " + status + "\r\nContent-Type: " + type +
                "\r\nContent-Length: " + (data == null ? 0 : data.Length) +
                "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff" +
                "\r\nConnection: close\r\n\r\n";
            byte[] bytes = Encoding.ASCII.GetBytes(header);
            stream.Write(bytes, 0, bytes.Length);
            if (!head && data != null) data.CopyTo(stream);
        }
    }

    static void Serve(object connection) {
        using (var client = (TcpClient)connection) {
            try {
                client.ReceiveTimeout = 4000;
                client.SendTimeout = 10000;
                NetworkStream stream = client.GetStream();
                byte[] buffer = new byte[16384];
                int used = 0;
                string headers;
                do {
                    if (used == buffer.Length) return;
                    int n = stream.Read(buffer, used, buffer.Length - used);
                    if (n == 0) return;
                    used += n;
                    headers = Encoding.ASCII.GetString(buffer, 0, used);
                } while (!headers.Contains("\r\n\r\n"));
                string[] lines = headers.Split(new string[] {"\r\n"}, StringSplitOptions.None);
                string[] request = lines[0].Split(' ');
                string host = "";
                for (int i = 1; i < lines.Length && lines[i] != ""; i++) {
                    if (lines[i].StartsWith("Host:", StringComparison.OrdinalIgnoreCase))
                        host = lines[i].Substring(5).Trim().ToLowerInvariant();
                }
                if ((host != "127.0.0.1:" + port && host != "localhost:" + port) || request.Length != 3) {
                    Write(stream,"400 Bad Request","text/plain",null,true);
                    return;
                }
                if (request[0] != "GET" && request[0] != "HEAD") {
                    Write(stream,"405 Method Not Allowed","text/plain",null,true);
                    return;
                }
                string path = request[1].Split('?')[0], file;
                // A request path is a dictionary key, never a filesystem path.
                if (!files.TryGetValue(path, out file)) {
                    Write(stream,"404 Not Found","text/plain",null,true);
                    return;
                }
                Write(stream,"200 OK",types[Path.GetExtension(file)],file,request[0] == "HEAD");
            } catch (IOException) { /* The browser may cancel outstanding loads on reload. */ }
              catch (SocketException) { /* Disconnected clients do not stop the game. */ }
              catch (UnauthorizedAccessException) { Console.Error.WriteLine("A game asset could not be read."); }
        }
    }

    public static int Main(string[] args) {
        var listener = new TcpListener(IPAddress.Loopback, port);
        try {
            string root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"dist");
            Index(root,"/");
            Index(Path.Combine(root,"assets"),"/assets/");
            Index(Path.Combine(root,"licenses"),"/licenses/");
            if (!files.ContainsKey("/index.html")) throw new IOException("Missing game entry page.");
            files.Add("/",files["/index.html"]);
            listener.ExclusiveAddressUse = true;
            try { listener.Start(); }
            catch (SocketException e) {
                if (e.SocketErrorCode != SocketError.AddressAlreadyInUse && e.SocketErrorCode != SocketError.AccessDenied) throw;
                listener.Stop();
                port = 4181;
                listener = new TcpListener(IPAddress.Loopback, port);
                listener.ExclusiveAddressUse = true;
                listener.Start();
                Console.WriteLine("Port 4180 is busy. This window uses 4181 with separate browser saves.");
            }
            string site = "http://127.0.0.1:" + port + "/";
            Console.WriteLine("BLUEWATER   /   v1.0.0\n\n" + site);
            Console.WriteLine("Keep this window open while playing. Press Ctrl+C to stop the server.");
            if (Array.IndexOf(args,"--no-browser") < 0) {
                try { Process.Start(new ProcessStartInfo(site) { UseShellExecute = true }); }
                catch (Exception) { Console.WriteLine("Open the address above in Chrome or Edge."); }
            }
            while (true) ThreadPool.QueueUserWorkItem(Serve, listener.AcceptTcpClient());
        } catch (SocketException e) {
            Console.Error.WriteLine("Cannot bind local port {0}. If BLUEWATER is already running, use its open window. ({1})", port, e.SocketErrorCode);
        } catch (Exception e) {
            Console.Error.WriteLine("Extract the complete BLUEWATER folder before launching. " + e.Message);
        } finally { listener.Stop(); }
        return 1;
    }
}
