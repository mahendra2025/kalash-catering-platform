#!/usr/bin/env python3
"""Local demo bridge: only fixed public MenuCost endpoints, no API keys."""
import json, pathlib, threading, urllib.request, urllib.error, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE='https://menucost-gamma.vercel.app'
HTML=pathlib.Path(__file__).resolve().with_name('index.html')
MAX_BODY=120000
MAX_RESPONSE=4*1024*1024

def checked_payload(value):
    if not isinstance(value,dict) or set(value)-{'functions','optimize'}: raise ValueError('Invalid request fields')
    fs=value.get('functions')
    if not isinstance(fs,list) or len(fs)!=1: raise ValueError('One function per demo request')
    f=fs[0]
    if not isinstance(f,dict) or set(f)-{'id','name','pax','mode','meal','dishes'}: raise ValueError('Invalid function fields')
    if f.get('id')!='f1' or f.get('name') not in ('Breakfast','Lunch','Dinner','Snacks') or f.get('mode')!='smart' or f.get('meal') not in ('breakfast','lunch','dinner','snacks'): raise ValueError('Invalid function profile')
    if type(f.get('pax')) is not int or not 1<=f['pax']<=100000: raise ValueError('Invalid guest count')
    dishes=f.get('dishes')
    if not isinstance(dishes,list) or not 1<=len(dishes)<=150: raise ValueError('Invalid dish count')
    ids=set()
    for d in dishes:
        if not isinstance(d,dict) or set(d)!={'id','name','cat','manual','rate'}: raise ValueError('Invalid dish fields')
        if not isinstance(d['id'],str) or not d['id'].startswith('d') or not d['id'][1:].isdigit() or len(d['id'])>4 or d['id'] in ids: raise ValueError('Invalid dish ID')
        ids.add(d['id'])
        if not isinstance(d['name'],str) or not 1<=len(d['name'])<=160 or not isinstance(d['cat'],str) or not 1<=len(d['cat'])<=100 or d['manual'] is not False or d['rate'] is not None: raise ValueError('Invalid dish')
    return {'functions':[f],'optimize':False}

def upstream(path,body=None):
    if path not in ('/api/catalog','/api/cost'): raise ValueError('Unknown API path')
    req=urllib.request.Request(BASE+path,data=body,headers={'Accept':'application/json','Content-Type':'application/json','User-Agent':'Kalash-MenuCost-Local-Demo/1.0'},method='GET' if body is None else 'POST')
    try:
        with urllib.request.urlopen(req,timeout=20) as res:
            raw=res.read(MAX_RESPONSE+1)
            if len(raw)>MAX_RESPONSE: return 502,{'error':'MenuCost response too large'}
            return res.status,json.loads(raw)
    except urllib.error.HTTPError as err:
        if err.code==429: return 429,{'error':'MenuCost is busy. Try again shortly.'}
        try:
            value=json.loads(err.read(8192)); msg=value.get('error') if isinstance(value,dict) else None
        except Exception: msg=None
        return err.code if 400<=err.code<=599 else 502,{'error':str(msg or 'MenuCost request failed')[:200]}
    except (OSError, ValueError, TimeoutError): return 503,{'error':'Cannot reach MenuCost. Check internet connectivity and retry.'}

class Handler(BaseHTTPRequestHandler):
    def log_message(self,fmt,*args): pass
    def local_host(self): return self.headers.get('Host','')==f'127.0.0.1:{self.server.server_port}'
    def same_origin(self): return self.headers.get('Origin')==f'http://127.0.0.1:{self.server.server_port}'
    def send_data(self,status,body,typ):
        self.send_response(status); self.send_header('Content-Type',typ); self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.send_header('X-Frame-Options','DENY');self.end_headers();self.wfile.write(body)
    def json(self,status,data): self.send_data(status,json.dumps(data,ensure_ascii=False).encode(),'application/json; charset=utf-8')
    def do_GET(self):
        if not self.local_host(): return self.json(403,{'error':'Local host required'})
        if self.path=='/': return self.send_data(200,HTML.read_bytes(),'text/html; charset=utf-8')
        if self.path in ('/landing.html','/landing-bridge.js','/landing.js'):
            asset=HTML.parent/'public'/self.path[1:]
            if not asset.is_file(): return self.json(404,{'error':'Not found'})
            return self.send_data(200,asset.read_bytes(),'text/html; charset=utf-8' if self.path.endswith('.html') else 'text/javascript; charset=utf-8')
        if self.path=='/api/catalog':
            # Reject cross-site navigation/fetch to the local API.
            if self.headers.get('Sec-Fetch-Site') not in (None,'same-origin','none'): return self.json(403,{'error':'Local request required'})
            status,data=upstream('/api/catalog');return self.json(status,data)
        return self.json(404,{'error':'Not found'})
    def do_POST(self):
        if not self.local_host() or not self.same_origin(): return self.json(403,{'error':'Local same-origin request required'})
        if self.path!='/api/cost': return self.json(404,{'error':'Not found'})
        if not self.headers.get('Content-Type','').startswith('application/json'): return self.json(415,{'error':'JSON required'})
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 1<=size<=MAX_BODY: raise ValueError('Invalid request size')
            data=checked_payload(json.loads(self.rfile.read(size)))
        except (ValueError,TypeError,KeyError) as err: return self.json(400,{'error':str(err)[:200]})
        status,result=upstream('/api/cost',json.dumps(data,ensure_ascii=False).encode());return self.json(status,result)

def main():
    try: server=ThreadingHTTPServer(('127.0.0.1',8765),Handler)
    except OSError:
        print('Port 8765 is already in use. Close the earlier demo server and retry.');return
    url='http://127.0.0.1:8765/'
    print('Kalash MenuCost API Demo\n'+url+'\nKeep this Terminal open while using the demo. Press Ctrl+C to stop.\nInternet required. Only the menu catalog and costing endpoints are forwarded.')
    threading.Timer(.4,lambda:webbrowser.open(url)).start()
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()
if __name__=='__main__': main()
