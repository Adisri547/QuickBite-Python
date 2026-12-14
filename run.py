import argparse
import json
import time
import webbrowser
from threading import Thread
from urllib.error import URLError
from urllib.request import urlopen

import uvicorn


def open_when_ready(url):
    for _ in range(75):
        try:
            with urlopen(f"{url}/api/health", timeout=1) as response:
                if json.load(response).get("data", {}).get("app") == "quickbite-python":
                    webbrowser.open(url)
                    return
        except (URLError, OSError, ValueError):
            pass
        time.sleep(0.2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run QuickBite locally.")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--open", action="store_true", help="Open the site in your default browser when it is ready.")
    options = parser.parse_args()
    if options.open:
        Thread(target=open_when_ready, args=(f"http://127.0.0.1:{options.port}",), daemon=True).start()
    uvicorn.run("backend.app:app", host="127.0.0.1", port=options.port)
