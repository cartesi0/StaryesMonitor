"""Read-only local display. Connects to an existing XTerminal Chromium session."""
import argparse
import json
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import build_opener, ProxyHandler

BASE = Path(__file__).resolve().parent
STATE = {'connected': False, 'message': 'Ricerca del Chromium di XTerminal…'}
LOCK = threading.Lock()
HTTP = build_opener(ProxyHandler({}))

def get_json(port, path):
    with HTTP.open(f'http://127.0.0.1:{port}{path}', timeout=0.7) as response:
        return json.load(response)

def local_address(address):
    parsed = urlparse('http://' + address if '://' not in address else address)
    if parsed.hostname not in ('localhost', '127.0.0.1', '::1') or not parsed.port:
        raise ValueError('Il collegamento deve essere locale')
    return parsed.port

def discover_ports(explicit):
    ports = set(explicit or [9222, 9223, 9515, 9516])
    try:
        import psutil
        for proc in psutil.process_iter(['name', 'cmdline']):
            try:
                name = (proc.info['name'] or '').lower()
                if name not in ('chrome.exe', 'chromium.exe', 'chromedriver.exe', 'chrome', 'chromedriver'):
                    continue
                for argument in proc.info['cmdline'] or []:
                    if argument.startswith(('--remote-debugging-port=', '--port=')):
                        port = int(argument.split('=', 1)[1])
                        if port: ports.add(port)
                if 'chromedriver' in name:
                    for conn in proc.net_connections(kind='tcp'):
                        if conn.status == psutil.CONN_LISTEN and conn.laddr.ip in ('127.0.0.1', '::1'):
                            ports.add(conn.laddr.port)
            except (psutil.Error, ValueError):
                continue
    except ImportError:
        pass
    return ports

def find_target(explicit):
    ports = discover_ports(explicit)
    # ChromeDriver's existing sessions expose the browser's debugging address.
    for port in list(ports):
        try:
            sessions = get_json(port, '/sessions').get('value', [])
            for session in sessions if isinstance(sessions, list) else []:
                address = session.get('capabilities', {}).get('goog:chromeOptions', {}).get('debuggerAddress')
                if address: ports.add(local_address(address))
        except Exception:
            continue
    for port in sorted(ports):
        try:
            targets = get_json(port, '/json/list')
            if not isinstance(targets, list): continue
            for target in targets:
                parsed = urlparse(target.get('url', ''))
                if (target.get('type') == 'page' and parsed.hostname == 'shop.staryes.it'
                    and (parsed.path == '/xshop' or parsed.path.startswith('/xshop/'))
                    and '/second-screen/' not in parsed.path):
                    socket = target.get('webSocketDebuggerUrl')
                    if socket:
                        local_address(socket)
                        return socket
        except Exception:
            continue
    raise RuntimeError('Pagina operatore non raggiungibile. Apri XTerminal. Se resta così, occorre verificare la porta di collegamento di Chromium: non basta il solo URL del sito.')

class Reader:
    def __init__(self, address):
        import websocket
        self.socket = websocket.create_connection(address, timeout=4, suppress_origin=True)
        self.sequence = 0

    def read(self, expression):
        self.sequence += 1
        self.socket.send(json.dumps({'id':self.sequence, 'method':'Runtime.evaluate',
            'params':{'expression':expression,'returnByValue':True}}))
        deadline=time.monotonic()+5
        while time.monotonic()<deadline:
            response=json.loads(self.socket.recv())
            if response.get('id') != self.sequence: continue
            result=response.get('result', {})
            if 'error' in response or 'exceptionDetails' in result:
                raise RuntimeError('Lettura della pagina non riuscita')
            value=result.get('result', {}).get('value')
            if not isinstance(value,dict): raise RuntimeError('Pagina non pronta')
            return value
        raise TimeoutError('Tempo di lettura scaduto')

    def close(self):
        self.socket.close()

def capture(ports):
    expression=(BASE/'extract.js').read_text(encoding='utf-8')
    reader=None
    while True:
        try:
            if reader is None: reader=Reader(find_target(ports))
            value=reader.read(expression)
            with LOCK:
                STATE.clear()
                STATE.update(value, connected=True, updated=time.time())
            time.sleep(0.5)
        except Exception as exc:
            if reader:
                try: reader.close()
                except Exception: pass
            reader=None
            with LOCK:
                STATE.clear()
                STATE.update(connected=False, message=str(exc) if isinstance(exc,RuntimeError) else 'Collegamento Chromium non disponibile. Nuovo tentativo automatico…')
            time.sleep(3)

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        # No write endpoints, no cross-origin API, and loopback binding only.
        path=urlparse(self.path).path
        if path=='/state':
            with LOCK: value=dict(STATE)
            if value.get('connected') and time.time()-value.get('updated',0)>8:
                value={'connected':False,'message':'Aggiornamenti interrotti: dati precedenti nascosti.'}
            body=json.dumps(value,ensure_ascii=False).encode('utf-8');kind='application/json; charset=utf-8'
        elif path in ('/', '/index.html', '/display.js', '/style.css'):
            name='index.html' if path=='/' else path[1:]
            body=(BASE/name).read_bytes()
            kind={'html':'text/html','js':'text/javascript','css':'text/css'}[name.split('.')[-1]]+'; charset=utf-8'
        else:
            self.send_error(404);return
        self.send_response(200)
        self.send_header('Content-Type',kind)
        self.send_header('Content-Length',str(len(body)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'")
        self.end_headers();self.wfile.write(body)

    def log_message(self,*args): pass

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8765)
    parser.add_argument('--chrome-port',type=int,action='append')
    parser.add_argument('--open',action='store_true',help='Apre la pagina cliente nel browser predefinito')
    args=parser.parse_args()
    try:
        import websocket
    except ImportError:
        raise SystemExit('Installa prima le dipendenze: python -m pip install -r requirements.txt')
    try:
        server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    except OSError:
        raise SystemExit(f'Porta {args.port} occupata. Chiudi la precedente finestra AVVIA e riprova. Se il programma è già attivo, apri http://127.0.0.1:{args.port}.')
    threading.Thread(target=capture,args=(args.chrome_port,),daemon=True).start()
    print(f'Monitor cliente: http://127.0.0.1:{args.port} — Ctrl+C per chiudere',flush=True)
    if args.open:
        threading.Timer(1,lambda:webbrowser.open(f'http://127.0.0.1:{args.port}')).start()
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()
