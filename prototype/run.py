"""Open the working prototype: python3 run.py, then visit http://127.0.0.1:8130
Add ?s=route, ?s=bend, ?s=marker or ?s=pan to start in a particular state."""
import functools, http.server, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(port=8130):
    return http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=HERE))


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8130
    print(f"Prototype running at http://127.0.0.1:{port}  (Ctrl+C to stop)")
    try:
        serve(port).serve_forever()
    except KeyboardInterrupt:
        pass
