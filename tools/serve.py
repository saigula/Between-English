"""Local static preview with the byte ranges needed by native audio seeking."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse, errno, re, signal

class RangeFiles(SimpleHTTPRequestHandler):
    # ponytail: browser single ranges only; add suffix/multipart if a real client needs them.
    def end_headers(self):
        self.send_header('Accept-Ranges', 'bytes')
        super().end_headers()

    def send_head(self):
        self.remaining = None
        requested = self.headers.get('Range')
        path = Path(self.translate_path(self.path))
        if not requested or not path.is_file():
            return super().send_head()
        size = path.stat().st_size
        match = re.fullmatch(r'bytes=(\d+)-(\d*)', requested)
        start = int(match[1]) if match else size
        end = min(size - 1, int(match[2])) if match and match[2] else size - 1
        if start > end or start >= size:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.end_headers()
            return None
        source = path.open('rb')
        source.seek(start)
        self.remaining = end - start + 1
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(str(path)))
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header('Content-Length', str(self.remaining))
        self.end_headers()
        return source

    def copyfile(self, source, output):
        try:
            if self.remaining is None:
                super().copyfile(source, output)
            else:
                while self.remaining:
                    chunk = source.read(min(65536, self.remaining))
                    if not chunk: break
                    output.write(chunk)
                    self.remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass



def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', nargs='?', default='.')
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--fallback', action='store_true', help='Use an available port if the requested port is busy')
    parser.add_argument('--show-url', action='store_true', help='Print the preview URL instead of the port number')
    args = parser.parse_args()
    folder = Path(args.directory).resolve()
    if not folder.is_dir() or not 0 <= args.port <= 65535:
        parser.error('Expected an existing directory and a port from 0 to 65535')
    handler = partial(RangeFiles, directory=str(folder))
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), handler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE:
            raise
        if not args.fallback:
            parser.error(f'Port {args.port} is already in use. Choose another port or use --fallback.')
        server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
    address = f'http://127.0.0.1:{server.server_port}/index.html' if args.show_url else server.server_port

    def stop(*_):
        signal.signal(signal.SIGINT, signal.SIG_IGN)
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
        raise KeyboardInterrupt

    try:
        signal.signal(signal.SIGINT, stop)
        signal.signal(signal.SIGTERM, stop)
        print(address, flush=True)
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
